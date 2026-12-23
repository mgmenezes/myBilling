import { describe, expect, it } from "vitest";
import type { Cents } from "../shared/money";
import type { Lancamento } from "../tipos";
import { type LancamentoEditado, planejarEdicaoDoLancamento } from "./edicao-do-lancamento";

/** Derivado de EDL-01 (ACs 1, 3 a 7 e 10) e do Edge Case das datas diferentes. */

const AVULSO = {
  id: "a-1",
  natureza: "DESPESA",
  origem: "AVULSO",
  descricao: "Item A",
  competencia: "2027-01",
  dataEvento: "2027-01-10",
  valor: 1000,
  valorPrevisto: null,
  pagoEm: null,
  categoriaId: "cat-1",
  usuarioId: "u-1",
  meioPagamentoId: "m-1",
  compraId: null,
  numeroParcela: null,
  recorrenciaId: null,
  canceladoEm: null,
} as unknown as Lancamento;

const PARCELA = {
  ...AVULSO,
  origem: "PARCELA",
  compraId: "c-1",
  numeroParcela: 2,
} as Lancamento;

const PAGO_EM = "2027-01-12";

/** O que a janela manda quando a pessoa não mexe em nada, menos o informado. */
function editado(atual: Lancamento, mudancas: Partial<LancamentoEditado> = {}): LancamentoEditado {
  return {
    descricao: atual.descricao,
    dataEvento: atual.dataEvento,
    meioPagamentoId: atual.meioPagamentoId,
    categoriaId: atual.categoriaId,
    usuarioId: atual.usuarioId,
    natureza: atual.natureza,
    valor: atual.valor,
    jaPago: atual.pagoEm !== null,
    ...mudancas,
  };
}

const TUDO = {
  descricao: "Item B",
  dataEvento: "2026-12-28",
  meioPagamentoId: "m-2",
  categoriaId: null,
  usuarioId: "u-2",
} as const;

describe("avulso (EDL-01 AC 1)", () => {
  it("leva para o plano todos os campos que mudaram", () => {
    const plano = planejarEdicaoDoLancamento(
      AVULSO,
      editado(AVULSO, { ...TUDO, natureza: "RECEITA", valor: 2000 as Cents }),
      false,
    );

    expect(plano).toEqual({
      ok: true,
      value: { alcance: "LANCAMENTO", campos: { ...TUDO, natureza: "RECEITA" }, valor: 2000 },
    });
  });

  it.each(Object.entries(TUDO))("só %s mudou: só ele entra", (campo, valor) => {
    const plano = planejarEdicaoDoLancamento(AVULSO, editado(AVULSO, { [campo]: valor }), false);

    expect(plano).toEqual({
      ok: true,
      value: { alcance: "LANCAMENTO", campos: { [campo]: valor }, valor: null },
    });
  });

  it("sem mudança, o plano é vazio (AC 7)", () => {
    expect(planejarEdicaoDoLancamento(AVULSO, editado(AVULSO), false)).toEqual({
      ok: true,
      value: { alcance: "LANCAMENTO", campos: {}, valor: null },
    });
  });
});

describe("pagamento do avulso (ACs 5 e 6)", () => {
  const pago = { ...AVULSO, pagoEm: PAGO_EM } as Lancamento;

  it("pago que continua pago mantém a data, mesmo com outra data de lançamento", () => {
    const plano = planejarEdicaoDoLancamento(
      pago,
      editado(pago, { dataEvento: "2027-01-20" }),
      false,
    );

    expect(plano).toMatchObject({ value: { campos: { dataEvento: "2027-01-20" } } });
    expect(plano.ok && "pagoEm" in plano.value.campos).toBe(false);
  });

  it("marcado agora, é pago na data do lançamento, já a corrigida", () => {
    const plano = planejarEdicaoDoLancamento(
      AVULSO,
      editado(AVULSO, { jaPago: true, dataEvento: "2027-01-20" }),
      false,
    );

    expect(plano).toMatchObject({
      value: { campos: { dataEvento: "2027-01-20", pagoEm: "2027-01-20" } },
    });
  });

  it("desmarcado, perde a data", () => {
    const plano = planejarEdicaoDoLancamento(pago, editado(pago, { jaPago: false }), false);

    expect(plano).toMatchObject({ value: { campos: { pagoEm: null } } });
  });
});

describe("parcela (ACs 3 a 5)", () => {
  it("os campos são da compra, e o valor vai à parte", () => {
    const plano = planejarEdicaoDoLancamento(
      PARCELA,
      editado(PARCELA, { ...TUDO, valor: 1234 as Cents }),
      true,
    );

    expect(plano).toEqual({
      ok: true,
      value: { alcance: "COMPRA", compraId: "c-1", campos: TUDO, valor: 1234 },
    });
  });

  it("natureza e pagamento da janela não chegam à compra", () => {
    const plano = planejarEdicaoDoLancamento(
      PARCELA,
      editado(PARCELA, { natureza: "RECEITA", jaPago: true }),
      true,
    );

    expect(plano).toEqual({
      ok: true,
      value: { alcance: "COMPRA", compraId: "c-1", campos: {}, valor: null },
    });
  });

  it("data não mexida fica fora: parcelas com datas diferentes continuam assim", () => {
    const plano = planejarEdicaoDoLancamento(
      PARCELA,
      editado(PARCELA, { descricao: "Item B" }),
      true,
    );

    expect(plano).toMatchObject({ value: { campos: { descricao: "Item B" } } });
    expect(plano.ok && "dataEvento" in plano.value.campos).toBe(false);
  });
});

describe("entrada em cartão (AC 10)", () => {
  it("é recusada", () => {
    expect(
      planejarEdicaoDoLancamento(AVULSO, editado(AVULSO, { natureza: "RECEITA" }), true),
    ).toEqual({ ok: false, error: { code: "ENTRADA_EM_CARTAO" } });
  });

  it("gasto em cartão é aceito", () => {
    expect(planejarEdicaoDoLancamento(AVULSO, editado(AVULSO), true).ok).toBe(true);
  });
});
