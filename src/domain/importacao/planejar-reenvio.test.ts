import { describe, expect, it } from "vitest";
import type { CompraVigente } from "../parcelamento/excluir-desta-em-diante";
import type { Competencia } from "../shared/competencia";
import type { Cents } from "../shared/money";
import type { AbaLida, LinhaDeCartao, LinhaLida, LinhaNaoLida } from "./ler-aba";
import type { DecisoesDaImportacao } from "./planejar-importacao";
import {
  type CompraGravada,
  type CompraQueComeca,
  type EstadoDoReenvio,
  type FixoGravado,
  type OperacoesDoReenvio,
  type PlanoDeReenvio,
  planejarReenvio,
} from "./planejar-reenvio";
import type { AvulsoGravado } from "./reconhecer-avulsos";

/**
 * O plano do reenvio, um grupo por história da spec (REEN-02 a REEN-05). O mês
 * reenviado é outubro de 2026; valores por propriedade e nomes genéricos (AD-009).
 */

const M = "2026-10" as Competencia;
const CONTA = "conta";
const ROXO = "roxo";
const c = (valor: number) => valor as Cents;

const DECISOES: DecisoesDaImportacao = {
  meios: new Map([
    ["débito", CONTA],
    ["cartão roxo", ROXO],
  ]),
  entradas: new Map([
    ["salário a", { classe: "FIXA", contaId: CONTA }],
    ["reembolso", { classe: "AVULSA", contaId: CONTA }],
  ]),
};

type Lida = readonly [nome: string, valor: number, tipo?: string];

function linhas(bloco: LinhaLida["bloco"], lidas: ReadonlyArray<Lida>): LinhaLida[] {
  return lidas.map(([nome, valor, tipo = bloco === "ENTRADAS" ? "" : "Débito"], posicao) => ({
    bloco,
    posicao,
    nome,
    tipo,
    categoria: "",
    valor: c(valor),
  }));
}

function cartao(
  lidas: ReadonlyArray<readonly [nome: string, numero: number, total: number, valor: number]>,
): LinhaDeCartao[] {
  return lidas.map(([nome, numero, total, valor], posicao) => ({
    bloco: "CARTAO",
    posicao,
    nome,
    tipo: "Cartão Roxo",
    categoria: "",
    valor: c(valor),
    parcela: { numero, total },
  }));
}

function aba(blocos: {
  readonly fixos?: ReadonlyArray<Lida>;
  readonly cartao?: Parameters<typeof cartao>[0];
  readonly gastos?: ReadonlyArray<Lida>;
  readonly entradas?: ReadonlyArray<Lida>;
  readonly naoLidas?: ReadonlyArray<LinhaNaoLida>;
}): AbaLida {
  return {
    fixos: linhas("FIXOS", blocos.fixos ?? []),
    cartao: cartao(blocos.cartao ?? []),
    gastos: linhas("GASTOS", blocos.gastos ?? []),
    entradas: linhas("ENTRADAS", blocos.entradas ?? []),
    naoLidas: blocos.naoLidas ?? [],
    totais: { FIXOS: null, CARTAO: null, GASTOS: null, ENTRADAS: null, SAIDAS: null },
    categoriasDaTabela: [],
  };
}

function fixo(id: string, descricao: string, valor: number, mudancas: Partial<FixoGravado> = {}) {
  return {
    recorrenciaId: id,
    natureza: "DESPESA" as const,
    descricao,
    meioPagamentoId: CONTA,
    valor: c(valor),
    paga: false,
    cancelada: false,
    daPlanilha: true,
    ...mudancas,
  };
}

/** Parcelas de `de` a `ate`, a primeira em outubro, todas do mesmo valor. */
function vigente(
  de: number,
  ate: number,
  valor: number,
  pagas: ReadonlyArray<number> = [],
): CompraVigente {
  const parcelas = [];
  for (let numero = de; numero <= ate; numero += 1) {
    const mes = 9 + (numero - de);
    parcelas.push({
      numero,
      competencia:
        `${2026 + Math.floor(mes / 12)}-${String((mes % 12) + 1).padStart(2, "0")}` as Competencia,
      valor: c(valor),
      paga: pagas.includes(numero),
    });
  }
  return { valorAmortizadoAnterior: c(valor * (de - 1)), parcelas };
}

