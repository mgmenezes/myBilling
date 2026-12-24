import { type Cents, type Natureza, somar, ZERO_CENTS } from "@/domain";
import type { LancamentoDoMes } from "./obter-visao-mensal/handler";

/**
 * O que Lançamentos lista e o que ele só resume (FTM-01, FTM-02).
 *
 * A ocorrência de fixo e a de entrada fixa aparecem linha por linha em Todo
 * mês. Em Lançamentos elas viram duas linhas de resumo, que levam para lá.
 *
 * **Recebe a lista que a tela vai mostrar, com os filtros já aplicados**, e
 * não o mês inteiro: é o que faz a soma das linhas com os resumos ser a do
 * indicador que a pessoa clicou na Visão geral, que usa o mesmo filtro.
 *
 * O corte entre entrada e saída é o de Todo mês e o da lista: despesa de um
 * lado, receita e investimento do outro.
 */

export interface ResumoDeFixos {
  readonly quantidade: number;
  readonly total: Cents;
  /** Ocorrências ainda não pagas. A vencida é não paga, e conta. */
  readonly emAberto: number;
}

export interface MesSeparado {
  /** O que Lançamentos lista linha por linha, na ordem recebida. */
  readonly linhas: ReadonlyArray<LancamentoDoMes>;
  /** `null` quando nenhuma ocorrência do grupo está na lista recebida. */
  readonly entradasFixas: ResumoDeFixos | null;
  readonly saidasFixas: ResumoDeFixos | null;
}

function total(itens: ReadonlyArray<LancamentoDoMes>): Cents {
  return itens.reduce<Cents>(
    (acumulado, item) => somar(acumulado, item.lancamento.valor),
    ZERO_CENTS,
  );
}

function resumir(ocorrencias: ReadonlyArray<LancamentoDoMes>): ResumoDeFixos | null {
  if (ocorrencias.length === 0) {
    return null;
  }
  return {
    quantidade: ocorrencias.length,
    total: total(ocorrencias),
    emAberto: ocorrencias.filter((item) => item.lancamento.pagoEm === null).length,
  };
}

export function separarTodoMes(lancamentos: ReadonlyArray<LancamentoDoMes>): MesSeparado {
  const deTodoMes = lancamentos.filter((item) => item.lancamento.origem === "RECORRENCIA");

  return {
    linhas: lancamentos.filter((item) => item.lancamento.origem !== "RECORRENCIA"),
    entradasFixas: resumir(deTodoMes.filter((item) => item.lancamento.natureza !== "DESPESA")),
    saidasFixas: resumir(deTodoMes.filter((item) => item.lancamento.natureza === "DESPESA")),
  };
}

/**
 * Os totais do topo da lista (FTM-02, ACs 7 e 8).
 *
 * Entrada, gasto e investimento nunca se somam: o número não quer dizer nada.
 * Com uma natureza só, um total, chamado "Total". Com mais de uma, um total
 * para cada uma que houver, com o nome dela, sempre nesta ordem. Lista vazia
 * tem "Total" zero, para o topo nunca ficar sem número.
 */
export interface TotalDoTopo {
  readonly rotulo: "Total" | "Entradas" | "Gastos" | "Investimentos";
  readonly valor: Cents;
}

const NATUREZAS_DO_TOPO: ReadonlyArray<readonly [Natureza, TotalDoTopo["rotulo"]]> = [
  ["RECEITA", "Entradas"],
  ["DESPESA", "Gastos"],
  ["INVESTIMENTO", "Investimentos"],
];

export function totaisDoTopo(
  lancamentos: ReadonlyArray<LancamentoDoMes>,
): ReadonlyArray<TotalDoTopo> {
  const porNatureza = NATUREZAS_DO_TOPO.flatMap(([natureza, rotulo]) => {
    const itens = lancamentos.filter((item) => item.lancamento.natureza === natureza);
    return itens.length === 0 ? [] : [{ rotulo, valor: total(itens) }];
  });

  return porNatureza.length > 1 ? porNatureza : [{ rotulo: "Total", valor: total(lancamentos) }];
}
