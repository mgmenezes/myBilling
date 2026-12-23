import type { RepositoriosDaImportacao } from "@/application/ports/repositories";
import { encerrarRecorrencia } from "@/application/recorrencias/encerrar/handler";
import { materializarRecorrencias } from "@/application/recorrencias/materializar/handler";
import { registrarVersao } from "@/application/recorrencias/registrar-versao/handler";
import {
  type Cents,
  type Competencia,
  type OperacoesDoReenvio,
  reprecificarSoAParcela,
} from "@/domain";
import {
  type ContextoDaGravacao,
  criarAvulsosDaAba,
  criarComprasDaAba,
  criarRecorrenciasDaAba,
  exigir,
  gravarCategorias,
} from "../gravacao";

/**
 * Executa o plano de um reenvio (REEN-02 a REEN-06), dentro da transação da
 * importação e depois da trava. Quem chama já recalculou o plano e recusou a
 * pendência e a divergência.
 *
 * As retiradas vêm antes das criações: uma linha renomeada sai e entra na mesma
 * gravação, e o estado nunca tem as duas.
 */

export interface EntradaExecutarReenvio {
  readonly competencia: Competencia;
  readonly nomeArquivo: string;
  readonly usuarioId: string;
  readonly agora: string;
}

export interface ContagemDoReenvio {
  readonly criados: number;
  readonly alterados: number;
  readonly retirados: number;
}

export async function executarReenvio(
  repos: RepositoriosDaImportacao,
  entrada: EntradaExecutarReenvio,
  operacoes: OperacoesDoReenvio,
): Promise<ContagemDoReenvio> {
  const { competencia, agora } = entrada;

  // As operações de fixo agem na ocorrência do mês, que só existe depois de o
  // mês ser aberto. Materializar é idempotente e é o que a abertura faria.
  await materializarRecorrencias(repos, competencia, 0);
  const ocorrencias = new Map(
    (await repos.movimentos.ocorrenciasDoMes(competencia)).map((o) => [o.recorrenciaId, o.id]),
  );
  const gravarValorDoMes = async (recorrenciaId: string, valor: Cents): Promise<void> => {
    const id = ocorrencias.get(recorrenciaId);
    if (id === undefined) {
      throw new Error(`o fixo ${recorrenciaId} não tem ocorrência em ${competencia}`);
    }
    await repos.movimentos.confirmarValorReal(id, valor);
  };

  for (const recorrenciaId of operacoes.foraDoMes) {
    await repos.movimentos.cancelarOcorrencia(recorrenciaId, competencia, agora);
  }
  for (const recorrenciaId of operacoes.encerramentos) {
    exigir(
      "encerrarRecorrencia",
      await encerrarRecorrencia(repos, { recorrenciaId, aPartirDe: competencia, agora }),
    );
  }
  for (const { compraId, numeros, valorTotal } of operacoes.exclusoes) {
    await repos.compras.excluirParcelas(compraId, numeros, valorTotal, agora);
  }
  for (const id of operacoes.cancelamentos) {
    await repos.movimentos.cancelar(id, agora);
  }

  for (const { recorrenciaId, valor } of operacoes.valoresDoMes) {
    await gravarValorDoMes(recorrenciaId, valor);
  }
  for (const { recorrenciaId, valor } of operacoes.reajustes) {
    exigir(
      "registrarVersao",
      await registrarVersao(repos, { recorrenciaId, vigenteDesde: competencia, valor }),
    );
    // A vigência nova pula a ocorrência paga ou confirmada; a do mês reenviado
    // recebe o valor da planilha mesmo assim (REEN-05 AC 3).
    await gravarValorDoMes(recorrenciaId, valor);
  }
  for (const { recorrenciaId, valor } of operacoes.deVoltaAoMes) {
    await repos.movimentos.reativarOcorrencia(recorrenciaId, competencia, valor);
  }
  for (const { compraId, numero, valor } of operacoes.parcelas) {
    const compra = await repos.compras.buscarPorId(compraId);
    if (compra === null) {
      throw new Error(`o reenvio não encontrou a compra ${compraId} que o plano reconheceu`);
    }
    const { parcelas, valorTotal } = exigir(
      "reprecificarSoAParcela",
      reprecificarSoAParcela(
        {
          valorAmortizadoAnterior: compra.valorAmortizadoAnterior,
          parcelas: compra.parcelas.map((p) => ({ numero: p.numeroParcela ?? 0, valor: p.valor })),
        },
        numero,
        valor,
      ),
    );
    await repos.compras.reprecificar(compraId, parcelas, valorTotal);
  }
  for (const { id, valor } of operacoes.valoresDeAvulsos) {
    await repos.movimentos.confirmarValorReal(id, valor);
  }

  const contexto: ContextoDaGravacao = {
    repos,
    competencia,
    usuarioId: entrada.usuarioId,
    categoriaDe: await gravarCategorias(repos, operacoes.categorias),
  };
  await criarRecorrenciasDaAba(
    contexto,
    operacoes.recorrenciasNovas,
    operacoes.novasSoNoMes ? competencia : null,
  );
  for (const { compraId, ...parcela } of operacoes.parcelasAnteriores) {
    await repos.compras.acrescentarParcelaAnterior(compraId, {
      ...parcela,
      competencia,
      dataEvento: `${competencia}-01`,
    });
  }
  await criarComprasDaAba(contexto, operacoes.comprasNovas);
  // A chave da importação já está em uso, inclusive por avulso cancelado; o
  // instante do reenvio a torna única (IMP-03 AC 8).
  await criarAvulsosDaAba(
    contexto,
    operacoes.avulsosNovos.map((avulso) => ({
      ...avulso,
      chaveDeOrigem: `${avulso.chaveDeOrigem}|${agora}`,
    })),
  );

  await repos.importacoes.registrarReenvio(
    { competencia, nomeArquivo: entrada.nomeArquivo, usuarioId: entrada.usuarioId },
    operacoes.decisoes,
  );

  return {
    criados:
      operacoes.recorrenciasNovas.length +
      operacoes.deVoltaAoMes.length +
      operacoes.comprasNovas.length +
      operacoes.parcelasAnteriores.length +
      operacoes.avulsosNovos.length,
    alterados:
      operacoes.valoresDoMes.length +
      operacoes.reajustes.length +
      operacoes.parcelas.length +
      operacoes.valoresDeAvulsos.length,
    retirados:
      operacoes.foraDoMes.length +
      operacoes.encerramentos.length +
      operacoes.exclusoes.length +
      operacoes.cancelamentos.length,
  };
}
