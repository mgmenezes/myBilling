import { describe, expect, it } from "vitest";
import { criarCompraParcelada } from "@/application/compras/criar-compra-parcelada/handler";
import type { Fakes } from "@/application/ports/fakes";
import { materializarRecorrencias } from "@/application/recorrencias/materializar/handler";
import type { Cents } from "@/domain";
import {
  type EntradaGravarImportacao,
  gravarImportacao,
  type ResumoDaImportacao,
} from "../gravar-importacao/handler";
import {
  CONTA,
  c,
  conteudoDaFixture,
  criarCenario,
  DECISOES_DE_OUTUBRO,
  DECISOES_NOVAS_DE_NOVEMBRO,
  type Mes,
  PESSOA_A,
  ROXO,
  SEM_DECISOES,
} from "../testing/cenario";

/**
 * O reenvio de um mês já importado, sobre os fakes e pela porta da frente
 * (`gravarImportacao`): o que muda no mês, o que não muda nos outros, e a
 * repetição que não muda nada (REEN-02 a REEN-06).
 */

const COMPETENCIAS: Record<Mes, string> = {
  Outubro: "2026-10",
  Novembro: "2026-11",
  Dezembro: "2026-12",
};

/** Troca trechos da aba; um trecho que não existe é defeito do teste. */
function aba(mes: Mes, trocas: ReadonlyArray<readonly [string, string]> = []): string {
  return trocas.reduce((texto, [de, para]) => {
    if (!texto.includes(de)) {
      throw new Error(`a fixture de ${mes} não tem "${de}"`);
    }
    return texto.replace(de, para);
  }, conteudoDaFixture(mes));
}

let instante = 0;

async function enviar(
  fakes: Fakes,
  mes: Mes,
  trocas: ReadonlyArray<readonly [string, string]> = [],
  mudancas: Partial<EntradaGravarImportacao> = {},
): Promise<ResumoDaImportacao> {
  instante += 1;
  const resultado = await gravarImportacao(fakes.transacao, {
    nomeArquivo: `Planilha 2026 - ${mes}.csv`,
    conteudo: aba(mes, trocas),
    competencia: c(COMPETENCIAS[mes]),
    decisoes: SEM_DECISOES,
    confirmouDivergencia: true,
    usuarioId: PESSOA_A,
    agora: new Date(Date.UTC(2026, 11, 23, 12, 0, instante)).toISOString(),
    ...mudancas,
  });
  if (!resultado.ok) {
    throw new Error(`o envio de ${mes} foi recusado: ${resultado.error.code}`);
  }
  return resultado.value;
}

const abrir = (fakes: Fakes, mes: Mes) => materializarRecorrencias(fakes, c(COMPETENCIAS[mes]), 0);

/** Outubro importado e aberto; com `ate: "Novembro"`, novembro também. */
async function cenario(
  ate: "Outubro" | "Novembro",
  trocasDeOutubro: ReadonlyArray<readonly [string, string]> = [],
): Promise<Fakes> {
  const fakes = criarCenario();
  await enviar(fakes, "Outubro", trocasDeOutubro, { decisoes: DECISOES_DE_OUTUBRO });
  await abrir(fakes, "Outubro");
  if (ate === "Novembro") {
    await enviar(fakes, "Novembro", [], { decisoes: DECISOES_NOVAS_DE_NOVEMBRO });
    await abrir(fakes, "Novembro");
  }
  return fakes;
}

/** O que o mês mostra: nome, meio, parcela, valor e pagamento, em ordem estável. */
function doMes(fakes: Fakes, competencia: string): string[] {
  return [...fakes.estado.movimentos.values()]
    .filter((m) => m.competencia === competencia && m.canceladoEm === null)
    .map((m) =>
      [m.descricao, m.meioPagamentoId, m.numeroParcela ?? "-", m.valor, m.pagoEm ?? "-"].join("|"),
    )
    .sort();
}