function compra(
  compraId: string,
  descricao: string,
  numero: number,
  total: number,
  valor: number,
  mudancas: Partial<CompraGravada> = {},
): CompraGravada {
  return {
    compraId,
    descricao,
    meioPagamentoId: ROXO,
    qtdParcelas: total,
    numeroEmM: numero,
    valorEmM: c(valor),
    paga: false,
    daPlanilha: true,
    vigente: vigente(numero, total, valor),
    ...mudancas,
  };
}

function avulso(
  id: string,
  descricao: string,
  valor: number,
  mudancas: Partial<AvulsoGravado> = {},
): AvulsoGravado {
  return {
    id,
    natureza: "DESPESA",
    descricao,
    meioPagamentoId: CONTA,
    valor: c(valor),
    paga: false,
    daPlanilha: true,
    ...mudancas,
  };
}

function planejar(
  blocos: Parameters<typeof aba>[0],
  estado: Partial<EstadoDoReenvio> = {},
  decisoes: DecisoesDaImportacao = DECISOES,
) {
  return planejarReenvio({
    aba: aba(blocos),
    estado: {
      competencia: M,
      temMesSeguinte: true,
      fixos: [],
      compras: [],
      comecamNoMesSeguinte: [],
      avulsos: [],
      categorias: [],
      ...estado,
    },
    decisoes,
  });
}

function operacoes(plano: PlanoDeReenvio): OperacoesDoReenvio {
  if (plano.operacoes === null) {
    throw new Error("o plano tem pendência");
  }
  return plano.operacoes;
}

/** Só as operações que escrevem algo, para a asserção dizer também o que **não** acontece. */
function escritas(plano: PlanoDeReenvio): Partial<OperacoesDoReenvio> {
  const { novasSoNoMes, decisoes, ...listas } = operacoes(plano);
  return Object.fromEntries(Object.entries(listas).filter(([, lista]) => lista.length > 0));
}

function destinos(plano: PlanoDeReenvio) {
  return plano.linhas.map((l) => [l.nome, l.destino, l.valorAnterior]);
}

