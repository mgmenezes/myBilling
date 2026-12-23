import type { Pool } from "pg";
import { afterAll, beforeAll, describe } from "vitest";
import { contratoDoReenvio } from "@/application/ports/reenvio.contrato";
import { criarRepositorios } from "@/infrastructure/container";
import { type BancoDeDados, criarCliente, criarPool } from "../client";
import {
  limparDados,
  recriarBancoDeTeste,
  semearCadastroBase,
  URL_BANCO_DE_TESTE,
} from "../testing/banco-de-teste";
import { ImportacaoRepositoryDrizzle } from "./importacao.repository";
import { RecorrenciaRepositoryDrizzle } from "./recorrencia.repository";

let pool: Pool;
let db: BancoDeDados;

beforeAll(async () => {
  pool = criarPool(URL_BANCO_DE_TESTE);
  db = criarCliente(pool);
  await recriarBancoDeTeste(pool);
}, 60_000);

afterAll(async () => {
  await pool.end();
});

describe("contrato do reenvio em Postgres real", () => {
  contratoDoReenvio(async () => {
    await limparDados(pool);
    const base = await semearCadastroBase(pool);
    return {
      repos: {
        ...criarRepositorios(db),
        recorrencias: new RecorrenciaRepositoryDrizzle(db),
        importacoes: new ImportacaoRepositoryDrizzle(db),
      },
      usuarioId: base.usuarioId,
      contaId: base.contaId,
      cartaoId: base.cartaoId,
    };
  });
});