const chamados = (fakes: Fakes, competencia: string, descricao: string) =>
  doMes(fakes, competencia).filter((linha) => linha.startsWith(`${descricao}|`));

function idDe(fakes: Fakes, competencia: string, descricao: string): string {
  const achado = [...fakes.estado.movimentos.values()].find(
    (m) => m.competencia === competencia && m.descricao === descricao && m.canceladoEm === null,
  );
  if (achado === undefined) {
    throw new Error(`${descricao} não está em ${competencia}`);
  }
  return achado.id;
}

function recorrencia(fakes: Fakes, descricao: string, meio: string) {
  const achada = [...fakes.estado.recorrencias.values()].findLast(
    ({ recorrencia: r }) => r.descricao === descricao && r.meioPagamentoId === meio,
  );
  return (
    achada && {
      inicio: achada.recorrencia.competenciaInicio,
      fim: achada.recorrencia.competenciaFim,
      versoes: achada.versoes.map((v) => [v.vigenteDesde, v.valorPrevisto]),
    }
  );
}

const INTERNET_MAIS_CARA = [
  '10/10/2026,Cartão Roxo,Assinaturas,"R$ 100,00"',
  '10/10/2026,Cartão Roxo,Assinaturas,"R$ 130,00"',
] as const;
const NATACAO_NO_LUGAR_DA_ACADEMIA = [
  "Academia,,FALSE,15/10/2026,Cartão Roxo",
  "Natação,,FALSE,15/10/2026,Cartão Roxo",
] as const;
const SEM_OCULOS = [',,Óculos,2/5,,20/09/2026,Débito,Saúde,"R$ 80,00"', ",,,,,,,,"] as const;
const SEM_FARMACIA = ['Farmácia,02/10/2026,Cartão Roxo,Saúde,"R$ 25,10"', ",,,,"] as const;
const FEIRA_MAIS_CARA = [
  'Feira,19/09/2026,Débito,Mercado,"R$ 87,40"',
  'Feira,19/09/2026,Débito,Mercado,"R$ 90,00"',
] as const;

describe("reenvio: o mesmo arquivo (REEN-06 AC 2 e 4)", () => {
  it("não cria, não altera e não retira nada, e o próximo mês continua dezembro", async () => {
    const fakes = await cenario("Novembro");
    const antes = structuredClone(fakes.estado);

    const resumo = await enviar(fakes, "Outubro");

    expect(resumo).toEqual({
      tipo: "REENVIO",
      competencia: "2026-10",
      proxima: "2026-12",
      criados: 0,
      alterados: 0,
      retirados: 0,
    });
    expect(fakes.estado).toEqual(antes);
  });

  it("um reenvio com mudanças, repetido, não muda nada na segunda vez", async () => {
    const fakes = await cenario("Novembro");
    const trocas = [
      INTERNET_MAIS_CARA,
      NATACAO_NO_LUGAR_DA_ACADEMIA,
      SEM_OCULOS,
      SEM_FARMACIA,
      FEIRA_MAIS_CARA,
    ];
    await enviar(fakes, "Outubro", trocas);
    await abrir(fakes, "Outubro");
    const antes = structuredClone(fakes.estado);

    const resumo = await enviar(fakes, "Outubro", trocas);

    expect(resumo).toMatchObject({ criados: 0, alterados: 0, retirados: 0 });
    expect(fakes.estado).toEqual(antes);
  });

  it("registra o arquivo novo no lugar do anterior, sem segunda importação do mês", async () => {
    const fakes = await cenario("Novembro");

    await enviar(fakes, "Outubro", [], { nomeArquivo: "Outubro corrigido.csv" });

    expect(fakes.estado.importacoes.map((i) => [i.competencia, i.nomeArquivo])).toEqual([
      ["2026-10", "Outubro corrigido.csv"],
      ["2026-11", "Planilha 2026 - Novembro.csv"],
    ]);
  });
});

