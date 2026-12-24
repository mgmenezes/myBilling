import type { Pool } from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  type CadastroBase,
  limparDados,
  recriarBancoDeTeste,
  semearCadastroBase,
  URL_BANCO_DE_TESTE,
} from "@/infrastructure/db/testing/banco-de-teste";

/**
 * As Server Actions de pagamento contra o Postgres real (AD-010), com a
 * ocorrência de um fixo: é ela que Todo mês paga e acerta (FTM-03, FTM-04).
 *
 * O que está sob teste é a borda: a sessão, o que é gravado e as rotas
 * revalidadas. `next/cache` é o único módulo trocado por dublê, porque
 * `revalidatePath` exige um contexto de requisição do Next que não existe aqui.
 */

process.env.DATABASE_URL = URL_BANCO_DE_TESTE;
process.env.AUTH_SECRET ??= "segredo-local-de-teste-nao-e-credencial";
process.env.AUTH_GOOGLE_ID ??= "client-id-placeholder";
process.env.AUTH_GOOGLE_SECRET ??= "client-secret-placeholder";
process.env.EMAILS_PERMITIDOS = "pessoa-a@example.com,pessoa-b@example.com";

/** "rota tipo", na ordem em que foram pedidas. */
const revalidadas: string[] = [];
vi.mock("next/cache", () => ({
  revalidatePath: (rota: string, tipo?: string) => {
    revalidadas.push(`${rota} ${tipo ?? "-"}`);
  },
}));

let sessaoAtual: { user: { email: string; name: string } } | null = null;
vi.mock("@/infrastructure/auth/auth", async (original) => ({
  ...(await original<typeof import("@/infrastructure/auth/auth")>()),
  auth: async () => sessaoAtual,
}));

const { alternarPagamento, confirmarValorDaOcorrencia } = await import("./pagamentos");
const { criarPool } = await import("@/infrastructure/db/client");

/** As três telas que mostram o pagamento: a lista, Todo mês e a Visão geral. */
const AS_TRES_TELAS = [
  "/[competencia] page",
  "/[competencia]/fixos page",
  "/[competencia]/lancamentos page",
];

let pool: Pool;
let base: CadastroBase;
let ocorrenciaId: string;

/** "Fixo A", R$ 100,00 por mês, com a ocorrência de março gravada e não paga. */
async function semearOcorrencia(): Promise<string> {
  const recorrencia = await pool.query<{ id: string }>(
    `INSERT INTO recorrencia (descricao, natureza, categoria_id, usuario_id, meio_pagamento_id,
       competencia_inicio, dia_vencimento)
     VALUES ('Fixo A', 'DESPESA', $1, $2, $3, '2026-03-01', 10) RETURNING id`,
    [base.categoriaId, base.usuarioId, base.contaId],
  );
  const { rows } = await pool.query<{ id: string }>(
    `INSERT INTO movimento (natureza, origem, descricao, competencia, data_evento, valor_centavos,
       valor_previsto_centavos, categoria_id, usuario_id, meio_pagamento_id, recorrencia_id)
     VALUES ('DESPESA', 'RECORRENCIA', 'Fixo A', '2026-03-01', '2026-03-10', 10000, 10000,
       $1, $2, $3, $4)
     RETURNING id`,
    [base.categoriaId, base.usuarioId, base.contaId, recorrencia.rows[0]?.id],
  );
  const linha = rows[0];
  if (!linha) {
    throw new Error("a ocorrência não foi gravada");
  }
  return linha.id;
}

async function gravado(): Promise<{
  pago: boolean;
  valor: number;
  previsto: number | null;
}> {
  const { rows } = await pool.query<{
    pago: boolean;
    valor: number;
    previsto: number | null;
  }>(
    `SELECT pago_em IS NOT NULL AS pago, valor_centavos::int AS valor,
            valor_previsto_centavos::int AS previsto
       FROM movimento WHERE id = $1`,
    [ocorrenciaId],
  );
  const linha = rows[0];
  if (!linha) {
    throw new Error("a ocorrência sumiu");
  }
  return linha;
}

