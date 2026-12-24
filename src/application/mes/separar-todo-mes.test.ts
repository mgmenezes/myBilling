import { describe, expect, it } from "vitest";
import type { Lancamento } from "@/domain";
import type { LancamentoDoMes } from "./obter-visao-mensal/handler";
import { separarTodoMes, totaisDoTopo } from "./separar-todo-mes";

/**
 * Derivado de FTM-01 (AC 1) e FTM-02 (ACs 1, 2, 4, 5, 7 e 8).
 *
 * Valores escolhidos pela conta (AD-009): cada parcela da soma é uma potência
 * de dez diferente, então um item contado a mais ou a menos muda um dígito só.
 */

function item(
  id: string,
  centavos: number,
  sobrescrever: Partial<Pick<Lancamento, "origem" | "natureza" | "pagoEm">> = {},
): LancamentoDoMes {
  return {
    lancamento: {
      id,
      descricao: `Item ${id}`,
      valor: centavos,
      origem: "AVULSO",
      natureza: "DESPESA",
      pagoEm: null,
      ...sobrescrever,
    },
    parcela: null,
    bloco: "AVULSOS",
  } as LancamentoDoMes;
}

const fixo = (id: string, centavos: number, pagoEm: string | null = null) =>
  item(id, centavos, { origem: "RECORRENCIA", pagoEm });
const entradaFixa = (id: string, centavos: number, pagoEm: string | null = null) =>
  item(id, centavos, { origem: "RECORRENCIA", natureza: "RECEITA", pagoEm });

const ids = (itens: ReadonlyArray<LancamentoDoMes>) => itens.map((i) => i.lancamento.id);

describe("separarTodoMes — o que a lista mostra linha por linha (FTM-01, AC 1)", () => {
  it("ocorrência de fixo e de entrada fixa saem das linhas; avulso, parcela e entrada avulsa ficam, na ordem recebida", () => {
    const resultado = separarTodoMes([
      item("avulso", 1),
      fixo("fixo", 10),
      item("parcela", 100, { origem: "PARCELA" }),
      entradaFixa("salario", 1000),
      item("pix", 10000, { natureza: "RECEITA" }),
    ]);

    expect(ids(resultado.linhas)).toEqual(["avulso", "parcela", "pix"]);
  });

  it("lista vazia: nenhuma linha e nenhum resumo", () => {
    expect(separarTodoMes([])).toEqual({ linhas: [], entradasFixas: null, saidasFixas: null });
  });
});

describe("separarTodoMes — o resumo dos fixos (FTM-02, ACs 1, 4 e 5)", () => {
  it("três fixos de 1, 10 e 100, o de 10 pago: 3, R$ 1,11 e 2 a pagar", () => {
    const { saidasFixas } = separarTodoMes([
      fixo("a", 1),
      fixo("b", 10, "2026-03-05"),
      fixo("c", 100),
    ]);

    expect(saidasFixas).toEqual({ quantidade: 3, total: 111, emAberto: 2 });
  });

  it("não soma o que não é ocorrência de fixo, nem a entrada fixa", () => {
    const { saidasFixas } = separarTodoMes([
      fixo("a", 1),
      item("avulso", 10),
      item("parcela", 100, { origem: "PARCELA" }),
      entradaFixa("salario", 1000),
    ]);

    expect(saidasFixas).toEqual({ quantidade: 1, total: 1, emAberto: 1 });
  });

  it("sem ocorrência de fixo na lista recebida, o resumo é nulo, e não zerado", () => {
    expect(separarTodoMes([item("avulso", 1), entradaFixa("salario", 10)]).saidasFixas).toBeNull();
  });

  it("todos pagos: nenhum a pagar", () => {
    const { saidasFixas } = separarTodoMes([
      fixo("a", 1, "2026-03-05"),
      fixo("b", 10, "2026-03-06"),
    ]);

    expect(saidasFixas).toEqual({ quantidade: 2, total: 11, emAberto: 0 });
  });
});