describe("reenvio: fixos com mês importado depois (REEN-02 AC 2 a 4 e 6)", () => {
  it("valor novo, fixo novo e fixo a menos valem só em outubro; novembro fica igual", async () => {
    const fakes = await cenario("Novembro");
    const novembro = doMes(fakes, "2026-11");

    const resumo = await enviar(fakes, "Outubro", [
      INTERNET_MAIS_CARA,
      NATACAO_NO_LUGAR_DA_ACADEMIA,
    ]);
    await abrir(fakes, "Outubro");
    await abrir(fakes, "Novembro");

    expect(chamados(fakes, "2026-10", "Internet")).toEqual([`Internet|${ROXO}|-|13000|-`]);
    expect(chamados(fakes, "2026-10", "Natação")).toEqual([`Natação|${ROXO}|-|12000|-`]);
    expect(chamados(fakes, "2026-10", "Academia")).toEqual([`Academia|${CONTA}|-|12000|-`]);
    expect(doMes(fakes, "2026-11")).toEqual(novembro);
    expect(resumo).toMatchObject({ criados: 1, alterados: 1, retirados: 1 });
  });

  it("não cria vigência e a recorrência nova começa e termina em outubro (AC 2 e 3)", async () => {
    const fakes = await cenario("Novembro");

    await enviar(fakes, "Outubro", [INTERNET_MAIS_CARA, NATACAO_NO_LUGAR_DA_ACADEMIA]);

    expect(recorrencia(fakes, "Internet", ROXO)?.versoes).toEqual([
      ["2026-10", 10000],
      ["2026-11", 11000],
    ]);
    expect(recorrencia(fakes, "Natação", ROXO)).toEqual({
      inicio: "2026-10",
      fim: "2026-10",
      versoes: [["2026-10", 12000]],
    });
  });

  it("a linha que volta reativa a ocorrência com o valor dela, sem criar outro fixo (AC 6)", async () => {
    const fakes = await cenario("Novembro");
    await enviar(fakes, "Outubro", [NATACAO_NO_LUGAR_DA_ACADEMIA]);
    const fixos = fakes.estado.recorrencias.size;

    const resumo = await enviar(fakes, "Outubro", [
      ['15/10/2026,Cartão Roxo,Saúde,"R$ 120,00"', '15/10/2026,Cartão Roxo,Saúde,"R$ 125,00"'],
    ]);

    expect(chamados(fakes, "2026-10", "Academia")).toEqual([
      `Academia|${ROXO}|-|12500|-`,
      `Academia|${CONTA}|-|12000|-`,
    ]);
    expect(chamados(fakes, "2026-10", "Natação")).toEqual([]);
    expect(fakes.estado.recorrencias.size).toBe(fixos);
    expect(resumo).toMatchObject({ criados: 1, alterados: 0, retirados: 1 });
  });

  it("com o mês ainda não aberto, o resultado é o mesmo (Edge Case)", async () => {
    const trocas = [INTERNET_MAIS_CARA, NATACAO_NO_LUGAR_DA_ACADEMIA];
    const aberto = await cenario("Novembro");
    const fechado = criarCenario();
    await enviar(fechado, "Outubro", [], { decisoes: DECISOES_DE_OUTUBRO });
    await enviar(fechado, "Novembro", [], { decisoes: DECISOES_NOVAS_DE_NOVEMBRO });

    const resumoAberto = await enviar(aberto, "Outubro", trocas);
    const resumoFechado = await enviar(fechado, "Outubro", trocas);
    await abrir(aberto, "Outubro");
    await abrir(fechado, "Outubro");

    expect(resumoFechado).toEqual(resumoAberto);
    expect(doMes(fechado, "2026-10")).toEqual(doMes(aberto, "2026-10"));
  });
});