beforeAll(async () => {
  pool = criarPool(URL_BANCO_DE_TESTE);
  await recriarBancoDeTeste(pool);
}, 60_000);

afterAll(async () => {
  await pool.end();
});

beforeEach(async () => {
  await limparDados(pool);
  base = await semearCadastroBase(pool);
  ocorrenciaId = await semearOcorrencia();
  sessaoAtual = { user: { email: "pessoa-a@example.com", name: "Pessoa A" } };
  revalidadas.length = 0;
});

describe("alternarPagamento, na ocorrência de um fixo (FTM-03, ACs 2 e 6)", () => {
  it("pagar grava o pagamento e revalida a lista, Todo mês e a Visão geral", async () => {
    const resultado = await alternarPagamento(ocorrenciaId, true);

    expect(resultado.ok).toBe(true);
    expect((await gravado()).pago).toBe(true);
    expect([...revalidadas].sort()).toEqual(AS_TRES_TELAS);
  });

  it("desfazer apaga o pagamento e revalida as mesmas três telas", async () => {
    await alternarPagamento(ocorrenciaId, true);
    revalidadas.length = 0;

    const resultado = await alternarPagamento(ocorrenciaId, false);

    expect(resultado.ok).toBe(true);
    expect((await gravado()).pago).toBe(false);
    expect([...revalidadas].sort()).toEqual(AS_TRES_TELAS);
  });

  it("sem sessão, nada é gravado nem revalidado", async () => {
    sessaoAtual = null;

    const resultado = await alternarPagamento(ocorrenciaId, true);

    expect(resultado.ok).toBe(false);
    expect((await gravado()).pago).toBe(false);
    expect(revalidadas).toEqual([]);
  });

  it("um id que não é de lançamento nenhum é recusado, sem revalidar", async () => {
    const resultado = await alternarPagamento("", true);

    expect(resultado.ok).toBe(false);
    expect(revalidadas).toEqual([]);
  });
});

describe("confirmarValorDaOcorrencia (FTM-04, ACs 2 a 4)", () => {
  it("grava o valor do mês, mantém a previsão e revalida as três telas", async () => {
    const resultado = await confirmarValorDaOcorrencia(ocorrenciaId, 10550);

    expect(resultado).toEqual({ ok: true, data: { valorCentavos: 10550 } });
    expect(await gravado()).toEqual({ pago: false, valor: 10550, previsto: 10000 });
    expect([...revalidadas].sort()).toEqual(AS_TRES_TELAS);
  });

  it("não mexe na vigência do fixo: os outros meses continuam com a previsão", async () => {
    await confirmarValorDaOcorrencia(ocorrenciaId, 10550);

    const versoes = await pool.query("SELECT 1 FROM recorrencia_versao");
    expect(versoes.rowCount).toBe(0);
    const recorrencias = await pool.query("SELECT 1 FROM recorrencia");
    expect(recorrencias.rowCount).toBe(1);
  });

  it("zero não é valor: recusa, mantém o que estava e não revalida", async () => {
    const resultado = await confirmarValorDaOcorrencia(ocorrenciaId, 0);

    expect(resultado.ok).toBe(false);
    expect(await gravado()).toEqual({ pago: false, valor: 10000, previsto: 10000 });
    expect(revalidadas).toEqual([]);
  });

  it("um id que não é de lançamento nenhum é recusado, sem gravar nem revalidar", async () => {
    const resultado = await confirmarValorDaOcorrencia("", 10550);

    expect(resultado.ok).toBe(false);
    expect(await gravado()).toEqual({ pago: false, valor: 10000, previsto: 10000 });
    expect(revalidadas).toEqual([]);
  });

  it("sem sessão, nada é gravado nem revalidado", async () => {
    sessaoAtual = null;

    const resultado = await confirmarValorDaOcorrencia(ocorrenciaId, 10550);

    expect(resultado.ok).toBe(false);
    expect(await gravado()).toEqual({ pago: false, valor: 10000, previsto: 10000 });
    expect(revalidadas).toEqual([]);
  });
});
