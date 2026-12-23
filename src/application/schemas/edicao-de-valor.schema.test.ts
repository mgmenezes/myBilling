import { describe, expect, it } from "vitest";
import { entradaEdicaoDeValorSchema } from "./edicao-de-valor.schema";

/** Derivado de EDV-01 AC 5: `lancamentoId` uuid, centavos inteiros a partir de 1, e nada mais. */

const LANCAMENTO = "11111111-1111-4111-8111-111111111111";

describe("entrada da edição de valor (EDV-01 AC 5)", () => {
  it.each([1, 1234])("aceita %i centavos", (valorCentavos) => {
    const payload = { lancamentoId: LANCAMENTO, valorCentavos };

    expect(entradaEdicaoDeValorSchema.safeParse(payload).data).toEqual(payload);
  });

  it.each([
    ["zero", { lancamentoId: LANCAMENTO, valorCentavos: 0 }],
    ["negativo", { lancamentoId: LANCAMENTO, valorCentavos: -1 }],
    ["fração de centavo", { lancamentoId: LANCAMENTO, valorCentavos: 10.5 }],
    ["acima do inteiro seguro", { lancamentoId: LANCAMENTO, valorCentavos: 2 ** 53 }],
    ["texto", { lancamentoId: LANCAMENTO, valorCentavos: "1234" }],
    ["valor ausente", { lancamentoId: LANCAMENTO }],
    ["id que não é uuid", { lancamentoId: "mov-1", valorCentavos: 1234 }],
    ["id ausente", { valorCentavos: 1234 }],
    ["campo a mais", { lancamentoId: LANCAMENTO, valorCentavos: 1234, alcance: "TODAS" }],
  ])("recusa %s", (_, payload) => {
    expect(entradaEdicaoDeValorSchema.safeParse(payload).success).toBe(false);
  });
});