describe("fixos com mês seguinte já importado (REEN-02)", () => {
  it("reconhece despesa por nome e meio e receita só por nome, e não cria outra (AC 1)", () => {
    const plano = planejar(
      { fixos: [["ALUGUEL ", 1000]], entradas: [["Salário A", 5000]] },
      {
        fixos: [
          fixo("r-1", "Aluguel", 1000),
          fixo("r-2", "Salário A", 5000, { natureza: "RECEITA", meioPagamentoId: "outra-conta" }),
        ],
      },
    );

    expect(destinos(plano)).toEqual([
      ["ALUGUEL ", "SEM_MUDANCA", null],
      ["Salário A", "SEM_MUDANCA", null],
    ]);
    expect(escritas(plano)).toEqual({});
    expect(plano.mudancas).toBe(0);
  });

  it("não reconhece despesa de mesmo nome em outro meio", () => {
    const plano = planejar(
      { fixos: [["Aluguel", 1000]] },
      { fixos: [fixo("r-1", "Aluguel", 1000, { meioPagamentoId: ROXO })] },
    );

    expect(destinos(plano)).toEqual([["Aluguel", "NOVO_SO_NO_MES", null]]);
  });

  it("valor diferente muda só a ocorrência do mês, sem vigência (AC 2)", () => {
    const plano = planejar(
      { fixos: [["Internet", 1100]] },
      { fixos: [fixo("r-1", "Internet", 1000)] },
    );

    expect(destinos(plano)).toEqual([["Internet", "VALOR_NOVO", 1000]]);
    expect(escritas(plano)).toEqual({ valoresDoMes: [{ recorrenciaId: "r-1", valor: 1100 }] });
    expect(plano.mudancas).toBe(1);
  });

  it("linha não reconhecida vira recorrência só do mês (AC 3)", () => {
    const plano = planejar({ fixos: [[" Streaming ", 300]] });

    expect(destinos(plano)).toEqual([[" Streaming ", "NOVO_SO_NO_MES", null]]);
    expect(operacoes(plano).novasSoNoMes).toBe(true);
    expect(escritas(plano)).toEqual({
      recorrenciasNovas: [
        {
          natureza: "DESPESA",
          descricao: "Streaming",
          valor: 300,
          meioPagamentoId: CONTA,
          chaveCategoria: null,
        },
      ],
    });
  });

  it("fixo de planilha sem linha sai só do mês (AC 4)", () => {
    const plano = planejar({}, { fixos: [fixo("r-1", "Academia", 1200)] });

    expect(escritas(plano)).toEqual({ foraDoMes: ["r-1"] });
    expect(plano.saem).toEqual([{ id: "r-1", descricao: "Academia", valor: 1200, parcelas: null }]);
    expect(plano.mudancas).toBe(1);
  });

  it("fixo que um reenvio tirou volta com o valor da linha (AC 6)", () => {
    const plano = planejar(
      { fixos: [["Academia", 1300]] },
      { fixos: [fixo("r-1", "Academia", 1200, { cancelada: true })] },
    );

    expect(destinos(plano)).toEqual([["Academia", "NOVO_SO_NO_MES", null]]);
    expect(escritas(plano)).toEqual({ deVoltaAoMes: [{ recorrenciaId: "r-1", valor: 1300 }] });
  });

  it("fixo que já estava fora do mês e continua fora não aparece", () => {
    const plano = planejar({}, { fixos: [fixo("r-1", "Academia", 1200, { cancelada: true })] });

    expect(escritas(plano)).toEqual({});
    expect(plano.saem).toEqual([]);
    expect(plano.ficam).toEqual([]);
  });

  it("linha com valor ilegível mantém o fixo e fica entre as não lidas (AC 7)", () => {
    const naoLidas: LinhaNaoLida[] = [
      { bloco: "FIXOS", posicao: 0, nome: "Internet", tipo: "Débito", motivo: "VALOR_VAZIO" },
    ];
    const plano = planejar({ naoLidas }, { fixos: [fixo("r-1", "Internet", 1000)] });

    expect(escritas(plano)).toEqual({});
    expect(plano.saem).toEqual([]);
    expect(plano.naoLidas).toEqual(naoLidas);
  });
});

describe("fixos homônimos (REEN-02 AC 1, REEN-06 AC 2)", () => {
  const duas: ReadonlyArray<Lida> = [
    ["Academia", 1000],
    ["Academia", 2000],
  ];

  it.each([
    ["na ordem da aba", ["r-1", 1000], ["r-2", 2000]],
    ["na ordem inversa", ["r-2", 2000], ["r-1", 1000]],
  ] as const)("a mesma aba não troca os valores, com os gravados %s", (_, a, b) => {
    const plano = planejar(
      { fixos: duas },
      { fixos: [fixo(a[0], "Academia", a[1]), fixo(b[0], "Academia", b[1])] },
    );

    expect(escritas(plano)).toEqual({});
    expect(plano.mudancas).toBe(0);
  });

  it("a linha igual fica com o seu, e o pago de outro valor não muda", () => {
    const plano = planejar(
      { fixos: [["Academia", 2000]] },
      {
        fixos: [fixo("r-1", "Academia", 1000, { paga: true }), fixo("r-2", "Academia", 2000)],
      },
    );

    expect(escritas(plano)).toEqual({});
    expect(plano.ficam).toEqual([
      { id: "r-1", descricao: "Academia", valor: 1000, motivo: "JA_PAGO" },
    ]);
  });

  it("o que está no mês é reconhecido antes do que um reenvio tirou", () => {
    const plano = planejar(
      { fixos: [["Academia", 1000]] },
      {
        fixos: [
          fixo("r-1", "Academia", 1000, { cancelada: true }),
          fixo("r-2", "Academia", 1000, { daPlanilha: false }),
        ],
      },
    );

    expect(escritas(plano)).toEqual({});
    expect(plano.mudancas).toBe(0);
  });
});

