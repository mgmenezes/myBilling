import { describe, expect, it } from "vitest";
import type { LancamentoDoMes } from "./obter-visao-mensal/handler";
import { ordenarLancamentos } from "./ordenar-lancamentos";

/** Derivado de ORD-01 (ACs 1 a 6). A entrada já vem por data e registro, do repositório. */

let sequencia = 0;

/** `restantes` ausente é lançamento sem parcela. */
function item(descricao: string, restantes?: number): LancamentoDoMes {
  sequencia += 1;
  return {
    lancamento: { id: `l-${sequencia}`, descricao },
    parcela: restantes === undefined ? null : { numero: 1, total: 1 + restantes, restantes },
  } as LancamentoDoMes;
}

const nomes = (itens: ReadonlyArray<LancamentoDoMes>) => itens.map((i) => i.lancamento.descricao);

describe("Parcelas acabando (ORD-01, ACs 1 a 3)", () => {
  it("última, faltam 1, faltam 2 e depois faltam 10; a à vista no fim, por nome", () => {
    const lista = [
      item("Zebra"),
      item("Faltam dez", 10),
      item("Faltam uma", 1),
      item("Abelha"),
      item("Última", 0),
      item("Faltam duas", 2),
    ];

    expect(nomes(ordenarLancamentos(lista, "PARCELAS"))).toEqual([
      "Última",
      "Faltam uma",
      "Faltam duas",
      "Faltam dez",
      "Abelha",
      "Zebra",
    ]);
  });

  it("com o mesmo número de restantes, por nome (AC 2)", () => {
    const lista = [item("Curso", 1), item("bota", 1), item("Água", 1)];

    expect(nomes(ordenarLancamentos(lista, "PARCELAS"))).toEqual(["Água", "bota", "Curso"]);
  });
});

describe("Nome, de A a Z (ORD-01, AC 4)", () => {
  it("não distingue maiúscula nem acento, e ignora a parcela", () => {
    const lista = [item("zebra"), item("Bota", 0), item("água"), item("Azul"), item("abelha", 5)];

    expect(nomes(ordenarLancamentos(lista, "NOME"))).toEqual([
      "abelha",
      "água",
      "Azul",
      "Bota",
      "zebra",
    ]);
  });
});

describe("empates e data (ORD-01, ACs 5 e 6)", () => {
  it.each(["NOME", "PARCELAS"] as const)("%s mantém a ordem recebida no empate", (ordem) => {
    const lista = [item("Loja", 1), item("loja", 1), item("LOJA", 1)];

    expect(ordenarLancamentos(lista, ordem)).toEqual(lista);
  });

  it("Data devolve a lista como veio do repositório", () => {
    const lista = [item("Zebra"), item("Última", 0), item("Abelha")];

    expect(ordenarLancamentos(lista, "DATA")).toEqual(lista);
  });

  it("não altera a lista recebida", () => {
    const lista = [item("Zebra"), item("Abelha")];

    ordenarLancamentos(lista, "NOME");

    expect(nomes(lista)).toEqual(["Zebra", "Abelha"]);
  });
});
