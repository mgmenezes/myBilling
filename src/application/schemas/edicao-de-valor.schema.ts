import { z } from "zod";
import { criarCents } from "@/domain";

/**
 * O payload da edição de valor na linha (EDV-01 AC 5). O alcance não vem do
 * cliente: numa parcela muda só ela, e quem sabe que é parcela é o servidor.
 *
 * Estrito: um campo a mais, ignorado calado, daria a impressão de que mudou
 * outra coisa. `z.int()` recusa o que passa do inteiro seguro (AD-001).
 */
export const entradaEdicaoDeValorSchema = z.strictObject({
  lancamentoId: z.uuid("Lançamento inválido."),
  valorCentavos: z
    .int("Informe o valor.")
    .refine((valor) => criarCents(valor).ok, "O valor precisa ser maior que zero."),
});

export type EntradaEdicaoDeValorValidada = z.infer<typeof entradaEdicaoDeValorSchema>;
