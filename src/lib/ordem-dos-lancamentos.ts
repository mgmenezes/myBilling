import { ORDENS, type OrdemDosLancamentos } from "@/application/mes/ordenar-lancamentos";

/**
 * A última ordem que a pessoa escolheu em Lançamentos (ORD-01, ACs 9 e 10).
 *
 * Cookie pelo mesmo motivo dos blocos recolhidos: o servidor o lê antes de
 * renderizar, e a lista já chega na ordem. Vale para o aparelho, em qualquer
 * mês.
 */
export const COOKIE_ORDEM = "ordem-dos-lancamentos";

/** O que não é uma ordem conhecida, inclusive a ausência, é "por data". */
export function lerOrdem(valor: string | undefined): OrdemDosLancamentos {
  return ORDENS.find((ordem) => ordem === valor) ?? "DATA";
}
