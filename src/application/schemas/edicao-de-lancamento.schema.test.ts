import { describe, expect, it } from "vitest";
import { entradaEdicaoDeLancamentoSchema } from "./edicao-de-lancamento.schema";

/** Derivado de EDL-01 ACs 2 e 8. */

const VALIDO = {
  lancamentoId: "11111111-1111-4111-8111-111111111111",
  descricao: "Item A",
  natureza: "DESPESA",
  valorCentavos: 1000,
  dataEvento: "2027-01-10",
  categoriaId: null,
  usuarioId: "22222222-2222-4222-8222-222222222222",
  meioPagamentoId: "33333333-3333-4333-8333-333333333333",
  jaPago: false,
};

function mensagemDe(payload: unknown): string | undefined {
  const lido = entradaEdicaoDeLancamentoSchema.safeParse(payload);
  return lido.success ? undefined : lido.error.issues[0]?.message;
}

describe("entradaEdicaoDeLancamentoSchema", () => {
  it("aceita os campos do cadastro mais o lançamento", () => {
    expect(entradaEdicaoDeLancamentoSchema.parse(VALIDO)).toEqual(VALIDO);
  });

  it.each([
    ["descricao", " ", "Descreva o lançamento."],
    ["valorCentavos", 0, "O valor precisa ser maior que zero."],
    ["dataEvento", "", "Informe a data no formato AAAA-MM-DD."],
    ["meioPagamentoId", "", "Escolha o meio de pagamento."],
    ["natureza", "INVESTIMENTO", "Escolha entre despesa e receita."],
    ["lancamentoId", "x", "Lançamento inválido."],
  ])("recusa %s inválido com a mensagem do cadastro", (campo, valor, mensagem) => {
    expect(mensagemDe({ ...VALIDO, [campo]: valor })).toBe(mensagem);
  });

  it("campo em que ninguém mexeu não vem, e continua ausente (AC 15)", () => {
    const soONome = { lancamentoId: VALIDO.lancamentoId, descricao: "Item B" };

    expect(entradaEdicaoDeLancamentoSchema.parse(soONome)).toEqual(soONome);
  });

  it("recusa o mês: a edição não muda um lançamento de mês (AC 2)", () => {
    expect(
      entradaEdicaoDeLancamentoSchema.safeParse({ ...VALIDO, competencia: "2027-02" }).success,
    ).toBe(false);
  });
});