describe("reenvio: fixos do último mês importado (REEN-02 AC 5)", () => {
  it("valor novo vira vigência, fixo novo não tem fim e fixo a menos é encerrado", async () => {
    const fakes = await cenario("Outubro");

    const resumo = await enviar(fakes, "Outubro", [
      INTERNET_MAIS_CARA,
      NATACAO_NO_LUGAR_DA_ACADEMIA,
    ]);
    await abrir(fakes, "Novembro");

    expect(recorrencia(fakes, "Internet", ROXO)?.versoes).toEqual([["2026-10", 13000]]);
    expect(recorrencia(fakes, "Natação", ROXO)?.fim).toBeNull();
    expect(recorrencia(fakes, "Academia", ROXO)?.fim).toBe("2026-09");
    expect(chamados(fakes, "2026-10", "Internet")).toEqual([`Internet|${ROXO}|-|13000|-`]);
    expect(chamados(fakes, "2026-11", "Internet")).toEqual([`Internet|${ROXO}|-|13000|-`]);
    expect(chamados(fakes, "2026-11", "Natação")).toEqual([`Natação|${ROXO}|-|12000|-`]);
    expect(chamados(fakes, "2026-11", "Academia")).toEqual([`Academia|${CONTA}|-|12000|-`]);
    expect(resumo).toMatchObject({ criados: 1, alterados: 1, retirados: 1 });
  });

  it("o fixo pago recebe o valor novo no mês e continua pago (REEN-05 AC 3)", async () => {
    const fakes = await cenario("Outubro");
    await fakes.movimentos.marcarPagamento(idDe(fakes, "2026-10", "Internet"), "2026-10-10");

    await enviar(fakes, "Outubro", [INTERNET_MAIS_CARA]);

    expect(chamados(fakes, "2026-10", "Internet")).toEqual([`Internet|${ROXO}|-|13000|2026-10-10`]);
  });

  it("o fixo encerrado que volta à planilha nasce de novo, sem fim", async () => {
    const fakes = await cenario("Outubro");
    await enviar(fakes, "Outubro", [NATACAO_NO_LUGAR_DA_ACADEMIA]);

    await enviar(fakes, "Outubro");
    await abrir(fakes, "Outubro");

    expect(recorrencia(fakes, "Academia", ROXO)).toEqual({
      inicio: "2026-10",
      fim: null,
      versoes: [["2026-10", 12000]],
    });
    expect(chamados(fakes, "2026-10", "Academia")).toHaveLength(2);
  });

  it("não altera nenhum mês anterior (REEN-05 AC 4)", async () => {
    const fakes = await cenario("Novembro");
    const outubro = doMes(fakes, "2026-10");

    await enviar(fakes, "Novembro", [
      ['Roxo,Assinaturas,"R$ 110,00"', 'Roxo,Assinaturas,"R$ 115,00"'],
      ['Débito,Saúde,"R$ 120,00"', 'Débito,Saúde,"R$ 121,00"'],
      [',,Fone,2/3,,03/10/2026,Cartão Roxo,Eletrônicos,"R$ 33,33"', ",,,,,,,,"],
    ]);

    expect(doMes(fakes, "2026-10")).toEqual(outubro);
    expect(chamados(fakes, "2026-11", "Internet")).toEqual([`Internet|${ROXO}|-|11500|-`]);
    expect(chamados(fakes, "2026-11", "Fone")).toEqual([]);
  });
});

