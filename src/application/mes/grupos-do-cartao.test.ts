import { describe, expect, it } from "vitest";
import { gruposDoCartao } from "./grupos-do-cartao";
import type { LancamentoDoMes } from "./obter-visao-mensal/handler";

/**
 * Derivado de CCG-02 (ACs 1, 2, 3, 5 e 6).
 *
 * Valores escolhidos pela conta (AD-009): cada linha é uma potência de dez
 * diferente, então uma linha no grupo errado muda um dígito do subtotal.
 */

function avulso(id: string, centavos: number): LancamentoDoMes {
  return {
    lancamento: { id, descricao: `Item ${id}`, valor: centavos, origem: "AVULSO" },
    parcela: null,
    bloco: "CARTAO",
  } as LancamentoDoMes;
}

function parcela(id: string, centavos: number): LancamentoDoMes {
  return {
    lancamento: { id, descricao: `Item ${id}`, valor: centavos, origem: "PARCELA" },
    parcela: { numero: 1, total: 3, restantes: 2 },
    bloco: "CARTAO",
  } as LancamentoDoMes;
}

const ids = (itens: ReadonlyArray<LancamentoDoMes>) => itens.map((i) => i.lancamento.id);

describe("gruposDoCartao (CCG-02)", () => {
  it('"Parcelados" vem antes de "Avulsos", mesmo com a compra avulsa primeiro na lista (AC 1)', () => {
    const grupos = gruposDoCartao([avulso("a", 1), parcela("p", 10)]);

    expect(grupos.map((g) => [g.chave, g.titulo])).toEqual([
      ["PARCELADOS", "Parcelados"],
      ["AVULSOS", "Avulsos"],
    ]);
  });

  it("a parcela vai para Parcelados e o resto para Avulsos (AC 2)", () => {
    const [parcelados, avulsos] = gruposDoCartao([
      avulso("a1", 1),
      parcela("p1", 10),
      avulso("a2", 100),
      parcela("p2", 1000),
    ]);

    expect(ids(parcelados?.itens ?? [])).toEqual(["p1", "p2"]);
    expect(ids(avulsos?.itens ?? [])).toEqual(["a1", "a2"]);
  });

  it("o subtotal de cada grupo soma só as linhas dele (AC 3)", () => {
    const [parcelados, avulsos] = gruposDoCartao([
      avulso("a1", 1),
      parcela("p1", 10),
      avulso("a2", 100),
      parcela("p2", 1000),
    ]);

    expect(parcelados?.total).toBe(1010);
    expect(avulsos?.total).toBe(101);
  });

  it("cada grupo mantém a ordem recebida, que é a de Ordenar por (AC 5)", () => {
    const [parcelados, avulsos] = gruposDoCartao([
      parcela("p2", 1000),
      avulso("a2", 100),
      avulso("a1", 1),
      parcela("p1", 10),
    ]);

    expect(ids(parcelados?.itens ?? [])).toEqual(["p2", "p1"]);
    expect(ids(avulsos?.itens ?? [])).toEqual(["a2", "a1"]);
  });

  it("só parcela: nenhum grupo, porque não há o que separar (AC 6)", () => {
    expect(gruposDoCartao([parcela("p1", 10), parcela("p2", 1000)])).toEqual([]);
  });

  it("só compra avulsa: nenhum grupo (AC 6)", () => {
    expect(gruposDoCartao([avulso("a1", 1)])).toEqual([]);
  });

  it("uma parcela e uma compra avulsa já bastam para os dois grupos (AC 1)", () => {
    const grupos = gruposDoCartao([parcela("p1", 10), avulso("a1", 1)]);

    expect(grupos.map((g) => [g.chave, g.itens.length, g.total])).toEqual([
      ["PARCELADOS", 1, 10],
      ["AVULSOS", 1, 1],
    ]);
  });

  it("sem linha, nenhum grupo (AC 6)", () => {
    expect(gruposDoCartao([])).toEqual([]);
  });
});
