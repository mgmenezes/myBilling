import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Pool } from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  type CadastroBase,
  criarPoolDeTeste,
  limparDados,
  recriarBancoDeTeste,
  semearCadastroBase,
} from "./testing/banco-de-teste";

/**
 * O backfill de `importacao_origem` (REEN-05), executado como está no arquivo
 * da migration, sobre o que as importações antigas deixaram no banco. É ele
 * que decide o que um reenvio pode tirar de um mês importado antes desta fatia.
 */

const BACKFILL = readFileSync(
  join(process.cwd(), "drizzle", "0005_origem_da_planilha.sql"),
  "utf-8",
)
  .split("--> statement-breakpoint")
  .filter((instrucao) => instrucao.includes("INSERT INTO"));

const INSTANTE_DA_IMPORTACAO = "2026-11-05T12:00:00.123456Z";
const OUTRO_INSTANTE = "2026-11-05T12:00:00.123457Z";

let pool: Pool;
let base: CadastroBase;

beforeAll(async () => {
  pool = criarPoolDeTeste();
  await recriarBancoDeTeste(pool);
}, 60_000);

afterAll(async () => {
  await pool.end();
});

beforeEach(async () => {
  await limparDados(pool);
  base = await semearCadastroBase(pool);
  await pool.query(
    `INSERT INTO importacao (competencia, nome_arquivo, usuario_id, importada_em)
     VALUES ('2026-10-01', 'Planilha 2026 - Outubro.csv', $1, $2)`,
    [base.usuarioId, INSTANTE_DA_IMPORTACAO],
  );
});

async function criarCompra(descricao: string, criadoEm: string): Promise<string> {
  const { rows } = await pool.query<{ id: string }>(
    `INSERT INTO compra_parcelada
       (descricao, modo_entrada, valor_total_centavos, qtd_parcelas, parcela_inicial,
        competencia_compra, politica_residuo, valor_amortizado_anterior_centavos,
        usuario_id, meio_pagamento_id, idempotency_key, criado_em)
     VALUES ($1, 'TOTAL', 300, 3, 1, '2026-10-01', 'PRIMEIRAS', 0, $2, $3, $1, $4) RETURNING id`,
    [descricao, base.usuarioId, base.cartaoId, criadoEm],
  );
  return rows[0]?.id ?? "";
}

async function criarFixo(descricao: string, inicio: string, dia: number): Promise<string> {
  const { rows } = await pool.query<{ id: string }>(
    `INSERT INTO recorrencia
       (descricao, natureza, usuario_id, meio_pagamento_id, competencia_inicio, dia_vencimento)
     VALUES ($1, 'DESPESA', $2, $3, $4, $5) RETURNING id`,
    [descricao, base.usuarioId, base.contaId, inicio, dia],
  );
  return rows[0]?.id ?? "";
}

async function aplicarBackfill(): Promise<void> {
  for (const instrucao of BACKFILL) {
    await pool.query(instrucao);
  }
}

describe("backfill de importacao_origem", () => {
  it("marca só a compra criada no instante de uma importação", async () => {
    const importada = await criarCompra("Compra da planilha", INSTANTE_DA_IMPORTACAO);
    await criarCompra("Compra à mão", OUTRO_INSTANTE);

    await aplicarBackfill();

    const { rows } = await pool.query(
      "SELECT compra_id FROM importacao_origem WHERE compra_id IS NOT NULL",
    );
    expect(rows).toEqual([{ compra_id: importada }]);
  });

  it("marca só o fixo de dia 1 que começa num mês importado", async () => {
    const importado = await criarFixo("Fixo da planilha", "2026-10-01", 1);
    await criarFixo("Fixo de outro dia", "2026-10-01", 2);
    await criarFixo("Fixo de outro mês", "2026-11-01", 1);

    await aplicarBackfill();

    const { rows } = await pool.query(
      "SELECT recorrencia_id FROM importacao_origem WHERE recorrencia_id IS NOT NULL",
    );
    expect(rows).toEqual([{ recorrencia_id: importado }]);
  });
});

describe("importacao_origem_um_so", () => {
  it("recusa a linha sem dono e a linha com dois", async () => {
    const compra = await criarCompra("Compra A", OUTRO_INSTANTE);
    const fixo = await criarFixo("Fixo A", "2026-10-01", 1);

    const recusada = { code: "23514", constraint: "importacao_origem_um_so" };
    await expect(pool.query("INSERT INTO importacao_origem DEFAULT VALUES")).rejects.toMatchObject(
      recusada,
    );
    await expect(
      pool.query("INSERT INTO importacao_origem (compra_id, recorrencia_id) VALUES ($1, $2)", [
        compra,
        fixo,
      ]),
    ).rejects.toMatchObject(recusada);
  });
});