describe("reenvio: fixos pagos e feitos à mão no último mês (REEN-05 AC 1 e 2)", () => {
  /* É onde o erro custa mais: no último mês, sair é encerrar dali em diante. */
  it("o fixo pago que não está na planilha continua, sem ser encerrado", async () => {
    const fakes = await cenario("Outubro");
    const ids = [...fakes.estado.movimentos.values()].filter(
      (m) => m.descricao === "Academia" && m.meioPagamentoId === ROXO,
    );
    await fakes.movimentos.marcarPagamento(ids[0]?.id ?? "", "2026-10-15");

    const resumo = await enviar(fakes, "Outubro", [
      [',,Academia,,FALSE,15/10/2026,Cartão Roxo,Saúde,"R$ 120,00"', ",,,,,,,,"],
    ]);

    expect(recorrencia(fakes, "Academia", ROXO)?.fim).toBeNull();
    expect(chamados(fakes, "2026-10", "Academia")).toContain(`Academia|${ROXO}|-|12000|2026-10-15`);
    expect(resumo).toMatchObject({ criados: 0, alterados: 0, retirados: 0 });
  });

  it("o fixo feito à mão continua, no mês e nos seguintes", async () => {
    const fakes = await cenario("Outubro");
    await fakes.recorrencias.criar({
      dados: {
        descricao: "Luz",
        natureza: "DESPESA",
        categoriaId: null,
        usuarioId: PESSOA_A,
        meioPagamentoId: CONTA,
        competenciaInicio: c("2026-10"),
        competenciaFim: null,
        diaVencimento: 12,
      },
      valorInicial: 8000 as Cents,
    });
    await abrir(fakes, "Outubro");

    const resumo = await enviar(fakes, "Outubro");
    await abrir(fakes, "Novembro");

    expect(recorrencia(fakes, "Luz", CONTA)?.fim).toBeNull();
    expect(chamados(fakes, "2026-10", "Luz")).toEqual([`Luz|${CONTA}|-|8000|-`]);
    expect(chamados(fakes, "2026-11", "Luz")).toEqual([`Luz|${CONTA}|-|8000|-`]);
    expect(resumo).toMatchObject({ criados: 0, alterados: 0, retirados: 0 });
  });
});

describe("reenvio: categorias", () => {
  it("não recria nem reativa a categoria de linhas que já estão no mês", async () => {
    const fakes = await cenario("Novembro");
    for (const [indice, cat] of fakes.estado.categorias.entries()) {
      if (cat.nome === "Moradia") {
        fakes.estado.categorias[indice] = { ...cat, arquivadaEm: "2026-12-01T12:00:00.000Z" };
      } else if (cat.nome === "Saúde") {
        fakes.estado.categorias[indice] = { ...cat, nome: "Bem-estar" };
      }
    }
    const antes = structuredClone(fakes.estado.categorias);

    await enviar(fakes, "Outubro", [INTERNET_MAIS_CARA]);

    expect(fakes.estado.categorias).toEqual(antes);
  });

  it.each([
    [
      "fixo",
      "Natação",
      "Academia,,FALSE,15/10/2026,Cartão Roxo,Saúde",
      "Natação,,FALSE,15/10/2026,Cartão Roxo,Cultura",
    ],
    [
      "compra parcelada",
      "Violão",
      ",,Curso,3/3,,01/08/2026,Cartão Verde,Estudo",
      ",,Violão,1/3,,01/10/2026,Cartão Verde,Cultura",
    ],
    [
      "gasto",
      "Teatro",
      "Farmácia,02/10/2026,Cartão Roxo,Saúde",
      "Teatro,02/10/2026,Cartão Roxo,Cultura",
    ],
  ])("cria a categoria nova de um item novo: %s", async (_, nome, de, para) => {
    const fakes = await cenario("Novembro");

    await enviar(fakes, "Outubro", [[de, para]]);
    await abrir(fakes, "Outubro");

    const cultura = fakes.estado.categorias.find((cat) => cat.nome === "Cultura");
    expect(cultura).toBeDefined();
    expect(fakes.estado.movimentos.get(idDe(fakes, "2026-10", nome))?.categoriaId).toBe(
      cultura?.id,
    );
  });
});

describe("reenvio: linha que não deu para ler (REEN-05 AC 5)", () => {
  it("compra e gasto com o valor vazio ficam como estão", async () => {
    const fakes = await cenario("Novembro");
    const outubro = doMes(fakes, "2026-10");
    const novembro = doMes(fakes, "2026-11");

    const resumo = await enviar(fakes, "Outubro", [
      ['20/09/2026,Débito,Saúde,"R$ 80,00"', "20/09/2026,Débito,Saúde,"],
      ['02/10/2026,Cartão Roxo,Saúde,"R$ 25,10"', "02/10/2026,Cartão Roxo,Saúde,"],
    ]);

    expect(doMes(fakes, "2026-10")).toEqual(outubro);
    expect(doMes(fakes, "2026-11")).toEqual(novembro);
    expect(resumo).toMatchObject({ criados: 0, alterados: 0, retirados: 0 });
  });
});

