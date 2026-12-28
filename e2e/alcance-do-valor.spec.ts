import { expect, type Locator, type Page, test } from "@playwright/test";
import type { Pool } from "pg";
import {
  criarPoolDeTeste,
  limparDados,
  recriarBancoDeTeste,
  semearCadastroBase,
} from "@/infrastructure/db/testing/banco-de-teste";

/**
 * **Só neste mês ou daqui em diante** (AVF-01 e AVF-02), de ponta a ponta.
 *
 * Os meses são abertos antes da mudança, para que as ocorrências já existam. A
 * prova é a linha do fixo em "Todo mês" de cada mês.
 *
 * Nenhum valor ou descrição vem de dado real da família (AD-009).
 */

const EMAIL_PERMITIDO = "pessoa-a@example.com";

let pool: Pool;

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  pool = criarPoolDeTeste();
  await recriarBancoDeTeste(pool);
});

test.afterAll(async () => {
  await pool.end();
});

test.beforeEach(async ({ page }) => {
  await limparDados(pool);
  await semearCadastroBase(pool);
  await entrar(page, EMAIL_PERMITIDO);
});

async function entrar(page: Page, email: string): Promise<void> {
  const csrf = await page.request.get("/api/auth/csrf");
  const { csrfToken } = (await csrf.json()) as { csrfToken: string };
  await page.request.post("/api/auth/callback/provedor-de-teste", {
    form: { csrfToken, email, callbackUrl: "/" },
  });
}

/** Cadastra um gasto fixo pela interface, a partir de "Todo mês" do mês de início. */
async function cadastrarFixo(
  page: Page,
  dados: { descricao: string; valor: string; inicio: string },
): Promise<void> {
  await page.goto(`/${dados.inicio}/fixos`);
  await page.getByRole("button", { name: "+ Novo fixo" }).click();
  const form = painel(page).getByRole("form", { name: "Gasto fixo ou entrada" });
  await form.getByLabel("Descrição").fill(dados.descricao);
  await form.getByLabel(/De quanto costuma ser/).fill(dados.valor);
  await form.getByLabel("Categoria").selectOption({ label: "Categoria Um" });
  await form.getByRole("button", { name: "Cadastrar gasto fixo" }).click();
  await expect(form.getByRole("status")).toContainText(dados.descricao);
  await page.keyboard.press("Escape");
}

/** Abre os meses, para que as ocorrências existam antes da edição. */
async function abrirMeses(page: Page, competencias: ReadonlyArray<string>): Promise<void> {
  for (const competencia of competencias) {
    await page.goto(`/${competencia}/fixos`);
    await expect(page.getByRole("region", { name: "Saídas fixas" })).toBeVisible();
  }
}

/** O painel de "Todo mês", onde o cadastro e a edição abrem, sem diálogo (FIXCOL-05 e 06). */
function painel(page: Page): Locator {
  return page.getByRole("complementary", { name: "Painel do fixo" });
}

/**
 * Abre a edição de um fixo no "Todo mês" do mês dado e devolve o formulário:
 * a linha abre o fixo no painel, e "Editar" mostra a região da edição
 * (FIXCOL-05, AC 4).
 */
async function abrirEdicao(page: Page, competencia: string, descricao: string): Promise<Locator> {
  await page.goto(`/${competencia}/fixos`);
  await page.getByRole("button", { name: new RegExp(`^${descricao}( |$)`) }).click();
  await painel(page).getByRole("button", { name: "Editar", exact: true }).click();
  return painel(page)
    .getByRole("region", { name: "Editar gasto fixo" })
    .getByRole("form", { name: "Gasto fixo ou entrada" });
}

/**
 * A linha de um gasto fixo em "Todo mês" de um mês, com o valor e o selo da
 * ocorrência daquele mês. Desde FTM-01 o fixo não tem linha em Lançamentos.
 */
async function linhaNaLista(page: Page, competencia: string, descricao: string): Promise<Locator> {
  await page.goto(`/${competencia}/fixos`);
  await expect(page.getByRole("heading", { level: 1, name: "Todo mês" })).toBeVisible();
  return page
    .getByRole("region", { name: "Saídas fixas" })
    .getByRole("row")
    .filter({ has: page.getByRole("button", { name: new RegExp(`^${descricao}( |$)`) }) });
}