describe("fixo no mês e homônimo que um reenvio tirou (REEN-02, edge case)", () => {
  const planejarComOsDois = (valor: number, tirado: number, noMes: Partial<FixoGravado> = {}) =>
    planejar(
      { fixos: [["Academia", valor]] },
      {
        fixos: [
          fixo("r-1", "Academia", tirado, { cancelada: true }),
          fixo("r-2", "Academia", 1000, noMes),
        ],
      },
    );

  it("com valor diferente dos dois, a linha muda o que está no mês", () => {
    const plano = planejarComOsDois(1500, 1200);

    expect(escritas(plano)).toEqual({ valoresDoMes: [{ recorrenciaId: "r-2", valor: 1500 }] });
  });

  it("nem o tirado de valor igual passa à frente: o mês não fica com dois", () => {
    const plano = planejarComOsDois(1200, 1200, { daPlanilha: false });

    expect(escritas(plano)).toEqual({ valoresDoMes: [{ recorrenciaId: "r-2", valor: 1200 }] });
    expect(plano.ficam).toEqual([]);
  });

  it("entre dois tirados, volta o de valor igual", () => {
    const plano = planejar(
      { fixos: [["Academia", 1200]] },
      {
        fixos: [
          fixo("r-1", "Academia", 1000, { cancelada: true }),
          fixo("r-2", "Academia", 1200, { cancelada: true }),
        ],
      },
    );

    expect(escritas(plano)).toEqual({ deVoltaAoMes: [{ recorrenciaId: "r-2", valor: 1200 }] });
  });
});

describe("fixos no último mês importado (REEN-02 AC 5)", () => {
  it("alterado, novo e retirado valem do mês em diante", () => {
    const plano = planejar(
      {
        fixos: [
          ["Internet", 1100],
          ["Streaming", 300],
        ],
      },
      {
        temMesSeguinte: false,
        fixos: [fixo("r-1", "Internet", 1000), fixo("r-2", "Academia", 1200)],
      },
    );

    expect(destinos(plano)).toEqual([
      ["Internet", "VALOR_NOVO_EM_DIANTE", 1000],
      ["Streaming", "NOVO", null],
    ]);
    expect(operacoes(plano).novasSoNoMes).toBe(false);
    expect(escritas(plano)).toEqual({
      recorrenciasNovas: [expect.objectContaining({ descricao: "Streaming", valor: 300 })],
      reajustes: [{ recorrenciaId: "r-1", valor: 1100 }],
      encerramentos: ["r-2"],
    });
    expect(plano.mudancas).toBe(3);
  });
});