describe("reenvio: compras parceladas (REEN-03)", () => {
  function compra(fakes: Fakes, descricao: string) {
    const parcelas = [...fakes.estado.movimentos.values()]
      .filter((m) => m.compraId !== null && m.descricao === descricao && m.canceladoEm === null)
      .sort((a, b) => (a.numeroParcela ?? 0) - (b.numeroParcela ?? 0));
    const cabecalho = fakes.estado.compras.get(parcelas[0]?.compraId ?? "");
    return {
      total: cabecalho?.valorTotal,
      amortizado: cabecalho?.valorAmortizadoAnterior,
      parcelas: parcelas.map((p) => [p.numeroParcela, p.competencia, p.valor]),
    };
  }

  it("a compra a mais cria as parcelas seguintes; repetir não cria nenhuma (AC 3)", async () => {
    const fakes = await cenario("Novembro");
    const comBicicleta = [
      [
        ',,Curso,3/3,,01/08/2026,Cartão Verde,Estudo,"R$ 50,00"',
        ',,Bicicleta,1/3,,01/10/2026,Cartão Roxo,Lazer,"R$ 70,00"',
      ],
    ] as const;

    await enviar(fakes, "Outubro", comBicicleta);
    await enviar(fakes, "Outubro", comBicicleta);

    expect(compra(fakes, "Bicicleta")).toEqual({
      total: 21000,
      amortizado: 0,
      parcelas: [
        [1, "2026-10", 7000],
        [2, "2026-11", 7000],
        [3, "2026-12", 7000],
      ],
    });
    expect(chamados(fakes, "2026-10", "Curso")).toEqual([]);
  });

  it("valor diferente muda só a parcela de outubro e refaz o total (AC 2)", async () => {
    const fakes = await cenario("Novembro");

    const resumo = await enviar(fakes, "Outubro", [
      ['Cartão Roxo,Casa,"R$ 210,00"', 'Cartão Roxo,Casa,"R$ 260,00"'],
    ]);

    // Sofá 7/10: amortizado 6 × 21000, mais 26000 e três de 21000.
    expect(compra(fakes, "Sofá")).toEqual({
      total: 215000,
      amortizado: 126000,
      parcelas: [
        [7, "2026-10", 26000],
        [8, "2026-11", 21000],
        [9, "2026-12", 21000],
        [10, "2027-01", 21000],
      ],
    });
    expect(resumo).toMatchObject({ criados: 0, alterados: 1, retirados: 0 });
  });

  it("a linha que só faltava em outubro junta-se à compra que começa em novembro (AC 4)", async () => {
    const semSofa = [',,Sofá,7/10,,15/04/2026,Cartão Roxo,Casa,"R$ 210,00"', ",,,,,,,,"] as const;
    const fakes = await cenario("Novembro", [semSofa]);
    expect(compra(fakes, "Sofá").parcelas[0]).toEqual([8, "2026-11", 21000]);
    const compras = fakes.estado.compras.size;

    const resumo = await enviar(fakes, "Outubro");

    expect(compra(fakes, "Sofá")).toEqual({
      total: 210000,
      amortizado: 126000,
      parcelas: [
        [7, "2026-10", 21000],
        [8, "2026-11", 21000],
        [9, "2026-12", 21000],
        [10, "2027-01", 21000],
      ],
    });
    expect(fakes.estado.compras.size).toBe(compras);
    expect(resumo).toMatchObject({ criados: 1, alterados: 0, retirados: 0 });
  });

  it("a que não aparece perde a parcela de outubro e as seguintes (AC 5)", async () => {
    const fakes = await cenario("Novembro");

    const resumo = await enviar(fakes, "Outubro", [SEM_OCULOS]);

    expect(compra(fakes, "Óculos").parcelas).toEqual([]);
    expect(resumo).toMatchObject({ criados: 0, alterados: 0, retirados: 1 });
  });

  it("paga em outubro, fica inteira, com as seguintes (REEN-05 AC 1)", async () => {
    const fakes = await cenario("Novembro");
    const antes = compra(fakes, "Óculos");
    await fakes.movimentos.marcarPagamento(idDe(fakes, "2026-10", "Óculos"), "2026-10-20");

    await enviar(fakes, "Outubro", [SEM_OCULOS]);

    expect(compra(fakes, "Óculos")).toEqual(antes);
  });

  it("feita à mão, fica (REEN-05 AC 2)", async () => {
    const fakes = await cenario("Novembro");
    await criarCompraParcelada(fakes, {
      idempotencyKey: crypto.randomUUID(),
      descricao: "Mesa",
      modo: "VALOR_PARCELA",
      valorCentavos: 4000,
      qtdParcelas: 2,
      parcelaInicial: 1,
      competenciaInicial: "2026-10",
      politicaResiduo: "PRIMEIRAS",
      categoriaId: null,
      usuarioId: PESSOA_A,
      meioPagamentoId: ROXO,
      dataEvento: "2026-10-03",
    });

    const resumo = await enviar(fakes, "Outubro");

    expect(compra(fakes, "Mesa").parcelas).toHaveLength(2);
    expect(resumo).toMatchObject({ retirados: 0 });
  });
});

