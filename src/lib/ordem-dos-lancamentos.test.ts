import { describe, expect, it } from "vitest";
import { lerOrdem } from "./ordem-dos-lancamentos";

/** Derivado de ORD-01 (ACs 9 e 10). */
describe("a ordem guardada no aparelho", () => {
  it.each(["DATA", "PARCELAS", "NOME"])("%s volta como foi guardada (AC 9)", (ordem) => {
    expect(lerOrdem(ordem)).toBe(ordem);
  });

  it.each([undefined, "", "VALOR", "nome"])("%s vira Data (AC 10)", (valor) => {
    expect(lerOrdem(valor)).toBe("DATA");
  });
});