describe("compras parceladas (REEN-03)", () => {
  it("reconhece com qualquer diferença de valor e muda só a parcela do mês (AC 1 e 2)", () => {
    const plano = planejar(
      { cartao: [["Sofá", 2, 4, 9000]] },
      { compras: [compra("c-1", "Sofá", 2, 4, 1000)] },
    );

    expect(destinos(plano)).toEqual([["Sofá", "VALOR_NOVO", 1000]]);
    expect(escritas(plano)).toEqual({ parcelas: [{ compraId: "c-1", numero: 2, valor: 9000 }] });
  });

  it("entre homônimas, a linha igual fica com a sua antes de a alterada escolher (AC 1)", () => {
    const plano = planejar(
      {
        cartao: [
          ["Livro", 1, 2, 2900],
          ["Livro", 1, 2, 3000],
        ],
      },
      { compras: [compra("c-20", "Livro", 1, 2, 2000), compra("c-30", "Livro", 1, 2, 3000)] },
    );

    expect(escritas(plano)).toEqual({ parcelas: [{ compraId: "c-20", numero: 1, valor: 2900 }] });
    expect(plano.linhas.map((l) => [l.valor, l.destino])).toEqual([
      [2900, "VALOR_NOVO"],
      [3000, "SEM_MUDANCA"],
    ]);
  });

  it("linha não reconhecida vira compra com as parcelas de n a t (AC 3)", () => {
    const plano = planejar({ cartao: [["Fone ", 1, 3, 3334]] });

    expect(destinos(plano)).toEqual([["Fone ", "COMPRA_NOVA", null]]);
    expect(escritas(plano)).toEqual({
      comprasNovas: [
        {
          descricao: "Fone",
          meioPagamentoId: ROXO,
          chaveCategoria: null,
          qtdParcelas: 3,
          parcelaInicial: 1,
          valorParcela: 3334,
        },
      ],
    });
  });

  describe("compra que começa no mês seguinte (AC 4)", () => {
    const comeca = (mudancas: Partial<CompraQueComeca> = {}): CompraQueComeca => ({
      compraId: "c-9",
      descricao: "Tênis",
      meioPagamentoId: ROXO,
      qtdParcelas: 5,
      parcelaInicial: 3,
      valor: c(1000),
      vigente: vigente(3, 5, 1000),
      ...mudancas,
    });

    it("recebe a parcela anterior, com amortizado e total refeitos", () => {
      const plano = planejar(
        { cartao: [["tênis", 2, 5, 1100]] },
        { comecamNoMesSeguinte: [comeca()] },
      );

      expect(destinos(plano)).toEqual([["tênis", "JUNTA_SE_A_COMPRA", null]]);
      // Amortizado: 1100 × 1. Total: 1100 + 1100 + 3 × 1000.
      expect(escritas(plano)).toEqual({
        parcelasAnteriores: [
          {
            compraId: "c-9",
            numero: 2,
            valor: 1100,
            valorAmortizadoAnterior: 1100,
            valorTotal: 5200,
          },
        ],
      });
    });

    it.each([
      ["101 centavos de diferença", { valor: c(999) }],
      ["outro nome", { descricao: "Bota" }],
      ["outro meio", { meioPagamentoId: "verde" }],
      ["outro total de parcelas", { qtdParcelas: 6 }],
      ["parcela inicial que não é a seguinte", { parcelaInicial: 4 }],
    ])("não se aplica com %s: vira compra nova", (_, mudancas) => {
      const plano = planejar(
        { cartao: [["Tênis", 2, 5, 1100]] },
        { comecamNoMesSeguinte: [comeca(mudancas)] },
      );

      expect(destinos(plano)).toEqual([["Tênis", "COMPRA_NOVA", null]]);
    });

    it("cada compra recebe uma linha só", () => {
      const plano = planejar(
        {
          cartao: [
            ["Tênis", 2, 5, 1000],
            ["Tênis", 2, 5, 1000],
          ],
        },
        { comecamNoMesSeguinte: [comeca()] },
      );

      expect(plano.linhas.map((l) => l.destino)).toEqual(["JUNTA_SE_A_COMPRA", "COMPRA_NOVA"]);
    });
  });

  it("compra de planilha sem linha sai do mês em diante, menos o que está pago (AC 5)", () => {
    const plano = planejar(
      {},
      { compras: [compra("c-1", "Sofá", 2, 5, 1000, { vigente: vigente(2, 5, 1000, [4]) })] },
    );

    expect(plano.saem).toEqual([
      {
        id: "c-1",
        descricao: "Sofá",
        valor: 1000,
        parcelas: { quantidade: 3, ultima: "2027-01" },
      },
    ]);
    // Amortizado 1000 + a parcela 4, paga.
    expect(escritas(plano)).toEqual({
      exclusoes: [{ compraId: "c-1", numeros: [2, 3, 5], valorTotal: 2000 }],
    });
  });

  it("sem parcela a tirar, a compra fica", () => {
    const plano = planejar(
      {},
      { compras: [compra("c-1", "Sofá", 2, 2, 1000, { vigente: vigente(2, 2, 1000, [2]) })] },
    );

    expect(escritas(plano)).toEqual({});
    expect(plano.ficam).toEqual([{ id: "c-1", descricao: "Sofá", valor: 1000, motivo: "JA_PAGO" }]);
  });
});