describe("separarTodoMes — o resumo das entradas fixas (FTM-02, ACs 2, 4 e 5)", () => {
  it("duas entradas fixas de 1000 e 10000, a de 1000 recebida: 2, R$ 110,00 e 1 a receber", () => {
    const { entradasFixas } = separarTodoMes([
      entradaFixa("a", 1000, "2026-03-05"),
      entradaFixa("b", 10000),
      item("pix", 100, { natureza: "RECEITA" }),
      fixo("fixo", 1),
    ]);

    expect(entradasFixas).toEqual({ quantidade: 2, total: 11000, emAberto: 1 });
  });

  it("o investimento recorrente fica do lado das entradas, como em Todo mês", () => {
    const { entradasFixas, saidasFixas } = separarTodoMes([
      item("aporte", 10, { origem: "RECORRENCIA", natureza: "INVESTIMENTO" }),
    ]);

    expect(entradasFixas).toEqual({ quantidade: 1, total: 10, emAberto: 1 });
    expect(saidasFixas).toBeNull();
  });

  it("sem entrada fixa na lista recebida, o resumo é nulo", () => {
    expect(separarTodoMes([fixo("a", 1)]).entradasFixas).toBeNull();
  });
});

describe("totaisDoTopo — naturezas diferentes não se somam (FTM-02, ACs 7 e 8)", () => {
  it("com entradas e gastos, um total para cada, com o nome: Entradas 11000 e Gastos 111", () => {
    const totais = totaisDoTopo([
      item("avulso", 1),
      fixo("fixo", 10),
      item("parcela", 100, { origem: "PARCELA" }),
      entradaFixa("salario", 1000),
      item("pix", 10000, { natureza: "RECEITA" }),
    ]);

    expect(totais).toEqual([
      { rotulo: "Entradas", valor: 11000 },
      { rotulo: "Gastos", valor: 111 },
    ]);
  });

  it('só gastos: um total, chamado "Total", com o que está resumido incluído', () => {
    expect(totaisDoTopo([item("a", 1), fixo("b", 10)])).toEqual([{ rotulo: "Total", valor: 11 }]);
  });

  it('só entradas: um total, chamado "Total"', () => {
    expect(
      totaisDoTopo([entradaFixa("a", 1000), item("pix", 10, { natureza: "RECEITA" })]),
    ).toEqual([{ rotulo: "Total", valor: 1010 }]);
  });

  it('só investimentos: um total, chamado "Total"', () => {
    expect(totaisDoTopo([item("aporte", 10, { natureza: "INVESTIMENTO" })])).toEqual([
      { rotulo: "Total", valor: 10 },
    ]);
  });

  it('lista vazia: "Total" zero', () => {
    expect(totaisDoTopo([])).toEqual([{ rotulo: "Total", valor: 0 }]);
  });

  it("as três naturezas: três totais, na ordem Entradas, Gastos, Investimentos, seja qual for a ordem da lista", () => {
    const totais = totaisDoTopo([
      item("aporte", 10, { natureza: "INVESTIMENTO" }),
      item("avulso", 10000),
      item("outro aporte", 100, { natureza: "INVESTIMENTO" }),
      item("pix", 1000, { natureza: "RECEITA" }),
    ]);

    expect(totais).toEqual([
      { rotulo: "Entradas", valor: 1000 },
      { rotulo: "Gastos", valor: 10000 },
      { rotulo: "Investimentos", valor: 110 },
    ]);
  });

  it("gastos e investimentos, sem entrada: dois totais, e o investimento não entra nos gastos", () => {
    expect(
      totaisDoTopo([item("avulso", 1), item("aporte", 10, { natureza: "INVESTIMENTO" })]),
    ).toEqual([
      { rotulo: "Gastos", valor: 1 },
      { rotulo: "Investimentos", valor: 10 },
    ]);
  });
});
