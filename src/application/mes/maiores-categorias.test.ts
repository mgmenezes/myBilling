import { describe, expect, it } from "vitest";
import { MAIORES_NO_CELULAR, maioresCategorias } from "./maiores-categorias";

/**
 * Testes derivados de CCG-01 (ACs 2, 4 e 7). Os valores são potências de dois,
 * para que cada soma só possa sair de um conjunto de fatias (AD-009).
 */

const fatia = (id: string, valor: number, percentual: number) => ({ id, valor, percentual });

/* Do maior para o menor, como o gráfico entrega. Somam 127 e 100,00%. */
const SETE = [
  fatia("a", 64, 5000),
  fatia("b", 32, 2500),
  fatia("c", 16, 1300),
  fatia("d", 8, 600),
  fatia("e", 4, 300),
  fatia("f", 2, 200),
  fatia("g", 1, 100),
];

describe("maioresCategorias (CCG-01)", () => {
  it("o celular mostra cinco antes de abrir o resto (AC 4)", () => {
    expect(MAIORES_NO_CELULAR).toBe(5);
  });

  it("com mais de cinco, ficam as cinco primeiras, na ordem recebida (AC 4)", () => {
    const { maiores } = maioresCategorias(SETE);

    expect(maiores.map((f) => f.id)).toEqual(["a", "b", "c", "d", "e"]);
  });

  it("as demais viram quantidade, soma e porcentagem somada (ACs 2 e 4)", () => {
    const { outras } = maioresCategorias(SETE);

    expect(outras).toEqual({ quantidade: 2, valor: 3, percentual: 300 });
  });

  it("com seis, a que sobra é uma só, com o valor e a porcentagem dela (AC 4)", () => {
    const { maiores, outras } = maioresCategorias(SETE.slice(0, 6));

    expect(maiores).toHaveLength(5);
    expect(outras).toEqual({ quantidade: 1, valor: 2, percentual: 200 });
  });

  it("com exatamente cinco, todas são maiores e não sobra nada (AC 7)", () => {
    const { maiores, outras } = maioresCategorias(SETE.slice(0, 5));

    expect(maiores.map((f) => f.id)).toEqual(["a", "b", "c", "d", "e"]);
    expect(outras).toBeNull();
  });

  it("com menos de cinco, e com nenhuma, não sobra nada (AC 7)", () => {
    expect(maioresCategorias(SETE.slice(0, 2))).toEqual({
      maiores: SETE.slice(0, 2),
      outras: null,
    });
    expect(maioresCategorias([])).toEqual({ maiores: [], outras: null });
  });
});