describe("gastos do mês e entradas avulsas (REEN-04)", () => {
  it("linha igual a avulso de planilha não muda nada (AC 1)", () => {
    const plano = planejar(
      { gastos: [["Feira", 8740]], entradas: [["Reembolso", 15000]] },
      {
        avulsos: [
          avulso("a-1", "FEIRA", 8740),
          avulso("a-2", "Reembolso", 15000, { natureza: "RECEITA" }),
        ],
      },
    );

    expect(plano.linhas.map((l) => l.destino)).toEqual(["SEM_MUDANCA", "SEM_MUDANCA"]);
    expect(escritas(plano)).toEqual({});
  });

  it("linha igual a avulso feito à mão é avisada e não duplica (AC 2)", () => {
    const plano = planejar(
      { gastos: [["Feira", 8740]] },
      { avulsos: [avulso("a-1", "Feira", 8740, { daPlanilha: false })] },
    );

    expect(destinos(plano)).toEqual([["Feira", "JA_LANCADO_A_MAO", null]]);
    expect(escritas(plano)).toEqual({});
    expect(plano.ficam).toEqual([]);
    expect(plano.mudancas).toBe(0);
  });

  it("mesmo nome e meio com outro valor muda o avulso de planilha (AC 3)", () => {
    const plano = planejar(
      { gastos: [["Feira", 9000]] },
      { avulsos: [avulso("a-1", "Feira", 8740)] },
    );

    expect(destinos(plano)).toEqual([["Feira", "VALOR_NOVO", 8740]]);
    expect(escritas(plano)).toEqual({ valoresDeAvulsos: [{ id: "a-1", valor: 9000 }] });
  });

  it("avulso feito à mão com outro valor não é tocado: a linha é nova (AC 3 e 4)", () => {
    const plano = planejar(
      { gastos: [["Feira ", 9000]] },
      { avulsos: [avulso("a-1", "Feira", 8740, { daPlanilha: false })] },
    );

    expect(destinos(plano)).toEqual([["Feira ", "NOVO", null]]);
    expect(escritas(plano)).toEqual({
      avulsosNovos: [
        {
          natureza: "DESPESA",
          descricao: "Feira",
          valor: 9000,
          meioPagamentoId: CONTA,
          chaveCategoria: null,
          chaveDeOrigem: "2026-10|GASTOS|0",
        },
      ],
    });
    expect(plano.ficam).toEqual([
      { id: "a-1", descricao: "Feira", valor: 8740, motivo: "FEITO_A_MAO" },
    ]);
  });

  it.each([
    ["natureza", { natureza: "RECEITA" as const }],
    ["meio", { meioPagamentoId: ROXO }],
    ["nome", { descricao: "Padaria" }],
  ])("não reconhece avulso que difere em %s (AC 1 a 3)", (_, mudancas) => {
    const plano = planejar(
      { gastos: [["Feira", 8740]] },
      { avulsos: [avulso("a-1", "Feira", 8740, mudancas)] },
    );

    expect(destinos(plano)).toEqual([["Feira", "NOVO", null]]);
  });

  it("avulso de planilha sem linha é cancelado (AC 5)", () => {
    const plano = planejar({}, { avulsos: [avulso("a-1", "Padaria", 1200)] });

    expect(escritas(plano)).toEqual({ cancelamentos: ["a-1"] });
    expect(plano.saem).toEqual([{ id: "a-1", descricao: "Padaria", valor: 1200, parcelas: null }]);
  });

  it("duas linhas iguais correspondem a dois avulsos, e a terceira é nova (AC 6)", () => {
    const plano = planejar(
      {
        gastos: [
          ["Café", 500],
          ["Café", 500],
          ["Café", 500],
        ],
      },
      { avulsos: [avulso("a-1", "Café", 500, { daPlanilha: false }), avulso("a-2", "Café", 500)] },
    );

    expect(plano.linhas.map((l) => l.destino)).toEqual(["SEM_MUDANCA", "JA_LANCADO_A_MAO", "NOVO"]);
  });

  it("um gasto novo de mesmo nome não toma o avulso que é igual a outra linha", () => {
    const plano = planejar(
      {
        gastos: [
          ["Mercado", 7000],
          ["Mercado", 5000],
        ],
      },
      { avulsos: [avulso("a-1", "Mercado", 5000)] },
    );

    expect(plano.linhas.map((l) => [l.valor, l.destino])).toEqual([
      [7000, "NOVO"],
      [5000, "SEM_MUDANCA"],
    ]);
  });
});

