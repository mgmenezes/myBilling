import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, type Locator, type Page, test } from "@playwright/test";
import type { Pool } from "pg";
import {
  criarPoolDeTeste,
  limparDados,
  recriarBancoDeTeste,
  semearCadastroBase,
} from "@/infrastructure/db/testing/banco-de-teste";

/**
 * **Um mês já importado recebe a planilha corrigida** (REEN-07, Independent
 * Test): outubro e novembro importados, outubro reenviado com mudanças, as
 * quatro situações na conferência, e no fim outubro atualizado com os fixos e
 * gastos de novembro como estavam.
 *
 * As decisões do passo 2 entram por SQL: `importacao.spec.ts` já percorre
 * aquele passo pela tela, e aqui elas só atrasariam o que está sob teste. As
 * fixtures são as sintéticas do domínio (AD-009).
 */

const FIXTURES = join(__dirname, "../src/domain/importacao/__fixtures__");

let pool: Pool;

test.beforeAll(async () => {
  pool = criarPoolDeTeste();
  await recriarBancoDeTeste(pool);
});

test.afterAll(async () => {
  await pool.end();
});

test.beforeEach(async ({ page }) => {
  await limparDados(pool);
  const base = await semearCadastroBase(pool);
  const cartao = async (nome: string) => {
    const { rows } = await pool.query<{ id: string }>(
      `INSERT INTO meio_pagamento (nome, tipo, gera_fatura, dia_fechamento, dia_vencimento)
       VALUES ($1, 'CARTAO_CREDITO', true, 25, 5) RETURNING id`,
      [nome],
    );
    return rows[0]?.id ?? "";
  };
  const decisoes: ReadonlyArray<[string, string, string, string | null]> = [
    ["MEIO", "débito", base.contaId, null],
    ["MEIO", "cartão roxo", base.cartaoId, null],
    ["MEIO", "cartão verde", await cartao("Cartão Verde"), null],
    ["MEIO", "cartão azul", await cartao("Cartão Azul"), null],
    ["ENTRADA", "salário a", base.contaId, "FIXA"],
    ["ENTRADA", "salário b", base.contaId, "FIXA"],
    ["ENTRADA", "reembolso", base.contaId, "AVULSA"],
    ["ENTRADA", "presente", base.contaId, "AVULSA"],
  ];
  for (const decisao of decisoes) {
    await pool.query(
      `INSERT INTO importacao_decisao (tipo, nome_normalizado, meio_pagamento_id, classe)
       VALUES ($1, $2, $3, $4)`,
      decisao,
    );
  }

  const csrf = await page.request.get("/api/auth/csrf");
  const { csrfToken } = (await csrf.json()) as { csrfToken: string };
  await page.request.post("/api/auth/callback/provedor-de-teste", {
    form: { csrfToken, email: "pessoa-a@example.com", callbackUrl: "/" },
  });
});

type Mes = "Outubro" | "Novembro";

/** Do passo 1 à conferência, com o conteúdo dado no lugar do da fixture. */
async function enviar(aberto: Locator, mes: Mes, conteudo: string): Promise<void> {
  await aberto.getByLabel("Arquivo .csv da aba").setInputFiles({
    name: `Planilha 2026 - ${mes}.csv`,
    mimeType: "text/csv",
    buffer: Buffer.from(conteudo, "utf-8"),
  });
  await expect(aberto.getByText("4 blocos encontrados")).toBeVisible();
  await aberto.getByRole("button", { name: "Continuar" }).click();
}

const fixture = (mes: Mes) => readFileSync(join(FIXTURES, `Planilha 2026 - ${mes}.csv`), "utf-8");

async function abrirImportacao(page: Page): Promise<Locator> {
  await page.getByRole("button", { name: "Importar planilha" }).click();
  const dialogo = page.getByRole("dialog", { name: "Importar planilha" });
  await expect(dialogo).toBeVisible();
  return dialogo;
}

const CONFIRMAR = "Entendi a diferença, importar mesmo assim";

/** Outubro corrigido: Internet mais cara, Teatro no lugar da Farmácia. */
function outubroCorrigido(): string {
  const trocas: ReadonlyArray<readonly [string, string]> = [
    [
      '10/10/2026,Cartão Roxo,Assinaturas,"R$ 100,00"',
      '10/10/2026,Cartão Roxo,Assinaturas,"R$ 130,00"',
    ],
    ["Farmácia,02/10/2026", "Teatro,02/10/2026"],
    ["Padaria,10/10/2026", "Livraria,10/10/2026"],
  ];
  return trocas.reduce((texto, [de, para]) => {
    expect(texto).toContain(de);
    return texto.replace(de, para);
  }, fixture("Outubro"));
}

