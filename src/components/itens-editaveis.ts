import type { LancamentoDoMes } from "@/application/mes/obter-visao-mensal/handler";
import type { RecorrenciaComVersoes } from "@/application/ports/repositories";
import { valorNoMesExibido } from "@/application/recorrencias/editar/handler";
import type { Competencia } from "@/domain";
import type { ItemEditavel } from "./edicao-na-lista";

/**
 * O que cada linha de Lançamentos abre na janela de edição, por id do
 * lançamento (EDL-02, EDL-03).
 *
 * A ocorrência de fixo abre o fixo, com o valor vigente no mês exibido
 * calculado por `valorNoMesExibido`, a mesma função com que o caso de uso
 * decide se o valor mudou: com outro número, salvar sem mexer registraria uma
 * vigência (EDL-03, AC 4).
 *
 * Fica de fora o investimento avulso, que não tem formulário no app.
 */
export function itensEditaveis(
  lancamentos: ReadonlyArray<LancamentoDoMes>,
  competencia: Competencia,
  recorrencias: ReadonlyArray<RecorrenciaComVersoes>,
  nomes: {
    readonly meios: ReadonlyMap<string, string>;
    readonly categorias: ReadonlyMap<string, string>;
  },
): Record<string, ItemEditavel> {
  const fixos = new Map(recorrencias.map((fixo) => [fixo.recorrencia.id, fixo]));
  const itens: Record<string, ItemEditavel> = {};

  for (const { lancamento, parcela, bloco } of lancamentos) {
    if (lancamento.origem === "RECORRENCIA") {
      const fixo = fixos.get(lancamento.recorrenciaId ?? "");
      if (fixo !== undefined) {
        const { id, descricao, natureza, diaVencimento, meioPagamentoId, categoriaId, usuarioId } =
          fixo.recorrencia;
        itens[lancamento.id] = {
          tipo: "FIXO",
          fixo: {
            recorrenciaId: id,
            descricao,
            natureza,
            valorCentavos: valorNoMesExibido(fixo.versoes, competencia),
            diaVencimento,
            competenciaInicio: fixo.recorrencia.competenciaInicio,
            competenciaFim: fixo.recorrencia.competenciaFim,
            meioPagamentoId,
            categoriaId,
            usuarioId,
          },
        };
      }
      continue;
    }
    if (lancamento.natureza === "INVESTIMENTO") {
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
