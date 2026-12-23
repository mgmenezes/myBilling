import { z } from "zod";
import { entradaLancamentoAvulsoSchema } from "./lancamento-avulso.schema";

/**
 * O payload da janela de edição (EDL-01 AC 8): os campos do cadastro, com as
 * regras e as mensagens dele, mais o lançamento editado.
 *
 * **Sem competência.** A edição não muda um lançamento de mês (AC 2), e o objeto
 * é estrito: um mês enviado é recusado, em vez de ignorado calado.
 *
 * Numa parcela, `natureza` e `jaPago` vêm como estão gravados e o servidor não os
 * usa: quem sabe que é parcela é ele.
 */
export const entradaEdicaoDeLancamentoSchema = z.strictObject({
  ...entradaLancamentoAvulsoSchema.omit({ competencia: true }).shape,
  lancamentoId: z.uuid("Lançamento inválido."),
});

export type EntradaEdicaoDeLancamentoValidada = z.infer<typeof entradaEdicaoDeLancamentoSchema>;
