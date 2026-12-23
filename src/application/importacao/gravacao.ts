import { criarCompraParcelada } from "@/application/compras/criar-compra-parcelada/handler";
import type { RepositoriosDaImportacao } from "@/application/ports/repositories";
import { criarRecorrencia } from "@/application/recorrencias/criar-recorrencia/handler";
import type { Competencia, OperacoesDaImportacao, Result } from "@/domain";

/**
 * As escritas que a importação e o reenvio têm em comum. Rodam dentro da
 * transação da importação, com os casos de uso que já existem. O que nasce aqui
 * é marcado como vindo de planilha (REEN-05).
 */

export interface ContextoDaGravacao {
  readonly repos: RepositoriosDaImportacao;
  readonly competencia: Competencia;
  readonly usuarioId: string;
  readonly categoriaDe: (chave: string | null) => string | null;
}

export async function criarRecorrenciasDaAba(
  { repos, competencia, usuarioId, categoriaDe }: ContextoDaGravacao,
  novas: OperacoesDaImportacao["recorrenciasNovas"],
  competenciaFim: Competencia | null,
): Promise<void> {
  const recorrencias: string[] = [];
  for (const nova of novas) {
    const criada = exigir(
      "criarRecorrencia",
      await criarRecorrencia(repos, {
        descricao: nova.descricao,
        natureza: nova.natureza,
        categoriaId: categoriaDe(nova.chaveCategoria),
        usuarioId,
        meioPagamentoId: nova.meioPagamentoId,
        competenciaInicio: competencia,
        competenciaFim,
        diaVencimento: 1,
        valorInicial: nova.valor,
      }),
    );
    recorrencias.push(criada.id);
  }
  await repos.importacoes.marcarOrigem({ recorrencias, compras: [] });
}

export async function criarComprasDaAba(
  { repos, competencia, usuarioId, categoriaDe }: ContextoDaGravacao,
  novas: OperacoesDaImportacao["comprasNovas"],
): Promise<void> {
  const compras: string[] = [];
  for (const compra of novas) {
    const criada = exigir(
      "criarCompraParcelada",
      await criarCompraParcelada(repos, {
        idempotencyKey: crypto.randomUUID(),
        descricao: compra.descricao,
        modo: "VALOR_PARCELA",
        valorCentavos: compra.valorParcela,
        qtdParcelas: compra.qtdParcelas,
        parcelaInicial: compra.parcelaInicial,
        competenciaInicial: competencia,
        politicaResiduo: "PRIMEIRAS",
        categoriaId: categoriaDe(compra.chaveCategoria),
        usuarioId,
        meioPagamentoId: compra.meioPagamentoId,
        dataEvento: `${competencia}-01`,
      }),
    );
    compras.push(criada.compraId);
  }
  await repos.importacoes.marcarOrigem({ recorrencias: [], compras });
}

export async function criarAvulsosDaAba(
  { repos, competencia, usuarioId, categoriaDe }: ContextoDaGravacao,
  novos: OperacoesDaImportacao["avulsos"],
): Promise<void> {
  for (const avulso of novos) {
    await repos.movimentos.criarAvulso({
      natureza: avulso.natureza,
      descricao: avulso.descricao,
      competencia,
      dataEvento: `${competencia}-01`,
      valor: avulso.valor,
      pagoEm: null,
      categoriaId: categoriaDe(avulso.chaveCategoria),
      usuarioId,
      meioPagamentoId: avulso.meioPagamentoId,
      origemDado: { fonte: "PLANILHA", chave: avulso.chaveDeOrigem },
    });
  }
}

/**
 * Cria, reativa ou reaproveita cada categoria do plano e devolve quem
 * traduz a chave normalizada no id (IMP-03 AC 9 a 12).
 */
export async function gravarCategorias(
  repos: RepositoriosDaImportacao,
  categorias: OperacoesDaImportacao["categorias"],
): Promise<(chave: string | null) => string | null> {
  const ids = new Map<string, string>();
  for (const { chave, grafia, acao, categoriaId } of categorias) {
    // `CRIAR` é a única ação sem categoria existente, e por isso sem id.
    if (categoriaId === null) {
      ids.set(
        chave,
        (await repos.cadastros.criarCategoria({ nome: grafia, arquivadaEm: null })).id,
      );
    } else if (acao === "REATIVAR") {
      ids.set(chave, (await repos.cadastros.reativarCategoria(categoriaId)).id);
    } else {
      ids.set(chave, categoriaId);
    }
  }
  return (chave) => (chave === null ? null : (ids.get(chave) ?? null));
}

/**
 * Uma recusa de caso de uso reaproveitado não é erro da importação: o plano
 * saiu do mesmo banco, então ela só acontece com dado que mudou por fora (um
 * meio arquivado depois de lembrado, por exemplo). Lança, para a transação
 * desfazer tudo, e a action responde com o erro inesperado (IMP-06 AC 2 e 5).
 */
export function exigir<T>(operacao: string, resultado: Result<T, { readonly code: string }>): T {
  if (!resultado.ok) {
    throw new Error(`a importação não pôde gravar: ${operacao} devolveu ${resultado.error.code}`);
  }
  return resultado.value;
}