describe("o que está pago e o que foi feito à mão (REEN-05)", () => {
  const pago = { paga: true };
  const aMao = { daPlanilha: false };

  it("ficam sem alteração quando não aparecem na aba, com o motivo (AC 1 e 2)", () => {
    const plano = planejar(
      {},
      {
        fixos: [fixo("r-1", "Aluguel", 1000, pago), fixo("r-2", "Luz", 200, aMao)],
        compras: [
          compra("c-1", "Sofá", 1, 3, 300, { ...pago, vigente: vigente(1, 3, 300, [1]) }),
          compra("c-2", "Mesa", 1, 3, 400, aMao),
        ],
        avulsos: [avulso("a-1", "Feira", 50, pago), avulso("a-2", "Bolo", 60, aMao)],
      },
    );

    expect(escritas(plano)).toEqual({});
    expect(plano.saem).toEqual([]);
    expect(plano.mudancas).toBe(0);
    expect(plano.ficam).toEqual([
      { id: "r-1", descricao: "Aluguel", valor: 1000, motivo: "JA_PAGO" },
      { id: "r-2", descricao: "Luz", valor: 200, motivo: "FEITO_A_MAO" },
      { id: "c-1", descricao: "Sofá", valor: 300, motivo: "JA_PAGO" },
      { id: "c-2", descricao: "Mesa", valor: 400, motivo: "FEITO_A_MAO" },
      { id: "a-1", descricao: "Feira", valor: 50, motivo: "JA_PAGO" },
      { id: "a-2", descricao: "Bolo", valor: 60, motivo: "FEITO_A_MAO" },
    ]);
  });

  it("investimento fica, mesmo que o backfill o tenha dado como de planilha (REEN-05 AC 2)", () => {
    const investimento = { natureza: "INVESTIMENTO" as const };
    const plano = planejar(
      {},
      {
        fixos: [
          fixo("r-1", "Reserva", 500, investimento),
          fixo("r-2", "Previdência", 300, { ...investimento, cancelada: true }),
        ],
      },
    );

    expect(escritas(plano)).toEqual({});
    expect(plano.saem).toEqual([]);
    expect(plano.ficam).toEqual([
      { id: "r-1", descricao: "Reserva", valor: 500, motivo: "FEITO_A_MAO" },
    ]);
  });
});