const soEm = (dentro: Locator, mes: string) =>
  dentro.getByRole("radio", { name: `Só em ${mes} de 2026` });
const emDiante = (dentro: Locator) => dentro.getByRole("radio", { name: "Daqui em diante" });

/** Abre "Mudar o valor" do fixo no mês dado e digita o valor novo. */
async function mudarValor(page: Page, competencia: string, valor: string): Promise<Locator> {
  await page.goto(`/${competencia}/fixos`);
  await page.getByRole("button", { name: /^Conta de luz( |$)/ }).click();
  await painel(page).getByRole("button", { name: "Mudar valor" }).click();
  await painel(page).getByLabel("Novo valor (R$)").fill(valor);
  return painel(page);
}

async function registrar(controle: Locator): Promise<void> {
  await controle.getByRole("button", { name: "Registrar" }).click();
  await expect(controle.getByLabel("Novo valor (R$)")).toHaveCount(0);
}

async function conferirMeses(
  page: Page,
  esperado: ReadonlyArray<readonly [competencia: string, valor: string]>,
): Promise<void> {
  for (const [competencia, valor] of esperado) {
    const linha = await linhaNaLista(page, competencia, "Conta de luz");
    await expect(linha.getByRole("cell").nth(4)).toContainText(valor);
  }
}

const MESES = ["2026-10", "2026-11", "2026-12"] as const;

