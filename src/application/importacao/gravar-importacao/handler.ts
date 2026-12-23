import type {
  RepositoriosDaImportacao,
  TransacaoDaImportacao,
} from "@/application/ports/repositories";
import { encerrarRecorrencia } from "@/application/recorrencias/encerrar/handler";
import { registrarVersao } from "@/application/recorrencias/registrar-versao/handler";
import { addMeses, type Competencia, err, ok, type Result, reprecificarAPartirDe } from "@/domain";
import {
  type ContextoDaGravacao,
  criarAvulsosDaAba,
  criarComprasDaAba,
  criarRecorrenciasDaAba,
  exigir,
  gravarCategorias,
} from "../gravacao";
import { executarReenvio } from "../gravar-reenvio/handler";
import {
  type EntradaDaImportacao,
  type ErroImportacao,
  preverImportacao,
} from "../prever-importacao/handler";

/**
 * Gravar uma aba (design, Decisões 1 e 2): dentro da transação da importação,
 * depois da trava, o plano é **recalculado** pela mesma função da prévia, e
 * só então executado. O navegador nunca envia o plano (IMP-06 AC 6).
 *
 * Nenhuma regra de reajuste, encerramento ou parcela é reescrita aqui: o plano
 * é executado pelos casos de uso que já existem, com os repositórios da
 * transação, na ordem categorias → recorrências → reajustes → encerramentos →
 * compras → reprecificações → avulsos → registro. Ou tudo fica, ou nada fica
 * (IMP-06 AC 1 e 2).
 */

export interface EntradaGravarImportacao extends EntradaDaImportacao {
  readonly confirmouDivergencia: boolean;
  /** Quem está logado e importa: a pessoa de todos os lançamentos (IMP-03 AC 1). */
  readonly usuarioId: string;
  /** Instante do encerramento das recorrências, resolvido na borda (AD-002). */
  readonly agora: string;
}

interface ResumoComum {
  readonly competencia: Competencia;
  /** A seguinte à última importada: um reenvio não a muda (REEN-06 AC 4). */
  readonly proxima: Competencia;
  /** Recorrências novas + compras novas + avulsos. */
  readonly criados: number;
  /** Reajustes + reprecificações. */
  readonly alterados: number;
}

export interface ResumoDeMesNovo extends ResumoComum {
  readonly tipo: "IMPORTACAO";
  readonly encerrados: number;
}

export interface ResumoDeReenvio extends ResumoComum {
  readonly tipo: "REENVIO";
  /** Fixos, compras e avulsos que saíram do mês (REEN-07 AC 7). */
  readonly retirados: number;
}

export type ResumoDaImportacao = ResumoDeMesNovo | ResumoDeReenvio;

/**
 * Leva um erro da importação para fora de `executar`. Lançar é o que faz a
 * transação desfazer tudo; o handler a captura e devolve como `err`.
 */
class ImportacaoAbortada extends Error {
  constructor(readonly erro: ErroImportacao) {
    super(erro.code);
    this.name = "ImportacaoAbortada";
  }
}

export async function gravarImportacao(
  transacao: TransacaoDaImportacao,
  entrada: EntradaGravarImportacao,
): Promise<Result<ResumoDaImportacao, ErroImportacao>> {
  try {
    return ok(await transacao.executar((repos) => gravarDentroDaTransacao(repos, entrada)));
  } catch (erro) {
    if (erro instanceof ImportacaoAbortada) {
      return err(erro.erro);
    }
    throw erro;
  }
}

async function gravarDentroDaTransacao(
  repos: RepositoriosDaImportacao,
  entrada: EntradaGravarImportacao,
): Promise<ResumoDaImportacao> {
  const previa = await preverImportacao(repos, entrada);
  if (!previa.ok) {
    throw new ImportacaoAbortada(previa.error);
  }
  const { tipo, plano, competenciaEsperada } = previa.value;
  if (plano.operacoes === null) {
    throw new ImportacaoAbortada({ code: "IMPORTACAO_PENDENCIA_ABERTA" });
  }
  if (plano.conferencia.temDivergencia && !entrada.confirmouDivergencia) {
    throw new ImportacaoAbortada({ code: "IMPORTACAO_DIVERGENCIA_NAO_CONFIRMADA" });
  }

  const { competencia } = entrada;
  if (tipo === "REENVIO") {
    const contagem = await executarReenvio(repos, entrada, plano.operacoes);
    return { tipo, competencia, proxima: competenciaEsperada, ...contagem };
  }

  const { operacoes } = plano;
  const contexto: ContextoDaGravacao = {
    repos,
    competencia,
    usuarioId: entrada.usuarioId,
    categoriaDe: await gravarCategorias(repos, operacoes.categorias),
  };

  await criarRecorrenciasDaAba(contexto, operacoes.recorrenciasNovas, null);
  for (const reajuste of operacoes.reajustes) {
    exigir(
      "registrarVersao",
      await registrarVersao(repos, {
        recorrenciaId: reajuste.recorrenciaId,
        vigenteDesde: competencia,
        valor: reajuste.valor,
      }),
    );
  }
  for (const recorrenciaId of operacoes.encerramentos) {
    exigir(
      "encerrarRecorrencia",
      await encerrarRecorrencia(repos, {
        recorrenciaId,
        aPartirDe: competencia,
        agora: entrada.agora,
      }),
    );
  }

  await criarComprasDaAba(contexto, operacoes.comprasNovas);
  for (const { compraId, aPartirDe, valor } of operacoes.reprecificacoes) {
    const compra = await repos.compras.buscarPorId(compraId);
    if (compra === null) {
      throw new Error(`a importação não encontrou a compra ${compraId} que o plano reconheceu`);
    }
    const reprecificada = exigir(
      "reprecificarAPartirDe",
      reprecificarAPartirDe(
        {
          valorAmortizadoAnterior: compra.valorAmortizadoAnterior,
          parcelas: compra.parcelas.map((p) => ({ numero: p.numeroParcela ?? 0, valor: p.valor })),
        },
        aPartirDe,
        valor,
      ),
    );
    await repos.compras.reprecificar(compraId, reprecificada.parcelas, reprecificada.valorTotal);
  }

  await criarAvulsosDaAba(contexto, operacoes.avulsos);

  await repos.importacoes.registrar(
    { competencia, nomeArquivo: entrada.nomeArquivo, usuarioId: entrada.usuarioId },
    operacoes.decisoes,
  );

  return {
    tipo: "IMPORTACAO",
    competencia,
    proxima: addMeses(competencia, 1),
    criados:
      operacoes.recorrenciasNovas.length + operacoes.comprasNovas.length + operacoes.avulsos.length,
    alterados: operacoes.reajustes.length + operacoes.reprecificacoes.length,
    encerrados: operacoes.encerramentos.length,
  };
}
