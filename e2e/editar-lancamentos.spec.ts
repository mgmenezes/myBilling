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
 * **Editar um lançamento na janela, de ponta a ponta** (EDL-01 a EDL-03).
 *
 * "Compra A": 4x de R$ 10,00 no Cartão Roxo, de dezembro de 2026 a março de
 * 2027, com a primeira paga. "Item A" é um avulso na conta, em janeiro. "Fixo A"
 * é um fixo sem fim. Só a tela prova que a linha muda de bloco, que o mês
 * seguinte acompanha e que o foco volta ao "⋯". Nomes genéricos e valores
 * escolhidos pela conta (AD-009).
 */

const MESES = ["2026-12", "2027-01", "2027-02", "2027-03"];
const DEZEMBRO = "2026-12";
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
  await pool.query(
    `INSERT INTO meio_pagamento (nome, tipo, gera_fatura, dia_fechamento, dia_vencimento)
     VALUES ('Cartão Preto', 'CARTAO_CREDITO', true, 25, 5)`,
  );
  await semearCompra();
  await pool.query(
    `INSERT INTO movimento (natureza, origem, descricao, competencia, data_evento, valor_centavos,
       usuario_id, meio_pagamento_id)
     VALUES ('DESPESA', 'AVULSO', 'Item A', $1, $1, 2000, $2, $3)`,
    [`${JANEIRO}-01`, base.usuarioId, base.contaId],
  );
  await semearFixo();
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
         pago_em, categoria_id, usuario_id, meio_pagamento_id, compra_id, numero_parcela)
       VALUES ('DESPESA', 'PARCELA', 'Compra A', $1, '2026-12-01', 1000, $2, $3, $4, $5, $6, $7)`,
      [
        `${mes}-01`,
        mes === DEZEMBRO ? "2026-12-05" : null,
        base.categoriaId,
        base.usuarioId,
        base.cartaoId,
        rows[0]?.id,
        indice + 1,
      ],
    );
  }
}

async function semearFixo(): Promise<void> {
  const { rows } = await pool.query<{ id: string }>(
    `INSERT INTO recorrencia (descricao, natureza, categoria_id, usuario_id, meio_pagamento_id,
       competencia_inicio, dia_vencimento)
     VALUES ('Fixo A', 'DESPESA', $1, $2, $3, '2026-12-01', 10) RETURNING id`,
    [base.categoriaId, base.usuarioId, base.contaId],
  );
  await pool.query(
    `INSERT INTO recorrencia_versao (recorrencia_id, vigente_desde, valor_previsto_centavos)
     VALUES ($1, '2026-12-01', 5000)`,
    [rows[0]?.id],
  );
}

async function abrirMes(page: Page, mes: string): Promise<void> {
  await page.goto(`/${mes}/lancamentos`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
}

function linha(page: Page, descricao: string): Locator {
  return page
    .locator("table tbody tr")
    .filter({ has: page.locator("td:first-child", { hasText: new RegExp(`^${descricao}( |$)`) }) });
}

const menuDe = (page: Page, descricao: string): Locator =>
  linha(page, descricao).getByRole("button", { name: `Mais ações para ${descricao}` });

const bloco = (page: Page, nome: string): Locator => page.getByRole("region", { name: nome });

/** "⋯", "Editar", e a janela com o título dado. */
async function editar(page: Page, descricao: string, titulo: string): Promise<Locator> {
  /* O clique logo depois de abrir a página pode chegar antes de ela responder a
     cliques: repete até o menu abrir. */
  const menu = menuDe(page, descricao);
  await expect(async () => {
    if ((await menu.getAttribute("aria-expanded")) !== "true") {
      await menu.click();
    }
    await expect(menu).toHaveAttribute("aria-expanded", "true", { timeout: 1_000 });
  }).toPass();
  await linha(page, descricao)
    .getByRole("button", { name: /^Editar\s*, / })
    .click();
  const janela = page.getByRole("dialog", { name: titulo });
  await expect(janela).toBeVisible();
  return janela;
}

/** Pela janela aberta, e não pelo título: depois de renomear, ele diz o nome novo. */
async function salvar(page: Page, resposta = "Alterações salvas."): Promise<void> {
  const janela = page.getByRole("dialog");
  await janela.getByRole("button", { name: "Salvar alterações" }).click();
  await expect(janela.getByRole("status")).toHaveText(resposta);
}

test("a parcela muda nome, data e cartão na compra inteira, e o valor só nela (EDL-01, ACs 3 a 5; EDL-02, ACs 2 a 5 e 7)", async ({
  page,
}) => {
  await abrirMes(page, JANEIRO);
  const janela = await editar(page, "Compra A", "Editar compra: Compra A, 4 parcelas");
  await expect(janela.getByText(/O valor muda só na parcela 2\/4\.$/)).toBeVisible();
  await expect(janela.getByText(/continua em Janeiro de 2027\.$/)).toBeVisible();
  await expect(janela.getByRole("radio")).toHaveCount(0);
  await expect(janela.getByRole("checkbox")).toHaveCount(0);
  await expect(janela.getByLabel("Data")).toHaveValue("2026-12-01");

  await janela.getByLabel("Descrição").fill("Compra B");
  await janela.getByLabel(/^Valor da parcela 2\/4/).fill("12,34");
  await janela.getByLabel("Data").fill("2026-11-20");
  await janela.getByLabel("Meio de pagamento", { exact: true }).selectOption("Cartão Preto");
  await salvar(page);

  const janeiro = linha(page, "Compra B");
  await expect(janeiro).toContainText("20/11/2026");
  await expect(janeiro).toContainText("Cartão Preto");
  await expect(janeiro).toContainText("R$ 12,34");

  await abrirMes(page, FEVEREIRO);
  const fevereiro = linha(page, "Compra B");
  await expect(fevereiro).toContainText("20/11/2026");
  await expect(fevereiro).toContainText("Cartão Preto");
  await expect(fevereiro).toContainText("R$ 10,00");

  await abrirMes(page, DEZEMBRO);
  await expect(linha(page, "Compra B")).toContainText("Cartão Preto");
  await expect(linha(page, "Compra B").getByRole("button", { name: /^Pago/ })).toBeVisible();
  const { rows } = await pool.query(
    "SELECT pago_em::text FROM movimento WHERE origem = 'PARCELA' AND pago_em IS NOT NULL",
  );
  expect(rows).toEqual([{ pago_em: "2026-12-05" }]);
});

test('o avulso que vai para o cartão muda de bloco, fica no mês, e o foco volta ao "⋯" novo (EDL-01, ACs 1 e 2; EDL-02, AC 9)', async ({
  page,
}) => {
  await abrirMes(page, JANEIRO);
  await expect(bloco(page, "Gastos do Mês").getByText("Item A", { exact: true })).toBeVisible();
  const janela = await editar(page, "Item A", "Editar gasto: Item A");

  await janela.getByLabel("Data").fill("2027-02-03");
  await janela.getByLabel("Meio de pagamento", { exact: true }).selectOption("Cartão Roxo");
  await salvar(page);
  await expect(
    bloco(page, "Cartão de Crédito").getByText("Item A", { exact: true }),
  ).toBeAttached();
  await page.keyboard.press("Escape");

  await expect(janela).toBeHidden();
  await expect(menuDe(page, "Item A")).toBeFocused();
  await expect(linha(page, "Item A")).toContainText("03/02/2027");
  await expect(bloco(page, "Gastos do Mês").getByText("Item A", { exact: true })).toHaveCount(0);

  await abrirMes(page, FEVEREIRO);
  await expect(linha(page, "Item A")).toHaveCount(0);
});

test("a compra que vai do cartão para a conta passa para Gastos do Mês, em todos os meses (Edge Case)", async ({
  page,
}) => {
  await abrirMes(page, JANEIRO);
  const janela = await editar(page, "Compra A", "Editar compra: Compra A, 4 parcelas");
  await janela
    .getByLabel("Meio de pagamento", { exact: true })
    .selectOption({ label: "Conta Corrente" });
  await salvar(page);
  await page.keyboard.press("Escape");

  await expect(menuDe(page, "Compra A")).toBeFocused();
  const naLinha = { name: /^Compra A 2\/4/ };
  await expect(bloco(page, "Gastos do Mês").getByRole("row", naLinha)).toBeVisible();
  await expect(bloco(page, "Cartão de Crédito").getByRole("row", naLinha)).toHaveCount(0);
  await abrirMes(page, FEVEREIRO);
  const seguinte = { name: /^Compra A 3\/4/ };
  await expect(bloco(page, "Gastos do Mês").getByRole("row", seguinte)).toBeVisible();
  await expect(bloco(page, "Cartão de Crédito").getByRole("row", seguinte)).toHaveCount(0);
});

test("a entrada que passa a gasto muda de bloco, e de volta (Edge Case)", async ({ page }) => {
  await pool.query("UPDATE movimento SET natureza = 'RECEITA' WHERE descricao = 'Item A'");
  await abrirMes(page, JANEIRO);
  await expect(bloco(page, "Entradas avulsas").getByText("Item A", { exact: true })).toBeVisible();

  const janela = await editar(page, "Item A", "Editar entrada: Item A");
  await janela.getByRole("radio", { name: "Um dinheiro que sai" }).check();
  await salvar(page);
  await page.keyboard.press("Escape");
  await expect(bloco(page, "Gastos do Mês").getByText("Item A", { exact: true })).toBeVisible();
  await expect(bloco(page, "Entradas avulsas").getByText("Item A", { exact: true })).toHaveCount(0);

  const devolta = await editar(page, "Item A", "Editar gasto: Item A");
  await devolta.getByRole("radio", { name: "Um dinheiro que entra" }).check();
  await salvar(page);
  await page.keyboard.press("Escape");
  await expect(bloco(page, "Entradas avulsas").getByText("Item A", { exact: true })).toBeVisible();
});

test("salvar numa tela aberta há tempo não desfaz o que a outra pessoa mudou (EDL-01, AC 15)", async ({
  page,
}) => {
  await abrirMes(page, JANEIRO);
  /* A outra pessoa, em outra tela: renomeia e marca como pago. */
  await pool.query(
    "UPDATE movimento SET descricao = 'Item B', pago_em = '2027-01-05' WHERE descricao = 'Item A'",
  );
  const janela = await editar(page, "Item A", "Editar gasto: Item A");
  await janela.getByLabel(/^Valor/).fill("12,34");
  await salvar(page);
  await page.keyboard.press("Escape");

  const item = linha(page, "Item B");
  await expect(item).toContainText("R$ 12,34");
  await expect(item.getByRole("button", { name: /^Pago/ })).toBeVisible();
});

test('fechar sem salvar devolve o foco ao "⋯", e reabrir mostra o gravado (EDL-02, ACs 9 e 10)', async ({
  page,
}) => {
  await abrirMes(page, JANEIRO);
  const janela = await editar(page, "Item A", "Editar gasto: Item A");
  await janela.getByLabel("Descrição").fill("Rascunho");
  await page.keyboard.press("Escape");
  await expect(menuDe(page, "Item A")).toBeFocused();

  const reaberta = await editar(page, "Item A", "Editar gasto: Item A");
  await expect(reaberta.getByLabel("Descrição")).toHaveValue("Item A");
  await salvar(page, "Nada mudou: já estava tudo assim.");
});

test("renomear durante uma busca tira a linha da lista e mantém a confirmação à vista (EDL-02, AC 7)", async ({
  page,
}) => {
  await page.goto(`/${JANEIRO}/lancamentos?busca=Item`);
  const janela = await editar(page, "Item A", "Editar gasto: Item A");
  await janela.getByLabel("Descrição").fill("Outro A");
  await salvar(page);

  await expect(page.getByRole("dialog", { name: "Editar gasto: Outro A" })).toBeVisible();
  await expect(linha(page, "Item A")).toHaveCount(0);
});

test("cartão arquivado aparece escolhido e não impede corrigir o nome (EDL-02, AC 6)", async ({
  page,
}) => {
  await pool.query("UPDATE meio_pagamento SET arquivado_em = now() WHERE id = $1", [base.cartaoId]);
  await abrirMes(page, JANEIRO);
  const janela = await editar(page, "Compra A", "Editar compra: Compra A, 4 parcelas");
  await expect(
    janela.getByLabel("Meio de pagamento", { exact: true }).locator("option:checked"),
  ).toHaveText("Cartão Roxo (arquivado)");

  await janela.getByLabel("Descrição").fill("Compra B");
  await salvar(page);
  await page.keyboard.press("Escape");
  await expect(linha(page, "Compra B")).toContainText("Cartão Roxo");
});

test('o fixo não tem linha nem "⋯" em Lançamentos: o resumo leva a Todo mês, onde "Editar" muda todos os meses (FTM-01, ACs 1 e 5; FTM-02, AC 9; substitui EDL-03)', async ({
  page,
}) => {
  /* Os meses são abertos antes, para as ocorrências já existirem. */
  await abrirMes(page, DEZEMBRO);
  await abrirMes(page, JANEIRO);
  await expect(linha(page, "Fixo A")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Mais ações para Fixo A" })).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Fixos" })).toHaveCount(0);

  const resumo = page
    .getByRole("list", { name: "Em Todo mês" })
    .getByRole("link", { name: /^Fixos / });
  await expect(resumo).toContainText("1 · R$ 50,00 · 1 a pagar");
  await resumo.click();
  await expect(page).toHaveURL(new RegExp(`/${JANEIRO}/fixos#secao-saidas$`));

  await page.getByRole("button", { name: /^Fixo A( |$)/ }).click();
  const painel = page.getByRole("complementary", { name: "Painel do fixo" });
  await painel.getByRole("button", { name: "Editar", exact: true }).click();
  const form = painel.getByRole("form", { name: "Gasto fixo ou entrada" });
  await form.getByLabel("Descrição").fill("Fixo B");
  await form.getByLabel(/De quanto costuma ser/).fill("60,00");
  await form.getByRole("radio", { name: "Daqui em diante" }).check();
  await form.getByRole("button", { name: "Salvar alterações" }).click();
  await expect(form.getByRole("status")).toHaveText("Alterações salvas.");

  /* O resumo de cada mês soma a ocorrência dele: o valor novo vale do mês
     aberto em diante. */
  await abrirMes(page, JANEIRO);
  await expect(resumo).toContainText("1 · R$ 60,00 · 1 a pagar");
  await abrirMes(page, DEZEMBRO);
  await expect(resumo).toContainText("1 · R$ 50,00 · 1 a pagar");
  await abrirMes(page, FEVEREIRO);
  await expect(resumo).toContainText("1 · R$ 60,00 · 1 a pagar");
});

for (const largura of [360, 1024, 1280]) {
  test(`em ${largura} px, com a janela aberta, a página não rola na horizontal (EDL-02, AC 11)`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: largura, height: 850 });
    await abrirMes(page, JANEIRO);
    for (const [descricao, titulo] of [
      ["Compra A", "Editar compra: Compra A, 4 parcelas"],
      ["Item A", "Editar gasto: Item A"],
    ] as const) {
      const janela = await editar(page, descricao, titulo);
      const sobras = await janela.evaluate((dialogo) => [
        document.documentElement.scrollWidth - document.documentElement.clientWidth,
        ...[...dialogo.querySelectorAll("div")].map((div) => div.scrollWidth - div.clientWidth),
      ]);
      expect(Math.max(...sobras), descricao).toBeLessThanOrEqual(0);
      await page.keyboard.press("Escape");
    }
  });
}