describe("linha que não deu para ler (REEN-05 AC 5)", () => {
  const ilegivel = (bloco: LinhaNaoLida["bloco"], nome: string, tipo: string): LinhaNaoLida => ({
    bloco,
    posicao: 0,
    nome,
    tipo,
    motivo: "VALOR_VAZIO",
  });

  it("compra, gasto e entrada avulsa ficam, com o motivo", () => {
    const plano = planejar(
      {
        naoLidas: [
          ilegivel("CARTAO", "SOFÁ", "Cartão Roxo"),
          ilegivel("GASTOS", "Feira", "Débito"),
          ilegivel("ENTRADAS", "Reembolso", ""),
        ],
      },
      {
        compras: [compra("c-1", "Sofá", 1, 3, 300)],
        avulsos: [
          avulso("a-1", "Feira", 50),
          avulso("a-2", "Reembolso", 70, { natureza: "RECEITA" }),
        ],
      },
    );

    expect(escritas(plano)).toEqual({});
    expect(plano.saem).toEqual([]);
    expect(plano.ficam).toEqual([
      { id: "c-1", descricao: "Sofá", valor: 300, motivo: "LINHA_NAO_LIDA" },
      { id: "a-1", descricao: "Feira", valor: 50, motivo: "LINHA_NAO_LIDA" },
      { id: "a-2", descricao: "Reembolso", valor: 70, motivo: "LINHA_NAO_LIDA" },
    ]);
  });

  it("um Tipo desconhecido na linha não lida protege pelo nome", () => {
    const plano = planejar(
      { naoLidas: [ilegivel("FIXOS", "Aluguel", "Vale")] },
      { fixos: [fixo("r-1", "Aluguel", 1000)] },
    );

    expect(plano.ficam.map((item) => item.motivo)).toEqual(["LINHA_NAO_LIDA"]);
  });

  it("a entrada fica mesmo com um meio lembrado para o Tipo vazio dos gastos", () => {
    const plano = planejar(
      { naoLidas: [ilegivel("ENTRADAS", "Reembolso", "")] },
      { avulsos: [avulso("a-1", "Reembolso", 70, { natureza: "RECEITA" })] },
      { ...DECISOES, meios: new Map([...DECISOES.meios, ["", ROXO]]) },
    );

    expect(plano.saem).toEqual([]);
    expect(plano.ficam.map((item) => item.motivo)).toEqual(["LINHA_NAO_LIDA"]);
  });

  it("não protege o de outro nome, de outro meio nem de outro bloco", () => {
    const plano = planejar(
      {
        naoLidas: [
          ilegivel("GASTOS", "Padaria", "Débito"),
          ilegivel("GASTOS", "Bolo", "Cartão Roxo"),
          ilegivel("CARTAO", "Feira", "Débito"),
        ],
      },
      { avulsos: [avulso("a-1", "Feira", 50), avulso("a-2", "Bolo", 60)] },
    );

    expect(plano.ficam).toEqual([]);
    expect(plano.saem.map((item) => item.id)).toEqual(["a-1", "a-2"]);
  });
});

describe("o plano como um todo", () => {
  it("a mesma aba em outra ordem não muda nada (edge case)", () => {
    const gravados = {
      fixos: [fixo("r-1", "Aluguel", 1000), fixo("r-2", "Internet", 500)],
      compras: [compra("c-1", "Livro", 1, 2, 2000), compra("c-2", "Livro", 1, 2, 3000)],
      avulsos: [avulso("a-1", "Mercado", 5000), avulso("a-2", "Mercado", 7000)],
    };
    const plano = planejar(
      {
        fixos: [
          ["Internet", 500],
          ["Aluguel", 1000],
        ],
        cartao: [
          ["Livro", 1, 2, 3000],
          ["Livro", 1, 2, 2000],
        ],
        gastos: [
          ["Mercado", 7000],
          ["Mercado", 5000],
        ],
      },
      gravados,
    );

    expect(escritas(plano)).toEqual({});
    expect(plano.mudancas).toBe(0);
  });

  it('com "Tipo" desconhecido devolve só a pendência (edge case)', () => {
    const plano = planejar({ gastos: [["Feira", 8740, "Cartão Novo"]] });

    expect(plano.pendencias.tiposSemMeio).toEqual([
      { chave: "cartão novo", nome: "Cartão Novo", linhas: 1 },
    ]);
    expect(plano.operacoes).toBeNull();
    expect(plano.linhas).toEqual([]);
    expect(plano.mudancas).toBe(0);
  });

  it("lembra as decisões que a aba usou", () => {
    const plano = planejar({ gastos: [["Feira", 100]], entradas: [["Reembolso", 200]] });

    expect([...operacoes(plano).decisoes.meios]).toEqual([["débito", CONTA]]);
    expect([...operacoes(plano).decisoes.entradas.keys()]).toEqual(["reembolso"]);
  });
});
