import { describe, expect, it } from "vitest";
import type { LancamentoDoMes } from "@/application/mes/obter-visao-mensal/handler";
import type { BlocoDoMes, Cents, Competencia, Lancamento } from "@/domain";
import { itensEditaveis } from "./itens-editaveis";

/** Derivado de EDL-02 (ACs 2 e 6) e FTM-01 (AC 1): o fixo não se edita pela lista. */

const JANEIRO = "2027-01" as Competencia;

const NOMES = {
  meios: new Map([
    ["conta", "Conta Corrente"],
    ["preto", "Cartão Preto"],
  ]),
  categorias: new Map([["cat-1", "Categoria Um"]]),
};

function linha(
  campos: Partial<Lancamento>,
  bloco: BlocoDoMes = "AVULSOS",
  parcela: LancamentoDoMes["parcela"] = null,
): LancamentoDoMes {
  return {
    lancamento: {
      id: "l-1",
      natureza: "DESPESA",
      origem: "AVULSO",
      descricao: "Item A",
      competencia: JANEIRO,
      dataEvento: "2027-01-15",
      valor: 1000 as Cents,
      valorPrevisto: null,
      pagoEm: null,
      categoriaId: "cat-1",
      usuarioId: "u-1",
      meioPagamentoId: "conta",
      compraId: null,
      numeroParcela: null,
      recorrenciaId: null,
      canceladoEm: null,
      ...campos,
    },
    parcela,
    bloco,
  };
}

describe("o que cada linha abre", () => {
  it("o avulso leva o que está gravado, com o nome do meio e da categoria", () => {
    const itens = itensEditaveis([linha({ pagoEm: "2027-01-16" })], NOMES);

    expect(itens["l-1"]).toEqual({
      tipo: "LANCAMENTO",
      lancamento: {
        lancamentoId: "l-1",
        descricao: "Item A",
        natureza: "DESPESA",
        valorCentavos: 1000,
        dataEvento: "2027-01-15",
        usuarioId: "u-1",
        pago: true,
        meio: { id: "conta", nome: "Conta Corrente", geraFatura: false },
        categoria: { id: "cat-1", nome: "Categoria Um" },
        parcela: null,
      },
    });
  });

  it("a parcela leva o número e o total, e o cartão gera fatura", () => {
    const itens = itensEditaveis(
      [
        linha({ origem: "PARCELA", meioPagamentoId: "preto", categoriaId: null }, "CARTAO", {
          numero: 2,
          total: 4,
          restantes: 2,
          exclusao: { tipo: "NADA" },
        }),
      ],
      NOMES,
    );

    expect(itens["l-1"]).toMatchObject({
      lancamento: {
        pago: false,
        meio: { id: "preto", nome: "Cartão Preto", geraFatura: true },
        categoria: null,
        parcela: { numero: 2, total: 4 },
      },
    });
  });

  it("a ocorrência de fixo não abre nada: o fixo se edita em Todo mês (FTM-01, AC 1)", () => {
    const itens = itensEditaveis(
      [
        linha({ id: "l-1", origem: "RECORRENCIA", recorrenciaId: "r-1" }, "FIXOS"),
        linha({ id: "l-2", origem: "RECORRENCIA", recorrenciaId: "r-2", natureza: "RECEITA" }),
        linha({ id: "l-3" }),
      ],
      NOMES,
    );

    expect(Object.keys(itens)).toEqual(["l-3"]);
  });

  it("o investimento avulso não abre nada", () => {
    expect(itensEditaveis([linha({ id: "l-1", natureza: "INVESTIMENTO" })], NOMES)).toEqual({});
  });

  it("meio e categoria sem cadastro têm um nome, em vez de quebrar a página", () => {
    const itens = itensEditaveis(
      [linha({ meioPagamentoId: "sumiu", categoriaId: "sumiu" })],
      NOMES,
    );

    expect(itens["l-1"]).toMatchObject({
      lancamento: {
        meio: { nome: "Meio removido" },
        categoria: { nome: "Categoria removida" },
      },
    });
  });
});