/** O texto de cada linha da tabela da página, sem depender de coluna. */
async function linhasDaTabela(page: Page): Promise<string[]> {
  await expect(page.getByRole("row").nth(1)).toBeVisible();
  return page.getByRole("row").allInnerTexts();
}

test("outubro reenviado com mudanças fica como a planilha nova, e os fixos de novembro não mudam", async ({
  page,
}) => {
  test.setTimeout(180_000);

  await page.goto("/2026-10");
  let aberto = await abrirImportacao(page);
  await enviar(aberto, "Outubro", fixture("Outubro"));
  await aberto.getByRole("checkbox", { name: CONFIRMAR }).check();
  await aberto.getByRole("button", { name: "Importar 16 lançamentos" }).click();
  await aberto.getByRole("button", { name: "Importar a próxima aba" }).click();
  await enviar(aberto, "Novembro", fixture("Novembro"));
  await aberto.getByRole("button", { name: "Importar 9 lançamentos" }).click();
  await expect(aberto.getByText("Novembro de 2026 importado")).toBeVisible();

  await page.goto("/2026-11/fixos");
  const fixosDeNovembro = await linhasDaTabela(page);
  /* A Padaria está paga: sai da planilha, mas fica no mês. */
  await pool.query("UPDATE movimento SET pago_em = '2026-10-10' WHERE descricao = 'Padaria'");

  await page.goto("/2026-10");
  aberto = await abrirImportacao(page);
  await expect(aberto.getByText("Próximo mês esperado: Dezembro de 2026")).toBeVisible();
  await expect(aberto.getByText("Você também pode reenviar um mês já importado.")).toBeVisible();
  await aberto.getByLabel("Arquivo .csv da aba").setInputFiles({
    name: "Planilha 2026 - Outubro.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(outubroCorrigido(), "utf-8"),
  });
  await expect(
    aberto.getByText(
      "Outubro de 2026 já foi importado. O reenvio atualiza o mês com esta planilha.",
    ),
  ).toBeVisible();
  await aberto.getByRole("button", { name: "Continuar" }).click();

  /* Entra, muda, sai e fica. */
  await expect(aberto.getByText("Atualização de Outubro de 2026")).toBeVisible();
  await aberto.locator("summary").filter({ hasText: "Fixos" }).click();
  await expect(aberto.getByText(/valor novo: R\$\s100,00 → R\$\s130,00/)).toBeVisible();
  await aberto.locator("summary").filter({ hasText: "Gastos do Mês" }).click();
  await expect(aberto.getByRole("listitem").filter({ hasText: /^Teatro/ })).toContainText("novo");
  await expect(aberto.getByRole("list", { name: "Sai de Outubro de 2026" })).toContainText(
    "Farmácia",
  );
  const ficam = aberto.getByRole("list", { name: "Fica, mesmo fora da planilha" });
  await expect(ficam).toContainText("Padaria");
  await expect(ficam).toContainText("já pago");

  await aberto.getByRole("checkbox", { name: CONFIRMAR }).check();
  await aberto.getByRole("button", { name: "Atualizar Outubro de 2026" }).click();
  await expect(aberto.getByText("Outubro de 2026 atualizado")).toBeVisible();
  await expect(aberto.getByText("2 criados")).toBeVisible();
  await expect(aberto.getByText("1 alterado")).toBeVisible();
  await expect(aberto.getByText("1 retirado")).toBeVisible();
  await expect(aberto.getByText("Próximo: Dezembro de 2026")).toBeVisible();

  await page.goto("/2026-10/lancamentos");
  const lancamentos = (await linhasDaTabela(page)).join("\n");
  expect(lancamentos).toContain("Teatro");
  expect(lancamentos).toContain("Livraria");
  expect(lancamentos).toContain("Padaria");
  expect(lancamentos).not.toContain("Farmácia");
  await page.goto("/2026-10/fixos");
  await expect(page.getByRole("row").filter({ hasText: "Internet" })).toContainText("R$ 130,00");

  await page.goto("/2026-11/fixos");
  expect(await linhasDaTabela(page)).toEqual(fixosDeNovembro);

  /* A mesma planilha outra vez: nada a gravar (REEN-06 AC 2, REEN-07 AC 6). */
  aberto = await abrirImportacao(page);
  await enviar(aberto, "Outubro", outubroCorrigido());
  await expect(aberto.getByText("Nada mudou em Outubro de 2026.")).toBeVisible();
  await expect(aberto.getByRole("button", { name: "Atualizar Outubro de 2026" })).toBeDisabled();
});
