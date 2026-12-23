import type { LancamentoDoMes } from "./obter-visao-mensal/handler";

/**
 * A ordem da lista de Lançamentos (ORD-01).
 *
 * **O repositório já entrega por data e registro**, e é dessa lista que a
 * função parte: `DATA` a devolve como veio, e as outras contam com o `sort`
 * estável para manter essa ordem nos empates.
 *
 * O lançamento sem parcela vai para o fim em `PARCELAS`, por nome. É a compra à
 * vista no cartão, e também quase tudo dos outros blocos (a exceção é a compra
 * parcelada na conta, em Gastos do Mês): lá a escolha vira ordem alfabética, em
 * vez de não fazer nada.
 */

/** Na ordem em que o seletor as oferece. A primeira é o padrão. */
export const ORDENS = ["DATA", "PARCELAS", "NOME"] as const;

export type OrdemDosLancamentos = (typeof ORDENS)[number];

/** Acento e caixa não separam nomes, e "Compra 2" vem antes de "Compra 10". */
const ALFABETO = new Intl.Collator("pt-BR", { sensitivity: "base", numeric: true });

function porNome(a: LancamentoDoMes, b: LancamentoDoMes): number {
  return ALFABETO.compare(a.lancamento.descricao, b.lancamento.descricao);
}

function porParcelasQueFaltam(a: LancamentoDoMes, b: LancamentoDoMes): number {
  if (a.parcela === null || b.parcela === null) {
    return Number(a.parcela === null) - Number(b.parcela === null) || porNome(a, b);
  }
  return a.parcela.restantes - b.parcela.restantes || porNome(a, b);
}

export function ordenarLancamentos(
  lancamentos: ReadonlyArray<LancamentoDoMes>,
  ordem: OrdemDosLancamentos,
): ReadonlyArray<LancamentoDoMes> {
  if (ordem === "DATA") {
    return lancamentos;
  }
  return [...lancamentos].sort(ordem === "NOME" ? porNome : porParcelasQueFaltam);
}
