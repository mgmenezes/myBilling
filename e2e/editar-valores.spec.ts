import { expect, type Locator, type Page, test } from "@playwright/test";
import type { Pool } from "pg";
import {
  type CadastroBase,
  criarPoolDeTeste,
  limparDados,
  recriarBancoDeTeste,
  semearCadastroBase,
} from "@/infrastructure/db/testing/banco-de-teste";

/**
 * **Corrigir um valor na linha, de ponta a ponta** (EDV-01, EDV-02).
 *
 * "Compra A": 4x de R$ 10,00 no cartão, de dezembro de 2026 a março de 2027, e
 * dois avulsos em janeiro, um deles já pago. Só a tela prova que o valor
 * gravado aparece na linha, no total do bloco e na Visão geral, e que fevereiro
 * não muda. Nomes genéricos e valores escolhidos pela conta (AD-009).
 */

const MESES = ["2026-12", "2027-01", "2027-02", "2027-03"];
const JANEIRO = "2027-01";
const FEVEREIRO = "2027-02";

let pool: Pool;
let base: CadastroBase;

test.beforeAll(async () => {
  pool = criarPoolDeTeste();
  await recriarBancoDeTeste(pool);
});

test.afterAll(async () => {
  await pool.end();
});

test.beforeEach(async ({ page }) => {
  await limparDados(pool);
  base = await semearCadastroBase(pool);
  await semearCompra();
  await semearAvulso("Item A", "DESPESA", null);
  await semearAvulso("Entrada A", "RECEITA", `${JANEIRO}-05`);
  const csrf = await page.request.get("/api/auth/csrf");
  const { csrfToken } = (await csrf.json()) as { csrfToken: string };
  await page.request.post("/api/auth/callback/provedor-de-teste", {
    form: { csrfToken, email: "pessoa-a@example.com", callbackUrl: "/" },
  });
});

async function semearCompra(): Promise<void> {
  const { rows } = await pool.query<{ id: string }>(
    `INSERT INTO compra_parcelada
       (descricao, modo_entrada, valor_total_centavos, qtd_parcelas, parcela_inicial,
        competencia_compra, politica_residuo, valor_amortizado_anterior_centavos,
        categoria_id, usuario_id, meio_pagamento_id, idempotency_key)
     VALUES ('Compra A', 'VALOR_PARCELA', 4000, 4, 1, '2026-12-01', 'PRIMEIRAS', 0, $1, $2, $3, 'chave-a')
     RETURNING id`,
    [base.categoriaId, base.usuarioId, base.cartaoId],
  );
  for (const [indice, mes] of MESES.entries()) {
    await pool.query(
      `INSERT INTO movimento (natureza, origem, descricao, competencia, data_evento, valor_centavos,
         categoria_id, usuario_id, meio_pagamento_id, compra_id, numero_parcela)
       VALUES ('DESPESA', 'PARCELA', 'Compra A', $1, $1, 1000, $2, $3, $4, $5, $6)`,
      [`${mes}-01`, base.categoriaId, base.usuarioId, base.cartaoId, rows[0]?.id, indice + 1],
    );
  }
}

async function semearAvulso(
  descricao: string,
  natureza: "DESPESA" | "RECEITA",
  pagoEm: string | null,
): Promise<void> {
  await pool.query(
    `INSERT INTO movimento (natureza, origem, descricao, competencia, data_evento, valor_centavos,
       pago_em, usuario_id, meio_pagamento_id)
     VALUES ($1, 'AVULSO', $2, $3, $3, 2000, $4, $5, $6)`,
    [natureza, descricao, `${JANEIRO}-01`, pagoEm, base.usuarioId, base.contaId],
  );
}

async function abrir(page: Page, caminho: string): Promise<void> {
  await page.goto(caminho);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
}

function linha(page: Page, descricao: string): Locator {
  return page
    .locator("table tbody tr")
    .filter({ has: page.locator("td:first-child", { hasText: new RegExp(`^${descricao}( |$)`) }) });
}

function valor(item: Locator): Locator {
  return item.getByRole("button", { name: /editar o valor de/ });
}

async function semRolagemHorizontal(page: Page): Promise<void> {
  const sobra = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(sobra).toBeLessThanOrEqual(0);
}

test('pelo "⋯", a parcela de janeiro muda sozinha, e o total do bloco acompanha (EDV-01, ACs 2 e 9; EDV-02, AC 11)', async ({
  page,
}) => {
  await abrir(page, `/${JANEIRO}/lancamentos`);
  const parcela = linha(page, "Compra A");
  await expect(page.getByText("1 · R$ 10,00 · 1 a pagar")).toBeVisible();

  await parcela.getByRole("button", { name: "Mais ações para Compra A" }).click();
  await parcela.getByRole("button", { name: /^Editar valor/ }).click();
  const campo = parcela.getByLabel("Valor de Compra A");
  await expect(campo).toBeFocused();
  await expect(campo).toHaveValue("10,00");
  await expect(parcela.getByText("Muda só a parcela 2/4")).toBeVisible();
  await page.keyboard.type("12,34");
  await page.keyboard.press("Enter");

  await expect(valor(parcela)).toContainText("R$ 12,34");
  await expect(valor(parcela)).toBeFocused();
  await expect(page.getByText("1 · R$ 12,34 · 1 a pagar")).toBeVisible();

  await abrir(page, `/${FEVEREIRO}/lancamentos`);
  await expect(valor(linha(page, "Compra A"))).toContainText("R$ 10,00");
  /* Janeiro: 12,34 da parcela e 20,00 do avulso. */
  await abrir(page, `/${JANEIRO}`);
  await expect(page.getByText("R$ 32,34").first()).toBeVisible();
});

test("tocando no valor, a entrada paga muda e continua paga; recarregar mostra o mesmo (EDV-01, ACs 1 e 4)", async ({
  page,
}) => {
  await abrir(page, `/${JANEIRO}/lancamentos`);
  const entrada = linha(page, "Entrada A");

  await valor(entrada).click();
  await entrada.getByLabel("Valor de Entrada A").fill("25,00");
  await entrada.getByRole("button", { name: "Salvar" }).click();
  await expect(valor(entrada)).toContainText("+R$ 25,00");

  await page.reload();
  await expect(valor(entrada)).toContainText("+R$ 25,00");
  await expect(entrada.getByRole("button", { name: /^Pago/ })).toBeVisible();
  await expect(valor(linha(page, "Item A"))).toContainText("R$ 20,00");
});

for (const largura of [360, 1024, 1280]) {
  test(`em ${largura} px, com o campo e com o menu abertos, a página não rola na horizontal (EDV-02, AC 13)`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: largura, height: 850 });
    await abrir(page, `/${JANEIRO}/lancamentos`);
    const parcela = linha(page, "Compra A");

    await valor(parcela).click();
    await expect(parcela.getByLabel("Valor de Compra A")).toBeVisible();
    await semRolagemHorizontal(page);
    await page.keyboard.press("Escape");

    await parcela.getByRole("button", { name: "Mais ações para Compra A" }).click();
    await expect(parcela.getByRole("button", { name: /^Editar valor/ })).toBeVisible();
    await semRolagemHorizontal(page);
    await parcela.getByRole("button", { name: /^Excluir/ }).click();
    await expect(parcela.getByRole("button", { name: "Cancelar" })).toBeVisible();
    await semRolagemHorizontal(page);
  });
}
