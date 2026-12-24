import type { LancamentoDoMes } from "@/application/mes/obter-visao-mensal/handler";
import type { ItemEditavel } from "./edicao-na-lista";

/**
 * O que cada linha de Lançamentos abre na janela de edição, por id do
 * lançamento (EDL-02).
 *
 * Ficam de fora a ocorrência de fixo, que não tem linha em Lançamentos e se
 * edita em Todo mês (FTM-01), e o investimento avulso, que não tem formulário
 * no app.
 */
export function itensEditaveis(
  lancamentos: ReadonlyArray<LancamentoDoMes>,
  nomes: {
    readonly meios: ReadonlyMap<string, string>;
    readonly categorias: ReadonlyMap<string, string>;
  },
): Record<string, ItemEditavel> {
  const itens: Record<string, ItemEditavel> = {};

  for (const { lancamento, parcela, bloco } of lancamentos) {
    if (lancamento.origem === "RECORRENCIA" || lancamento.natureza === "INVESTIMENTO") {
      continue;
    }
    const { meioPagamentoId, categoriaId } = lancamento;
    itens[lancamento.id] = {
      tipo: "LANCAMENTO",
      lancamento: {
        lancamentoId: lancamento.id,
        descricao: lancamento.descricao,
        natureza: lancamento.natureza,
        valorCentavos: lancamento.valor,
        dataEvento: lancamento.dataEvento,
        usuarioId: lancamento.usuarioId,
        pago: lancamento.pagoEm !== null,
        meio: {
          id: meioPagamentoId,
          nome: nomes.meios.get(meioPagamentoId) ?? "Meio removido",
          geraFatura: bloco === "CARTAO",
        },
        categoria:
          categoriaId === null
            ? null
            : { id: categoriaId, nome: nomes.categorias.get(categoriaId) ?? "Categoria removida" },
        parcela: parcela === null ? null : { numero: parcela.numero, total: parcela.total },
      },
    };
  }
  return itens;
}
