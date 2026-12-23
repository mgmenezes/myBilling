import { describe, expect, it } from "vitest";
import type { LancamentoDoMes } from "@/application/mes/obter-visao-mensal/handler";
import type { RecorrenciaComVersoes } from "@/application/ports/repositories";
import type { BlocoDoMes, Cents, Competencia, Lancamento } from "@/domain";
import { itensEditaveis } from "./itens-editaveis";

/** Derivado de EDL-02 (ACs 2 e 6) e EDL-03 (ACs 2 e 4). */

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

const FIXO: RecorrenciaComVersoes = {
  recorrencia: {
    id: "r-1",
    descricao: "Fixo A",
    natureza: "DESPESA",
    categoriaId: "cat-1",
    usuarioId: "u-1",
    meioPagamentoId: "conta",
    competenciaInicio: "2026-10" as Competencia,
    competenciaFim: null,
    diaVencimento: 10,
    encerradaEm: null,
  },
  versoes: [
    { vigenteDesde: "2026-10" as Competencia, valorPrevisto: 1000 as Cents },
    { vigenteDesde: "2027-01" as Competencia, valorPrevisto: 1500 as Cents },
    { vigenteDesde: "2027-02" as Competencia, valorPrevisto: 2000 as Cents },
  ],
};

describe("o que cada linha abre", () => {
  it("o avulso leva o que está gravado, com o nome do meio e da categoria", () => {
    const itens = itensEditaveis([linha({ pagoEm: "2027-01-16" })], JANEIRO, [], NOMES);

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
      JANEIRO,
      [],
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

  it("a ocorrência de fixo abre o fixo, com o valor vigente no mês exibido (EDL-03, AC 4)", () => {
    /* O valor confirmado do mês (R$ 12,34) não é a previsão do fixo. */
    const itens = itensEditaveis(
      [linha({ origem: "RECORRENCIA", recorrenciaId: "r-1", valor: 1234 as Cents }, "FIXOS")],
      JANEIRO,
      [FIXO],
      NOMES,
    );

    expect(itens["l-1"]).toEqual({
      tipo: "FIXO",
      fixo: {
        recorrenciaId: "r-1",
        descricao: "Fixo A",
        natureza: "DESPESA",
        valorCentavos: 1500,
        diaVencimento: 10,
        competenciaInicio: "2026-10",
        competenciaFim: null,
        meioPagamentoId: "conta",
        categoriaId: "cat-1",
        usuarioId: "u-1",
      },
    });
  });

  it("investimento avulso e fixo que não existe mais não abrem nada", () => {
    const itens = itensEditaveis(
      [
        linha({ id: "l-1", natureza: "INVESTIMENTO" }),
        linha({ id: "l-2", origem: "RECORRENCIA", recorrenciaId: "sumiu" }, "FIXOS"),
      ],
      JANEIRO,
      [FIXO],
      NOMES,
    );

    expect(itens).toEqual({});
  });

  it("meio e categoria sem cadastro têm um nome, em vez de quebrar a página", () => {
    const itens = itensEditaveis(
      [linha({ meioPagamentoId: "sumiu", categoriaId: "sumiu" })],
      JANEIRO,
      [],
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