describe("reenvio: gastos do mês e entradas avulsas (REEN-04)", () => {
  const lancarAMao = (fakes: Fakes, descricao: string, valor: number) =>
    fakes.movimentos.criarAvulso({
      natureza: "DESPESA",
      descricao,
      competencia: c("2026-10"),
      dataEvento: "2026-10-12",
      valor: valor as Cents,
      pagoEm: null,
      categoriaId: null,
      usuarioId: PESSOA_A,
      meioPagamentoId: CONTA,
    });

  it("valor novo grava no mesmo avulso, linha nova cria e linha a menos sai (AC 3 a 5)", async () => {
    const fakes = await cenario("Novembro");
    const feira = idDe(fakes, "2026-10", "Feira");

    const resumo = await enviar(fakes, "Outubro", [
      FEIRA_MAIS_CARA,
      ["Farmácia,02/10/2026", "Teatro,02/10/2026"],
    ]);

    expect(fakes.estado.movimentos.get(feira)?.valor).toBe(9000);
    expect(chamados(fakes, "2026-10", "Teatro")).toEqual([`Teatro|${ROXO}|-|2510|-`]);
    expect(chamados(fakes, "2026-10", "Farmácia")).toEqual([]);
    expect(resumo).toMatchObject({ criados: 1, alterados: 1, retirados: 1 });
  });

  it("o gasto que saiu e volta é criado de novo na mesma posição, com chave de origem própria", async () => {
    const fakes = await cenario("Novembro");
    await enviar(fakes, "Outubro", [SEM_FARMACIA]);

    await enviar(fakes, "Outubro");

    expect(chamados(fakes, "2026-10", "Farmácia")).toEqual([`Farmácia|${ROXO}|-|2510|-`]);
    const origem = fakes.estado.origensDeDado.get(idDe(fakes, "2026-10", "Farmácia"));
    expect(origem?.fonte).toBe("PLANILHA");
    expect(origem?.chave).toMatch(/^2026-10\|GASTOS\|\d+\|2026-12-23T/);
  });

  it("dois iguais na planilha e um à mão: o reenvio mantém três (Independent Test)", async () => {
    const duasFeiras = [
      'Farmácia,02/10/2026,Cartão Roxo,Saúde,"R$ 25,10"',
      'Feira,02/10/2026,Débito,Mercado,"R$ 87,40"',
    ] as const;
    const fakes = await cenario("Novembro", [duasFeiras]);
    await lancarAMao(fakes, "Feira", 8740);

    const resumo = await enviar(fakes, "Outubro", [duasFeiras]);

    expect(chamados(fakes, "2026-10", "Feira")).toHaveLength(3);
    expect(resumo).toMatchObject({ criados: 0, alterados: 0, retirados: 0 });
  });

  it("a linha já lançada à mão não é criada de novo (AC 2)", async () => {
    const fakes = await cenario("Novembro", [SEM_FARMACIA]);
    await lancarAMao(fakes, "Pastel", 1500);

    const resumo = await enviar(fakes, "Outubro", [
      ['Farmácia,02/10/2026,Cartão Roxo,Saúde,"R$ 25,10"', 'Pastel,02/10/2026,Débito,,"R$ 15,00"'],
    ]);

    expect(chamados(fakes, "2026-10", "Pastel")).toHaveLength(1);
    expect(resumo).toMatchObject({ criados: 0, alterados: 0, retirados: 0 });
  });

  it("o pago e o feito à mão continuam no mês sem estar na planilha (REEN-05 AC 1 e 2)", async () => {
    const fakes = await cenario("Novembro");
    await fakes.movimentos.marcarPagamento(idDe(fakes, "2026-10", "Farmácia"), "2026-10-02");
    await lancarAMao(fakes, "Pastel", 1500);

    const resumo = await enviar(fakes, "Outubro", [SEM_FARMACIA]);

    expect(chamados(fakes, "2026-10", "Farmácia")).toEqual([`Farmácia|${ROXO}|-|2510|2026-10-02`]);
    expect(chamados(fakes, "2026-10", "Pastel")).toEqual([`Pastel|${CONTA}|-|1500|-`]);
    expect(resumo).toMatchObject({ retirados: 0 });
  });

  it("o pago com valor novo mantém a data de pagamento (REEN-05 AC 3)", async () => {
    const fakes = await cenario("Novembro");
    await fakes.movimentos.marcarPagamento(idDe(fakes, "2026-10", "Feira"), "2026-10-05");

    await enviar(fakes, "Outubro", [FEIRA_MAIS_CARA]);

    expect(chamados(fakes, "2026-10", "Feira")).toEqual([`Feira|${CONTA}|-|9000|2026-10-05`]);
  });
});