test.describe("com a conta de R$ 100,00 já aberta em três meses", () => {
  test.beforeEach(async ({ page }) => {
    await cadastrarFixo(page, { descricao: "Conta de luz", valor: "100,00", inicio: "2026-10" });
    await abrirMeses(page, MESES);
  });

  test('"Registrar" sem responder não grava nada, e o alerta pede a escolha (AVF-01, ACs 1 e 2)', async ({
    page,
  }) => {
    const controle = await mudarValor(page, "2026-11", "130,00");
    await expect(soEm(controle, "Novembro")).not.toBeChecked();
    await expect(emDiante(controle)).not.toBeChecked();
    await expect(controle.getByLabel("Vale a partir de")).toHaveCount(0);

    await controle.getByRole("button", { name: "Registrar" }).click();

    await expect(controle.getByRole("alert")).toHaveText(
      "Escolha se o valor vale só em Novembro de 2026 ou daqui em diante.",
    );
    await conferirMeses(page, [
      ["2026-10", "R$ 100,00"],
      ["2026-11", "R$ 100,00"],
      ["2026-12", "R$ 100,00"],
    ]);
  });

  test("só em novembro muda novembro, e os outros meses seguem como estavam (AVF-01, AC 3)", async ({
    page,
  }) => {
    const controle = await mudarValor(page, "2026-11", "130,00");
    await soEm(controle, "Novembro").check();
    await registrar(controle);

    await conferirMeses(page, [
      ["2026-10", "R$ 100,00"],
      ["2026-11", "R$ 130,00"],
      ["2026-12", "R$ 100,00"],
      ["2027-01", "R$ 100,00"],
    ]);
  });

  test("daqui em diante, num mês já acertado, muda o mês e os seguintes (AVF-01, ACs 4 e 5)", async ({
    page,
  }) => {
    const acerto = await mudarValor(page, "2026-11", "130,00");
    await soEm(acerto, "Novembro").check();
    await registrar(acerto);

    const controle = await mudarValor(page, "2026-11", "150,00");
    await emDiante(controle).check();
    await expect(controle.getByLabel("Vale a partir de")).toHaveValue("2026-11");
    await registrar(controle);

    await conferirMeses(page, [
      ["2026-10", "R$ 100,00"],
      ["2026-11", "R$ 150,00"],
      ["2026-12", "R$ 150,00"],
      ["2027-01", "R$ 150,00"],
    ]);
  });

  test("daqui em diante, num mês pago, muda o valor e o mês continua pago (AVF-01, AC 5)", async ({
    page,
  }) => {
    const paga = (await linhaNaLista(page, "2026-11", "Conta de luz")).locator(
      "button[aria-pressed]",
    );
    await paga.click();
    await expect(paga).toHaveAttribute("aria-pressed", "true");
    /* O selo muda na hora; a gravação se confirma recarregando. */
    await expect(async () => {
      await page.reload();
      await expect(paga).toHaveAttribute("aria-pressed", "true", { timeout: 1_000 });
    }).toPass();

    const controle = await mudarValor(page, "2026-11", "150,00");
    await emDiante(controle).check();
    await registrar(controle);

    await conferirMeses(page, [
      ["2026-10", "R$ 100,00"],
      ["2026-12", "R$ 150,00"],
      ["2026-11", "R$ 150,00"],
    ]);
    await expect(paga).toHaveAttribute("aria-pressed", "true");
  });

  test('"Editar" pergunta o mesmo: só em novembro salva o resto no fixo e o valor no mês (AVF-02, ACs 1 a 3)', async ({
    page,
  }) => {
    const form = await abrirEdicao(page, "2026-11", "Conta de luz");
    await expect(form.getByRole("radio", { name: "Daqui em diante" })).toHaveCount(0);
    await form.getByLabel(/De quanto costuma ser/).fill("130,00");
    await form.getByRole("button", { name: "Salvar alterações" }).click();
    await expect(form.getByRole("alert")).toHaveText(
      "Escolha se o valor vale só em Novembro de 2026 ou daqui em diante.",
    );

    await soEm(form, "Novembro").check();
    await form.getByRole("button", { name: "Salvar alterações" }).click();

    await expect(form.getByRole("status")).toHaveText(
      "Alterações salvas. Só Novembro de 2026 ficou com R$ 130,00.",
    );
    await expect(form.getByLabel(/De quanto costuma ser/)).toHaveValue("100,00");
    await conferirMeses(page, [
      ["2026-10", "R$ 100,00"],
      ["2026-11", "R$ 130,00"],
      ["2026-12", "R$ 100,00"],
    ]);
  });

  test("em Editar, a segunda mudança pergunta de novo, sem opção marcada (AVF-02, ACs 1, 2 e 4)", async ({
    page,
  }) => {
    const form = await abrirEdicao(page, "2026-11", "Conta de luz");
    await form.getByLabel(/De quanto costuma ser/).fill("150,00");
    await emDiante(form).check();
    await form.getByRole("button", { name: "Salvar alterações" }).click();
    await expect(form.getByRole("status")).toHaveText("Alterações salvas.");
    await expect(emDiante(form)).toHaveCount(0);

    await form.getByLabel(/De quanto costuma ser/).fill("170,00");
    await expect(emDiante(form)).not.toBeChecked();
    await form.getByRole("button", { name: "Salvar alterações" }).click();
    await expect(form.getByRole("alert")).toContainText("Escolha se o valor vale");

    await conferirMeses(page, [
      ["2026-10", "R$ 100,00"],
      ["2026-11", "R$ 150,00"],
      ["2026-12", "R$ 150,00"],
    ]);
  });

  test.describe("no celular, em 360 × 640", () => {
    test.use({ viewport: { width: 360, height: 640 } });

    test("em Editar, salvar sem responder traz a pergunta e o alerta para a janela (AVF-02, AC 2)", async ({
      page,
    }) => {
      const form = await abrirEdicao(page, "2026-11", "Conta de luz");
      await form.getByLabel(/De quanto costuma ser/).fill("130,00");

      await form.getByRole("button", { name: "Salvar alterações" }).click();

      await expect(form.getByRole("alert")).toBeInViewport({ ratio: 1 });
      await expect(soEm(form, "Novembro")).toBeInViewport({ ratio: 1 });
      await expect(soEm(form, "Novembro")).toBeFocused();
    });

    test("a pergunta cabe na largura, com alvos de 44 px (AVF-01, AC 7)", async ({ page }) => {
      const controle = await mudarValor(page, "2026-11", "130,00");

      for (const opcao of [soEm(controle, "Novembro"), emDiante(controle)]) {
        const caixa = await opcao.locator("xpath=ancestor::label").boundingBox();
        expect(caixa?.height ?? 0).toBeGreaterThanOrEqual(44);
        expect((caixa?.x ?? 0) + (caixa?.width ?? 999)).toBeLessThanOrEqual(360);
      }
      await emDiante(controle).check();
      await expect(controle.getByLabel("Vale a partir de")).toBeVisible();
      const sobra = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(sobra).toBe(0);
    });
  });
});