describe("reenvio: recusas antes de qualquer escrita", () => {
  const recusa = (fakes: Fakes, conteudo: string, confirmouDivergencia: boolean) =>
    gravarImportacao(fakes.transacao, {
      nomeArquivo: "Planilha 2026 - Outubro.csv",
      conteudo,
      competencia: c("2026-10"),
      decisoes: SEM_DECISOES,
      confirmouDivergencia,
      usuarioId: PESSOA_A,
      agora: "2026-12-23T12:00:00.000Z",
    });

  it("divergência sem confirmação (REEN-07 AC 1)", async () => {
    const fakes = await cenario("Novembro");
    const antes = structuredClone(fakes.estado);

    const resultado = await recusa(fakes, aba("Outubro", [INTERNET_MAIS_CARA]), false);

    expect(resultado).toEqual({
      ok: false,
      error: { code: "IMPORTACAO_DIVERGENCIA_NAO_CONFIRMADA" },
    });
    expect(fakes.estado).toEqual(antes);
  });

  it("um Tipo desconhecido (Edge Case)", async () => {
    const fakes = await cenario("Novembro");
    const antes = structuredClone(fakes.estado);

    const resultado = await recusa(
      fakes,
      aba("Outubro", [["Farmácia,02/10/2026,Cartão Roxo", "Farmácia,02/10/2026,Vale"]]),
      true,
    );

    expect(resultado).toEqual({ ok: false, error: { code: "IMPORTACAO_PENDENCIA_ABERTA" } });
    expect(fakes.estado).toEqual(antes);
  });
});
