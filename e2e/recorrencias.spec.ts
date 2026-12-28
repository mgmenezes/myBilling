import { expect, type Locator, type Page, test } from "@playwright/test";
import type { Pool } from "pg";
import {
  criarPoolDeTeste,
  limparDados,
  recriarBancoDeTeste,
  semearCadastroBase,
} from "@/infrastructure/db/testing/banco-de-teste";

/**
 * **O ciclo completo do gasto fixo, de ponta a ponta.**
 *
 * É a segunda re-digitação que a planilha impunha: criar a conta de luz uma vez
 * e vê-la em todo mês. E é a pergunta que atrasou a fatia duas vezes — quando o
 * valor muda, o passado muda junto? Este arquivo responde com números, não com
 * presença de elemento: ele compara valores mês a mês antes e depois do
 * reajuste.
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
  const csrf = await page.request.get("/api/auth/csrf");
  const { csrfToken } = (await csrf.json()) as { csrfToken: string };
  await page.request.post("/api/auth/callback/provedor-de-teste", {
    form: { csrfToken, email: EMAIL_PERMITIDO, callbackUrl: "/" },
  });
});

/**
 * Abre o cadastro de "Todo mês", que vive no painel do fixo, e não mais num
 * `<dialog>` (FIXCOL-06): o "+ Novo fixo" do topo abre o formulário ao lado da
 * lista.
 */
async function abrirCadastroFixo(page: Page): Promise<Locator> {
  const form = painel(page).getByRole("form", { name: "Gasto fixo ou entrada" });
  if (!(await form.isVisible())) {
    await page.getByRole("button", { name: "+ Novo fixo" }).click();
  }
  return form;
}

function painel(page: Page): Locator {
  return page.getByRole("complementary", { name: "Painel do fixo" });
}

/** A linha do fixo em "Todo mês": o nome do botão dela leva também os selos. */
function linhaDoFixo(page: Page, descricao: string): Locator {
  return page
    .getByRole("row")
    .filter({ has: page.getByRole("button", { name: new RegExp(`^${descricao}( |$)`) }) });
}

/** Abre o fixo no painel, onde ficam "Mudar valor", "Editar" e "Encerrar" (FIXCOL-05). */
async function abrirFixo(page: Page, descricao: string): Promise<void> {
  await page.getByRole("button", { name: new RegExp(`^${descricao}( |$)`) }).click();
  await expect(painel(page).getByRole("heading", { level: 2 })).toHaveText(descricao);
}

/** Cadastra um gasto fixo pela interface, a partir da área "Todo mês". */
async function cadastrarFixo(
  page: Page,
  dados: { descricao: string; valor: string; dia: string; inicio: string },
): Promise<void> {
  await page.goto(`/${dados.inicio}/fixos`);
  const form = await abrirCadastroFixo(page);
  await form.getByLabel("Descrição").fill(dados.descricao);
  await form.getByLabel(/De quanto costuma ser/).fill(dados.valor);
  await form.getByLabel("Dia de vencimento").fill(dados.dia);
  await form.getByRole("button", { name: "Cadastrar gasto fixo" }).click();
  await expect(page.getByRole("status")).toContainText(dados.descricao);
  await page.keyboard.press("Escape");
}

/**
 * O que a linha do fixo mostra em "Todo mês" daquele mês. Desde FTM-01 o fixo
 * não tem linha em Lançamentos: a ocorrência do mês se lê aqui.
 */
async function valorNaLista(page: Page, competencia: string, descricao: string): Promise<string> {
  await page.goto(`/${competencia}/fixos`);
  const linha = linhaDoFixo(page, descricao);
  await expect(linha).toBeVisible();
  return (await linha.innerText()).replace(/\s+/g, " ");
}

/** A linha de resumo dos fixos em Lançamentos (FTM-02). */
function resumoEmLancamentos(page: Page, titulo: "Fixos" | "Entradas fixas"): Locator {
  return page
    .getByRole("list", { name: "Em Todo mês" })
    .getByRole("link", { name: new RegExp(`^${titulo} `) });
}

/*
 * A medição de posição existia só para a área de Lançamentos, e o AC 8 fala em
 * "nenhuma das duas áreas". A verificação independente provou a lacuna: mover o
 * diálogo de volta para o rodapé desta página deixava as 40 provas verdes.
 */
test("o botão de cadastrar fica no topo de Todo mês, antes da lista (AVUL-05, AC 8)", async ({
  page,
}) => {
  await cadastrarFixo(page, {
    descricao: "Conta de água",
    valor: "180,00",
    dia: "20",
    inicio: "2026-03",
  });
  await page.goto("/2026-03/fixos");

  const posicaoDoBotao = await page
    .getByRole("button", { name: "+ Novo fixo" })
    .evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
  /* A linha do fixo na tabela, e não o primeiro item da página — a
     navegação também é uma lista, e ela fica acima de tudo. */
  const posicaoDaLista = await linhaDoFixo(page, "Conta de água").evaluate(
    (el) => el.getBoundingClientRect().top + window.scrollY,
  );

  expect(posicaoDoBotao).toBeLessThan(posicaoDaLista);
});

test("cadastrar uma vez faz o gasto fixo aparecer em todo mês (FIXO-01)", async ({ page }) => {
  await cadastrarFixo(page, {
    descricao: "Conta de água",
    valor: "180,00",
    dia: "20",
    inicio: "2026-03",
  });

  for (const competencia of ["2026-03", "2026-04", "2026-05"]) {
    expect(await valorNaLista(page, competencia, "Conta de água")).toContain("R$ 180,00");
  }
});

test("mês anterior ao início não recebe ocorrência (FIXO-01, AC 3)", async ({ page }) => {
  await cadastrarFixo(page, {
    descricao: "Conta de água",
    valor: "180,00",
    dia: "20",
    inicio: "2026-03",
  });

  /* Fevereiro não tem ocorrência: Lançamentos não resume fixo nenhum, e a
     linha de Todo mês fica sem valor e sem selo. */
  await page.goto("/2026-02/lancamentos");
  await expect(page.getByRole("heading", { level: 1, name: "Lançamentos" })).toBeVisible();
  await expect(resumoEmLancamentos(page, "Fixos")).toHaveCount(0);

  await page.goto("/2026-02/fixos");
  const linha = linhaDoFixo(page, "Conta de água");
  await expect(linha.getByRole("cell").nth(4)).toHaveText("—");
  await expect(linha.locator("button[aria-pressed]")).toHaveCount(0);
});

test("mudar o valor a partir de um mês não reescreve os anteriores (FIXO-03)", async ({ page }) => {
  await cadastrarFixo(page, {
    descricao: "Conta de luz",
    valor: "180,00",
    dia: "20",
    inicio: "2026-03",
  });
  // Visita maio para a ocorrência dele existir antes do reajuste — é o caso que
  // exercita a propagação, e não só a materialização com o valor novo.
  await page.goto("/2026-05/lancamentos");

  await page.goto("/2026-03/fixos");
  await abrirFixo(page, "Conta de luz");
  await page.getByRole("button", { name: "Mudar valor" }).click();
  await page.getByLabel("Novo valor (R$)").fill("240,00");
  await page.getByRole("radio", { name: "Daqui em diante" }).check();
  await page.getByLabel("Vale a partir de").fill("2026-05");
  await page.getByRole("button", { name: "Registrar" }).click();
  await expect(page.getByLabel("Novo valor (R$)")).toHaveCount(0);

  expect(await valorNaLista(page, "2026-03", "Conta de luz")).toContain("R$ 180,00");
  expect(await valorNaLista(page, "2026-04", "Conta de luz")).toContain("R$ 180,00");
  expect(await valorNaLista(page, "2026-05", "Conta de luz")).toContain("R$ 240,00");
});

test("a área Todo mês mostra o valor vigente no mês aberto, não o mais recente", async ({
  page,
}) => {
  await cadastrarFixo(page, {
    descricao: "Conta de luz",
    valor: "180,00",
    dia: "20",
    inicio: "2026-03",
  });

  await page.goto("/2026-03/fixos");
  await abrirFixo(page, "Conta de luz");
  await page.getByRole("button", { name: "Mudar valor" }).click();
  await page.getByLabel("Novo valor (R$)").fill("240,00");
  await page.getByRole("radio", { name: "Daqui em diante" }).check();
  await page.getByLabel("Vale a partir de").fill("2026-05");
  await page.getByRole("button", { name: "Registrar" }).click();
  await expect(page.getByLabel("Novo valor (R$)")).toHaveCount(0);

  /* Lido na célula do valor da linha: o mesmo número aparece também no
     título da seção e no total do alto (FIXCOL-02, FIXCOL-03). */
  await page.goto("/2026-03/fixos");
  await expect(linhaDoFixo(page, "Conta de luz").getByRole("cell").nth(4)).toHaveText("R$ 180,00");

  await page.goto("/2026-05/fixos");
  await expect(linhaDoFixo(page, "Conta de luz").getByRole("cell").nth(4)).toHaveText("R$ 240,00");
});

test("acertar o valor real no painel do fixo move o indicador do mês (FIXO-04; FTM-04, ACs 1 a 5)", async ({
  page,
}) => {
  await cadastrarFixo(page, {
    descricao: "Conta de luz",
    valor: "180,00",
    dia: "20",
    inicio: "2026-03",
  });

  await page.goto("/2026-03");
  const pendenteAntes = await valorDoIndicador(page, "Ainda não pago");

  await page.goto("/2026-03/fixos");
  await abrirFixo(page, "Conta de luz");
  await painel(page).getByRole("button", { name: "Acertar o valor de Março" }).click();
  await painel(page).getByLabel("Valor real de Conta de luz em Março").fill("192,40");
  await painel(page).getByRole("button", { name: "Confirmar" }).click();

  /* O painel mostra o valor novo com a previsão ao lado, e a linha, o valor
     novo com "confirmado" (FTM-04, AC 3). */
  await expect(painel(page).getByText("confirmado · previa R$ 180,00")).toBeVisible();
  await expect(painel(page).getByLabel("Valor real de Conta de luz em Março")).toHaveCount(0);
  const linha = await valorNaLista(page, "2026-03", "Conta de luz");
  expect(linha).toContain("R$ 192,40");
  expect(linha).toContain("confirmado");

  /* E o resumo de Lançamentos soma o valor acertado (FTM-02, AC 2). */
  await page.goto("/2026-03/lancamentos");
  await expect(resumoEmLancamentos(page, "Fixos")).toContainText("1 · R$ 192,40 · 1 a pagar");

  await page.goto("/2026-03");
  expect(await valorDoIndicador(page, "Ainda não pago")).toBe(pendenteAntes + 1240);

  // E abril segue previsto em 180: confirmar um mês não alcança outro.
  expect(await valorNaLista(page, "2026-04", "Conta de luz")).toContain("R$ 180,00");
});

test("encerrar remove o futuro não pago e preserva o passado (FIXO-06)", async ({ page }) => {
  await cadastrarFixo(page, {
    descricao: "Internet",
    valor: "120,00",
    dia: "10",
    inicio: "2026-03",
  });
  await page.goto("/2026-05/lancamentos");

  await page.goto("/2026-03/fixos");
  await abrirFixo(page, "Internet");
  await page.getByRole("button", { name: "Encerrar", exact: true }).click();
  await page.getByLabel("Encerrar a partir de").fill("2026-05");
  await page.getByRole("button", { name: "Encerrar mesmo assim" }).click();

  // Março e abril continuam; maio some.
  expect(await valorNaLista(page, "2026-03", "Internet")).toContain("R$ 120,00");
  expect(await valorNaLista(page, "2026-04", "Internet")).toContain("R$ 120,00");

  await page.goto("/2026-05/lancamentos");
  await expect(page.getByRole("heading", { level: 1, name: "Lançamentos" })).toBeVisible();
  await expect(resumoEmLancamentos(page, "Fixos")).toHaveCount(0);

  /*
   * **A lista de "Todo mês" também para de mostrá-la em maio** (FIXO-07).
   * Faltava esta asserção: o percurso visitava `/2026-05/lancamentos` e
   * `/2026-03/fixos`, nunca `/2026-05/fixos`, e o Verifier provou que apagar o
   * filtro da página deixava as 1.022 provas verdes.
   */
  await page.goto("/2026-05/fixos");
  /* A ausência é procurada nas linhas da tabela: com a lista em `row`, um
     `listitem` ausente não provaria nada. O aviso de mês vazio prova que a
     tela carregou. */
  await expect(page.getByText(/^Nenhum gasto fixo ou entrada neste mês/)).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "Internet" })).toHaveCount(0);

  /* Em abril ela continua lá, com o selo de encerrada: abril é um mês em que
     ela valeu, e escondê-la ali seria mentir sobre aquele mês. */
  await page.goto("/2026-04/fixos");
  const emAbril = page.getByRole("row").filter({ hasText: "Internet" });
  await expect(emAbril).toBeVisible();
  await expect(emAbril).toContainText("Encerrado");

  // E abrir maio de novo não recria: a materialização respeita o encerramento.
  await page.goto("/2026-05/lancamentos");
  await expect(page.getByRole("heading", { level: 1, name: "Lançamentos" })).toBeVisible();
  await expect(resumoEmLancamentos(page, "Fixos")).toHaveCount(0);

  // A recorrência continua existindo, marcada como encerrada.
  await page.goto("/2026-03/fixos");
  await expect(page.getByText("Encerrado")).toBeVisible();
});

test("receita recorrente entra em Entradas fixas, não em Fixos (FIXO-01 AC 6, ENTR-03; FTM-01, AC 2; FTM-02, AC 1)", async ({
  page,
}) => {
  await page.goto("/2026-03/fixos");
  const form = await abrirCadastroFixo(page);
  await form.getByLabel("Descrição").fill("Salário");
  await form.getByLabel("Um dinheiro que entra").check();

  /*
   * Os rótulos mudam com a natureza (ENTR-03): com receita marcada não há "Dia
   * de vencimento" nem "Meio de pagamento", porque salário não vence e não cai
   * em cartão de crédito. Este percurso é o que prova a troca na tela real.
   */
  await form.getByLabel(/De quanto costuma ser/).fill("4.200,00");
  await form.getByLabel("Dia que costuma cair").fill("5");
  await expect(form.getByLabel("Onde o dinheiro cai")).toBeVisible();
  await expect(form.getByLabel("Onde o dinheiro cai").getByRole("option")).toHaveText([
    "Conta Corrente",
  ]);
  await form.getByRole("button", { name: "Cadastrar entrada" }).click();
  await expect(page.getByRole("status")).toContainText("Salário");
  await page.keyboard.press("Escape");

  /* Em Lançamentos, a entrada fixa é uma linha de resumo, e não uma linha
     da lista; nada dela vai para o resumo "Fixos". */
  await page.goto("/2026-03/lancamentos");
  await expect(resumoEmLancamentos(page, "Entradas fixas")).toContainText(
    "1 · R$ 4.200,00 · 1 a receber",
  );
  await expect(resumoEmLancamentos(page, "Fixos")).toHaveCount(0);
  await expect(page.getByRole("row", { name: /Salário/ })).toHaveCount(0);

  /* O resumo leva à seção das entradas, em Todo mês, onde ela é uma linha. */
  await resumoEmLancamentos(page, "Entradas fixas").click();
  await expect(page).toHaveURL(/\/2026-03\/fixos#secao-entradas$/);
  await expect(
    page.getByRole("region", { name: "Entradas fixas" }).getByRole("row", { name: /Salário/ }),
  ).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Saídas fixas" }).getByRole("row", { name: /Salário/ }),
  ).toHaveCount(0);
});

/** O valor de um indicador do painel, em centavos. */
async function valorDoIndicador(page: Page, rotulo: string): Promise<number> {
  const texto = await page
    .locator("a, div")
    .filter({ hasText: new RegExp(`^${rotulo}`) })
    .last()
    .innerText();
  const encontrado = texto.match(/R\$\s*([\d.]+),(\d{2})/);
  if (encontrado === null) {
    throw new Error(`indicador "${rotulo}" sem valor legível em: ${texto}`);
  }
  return Number(encontrado[1]?.replaceAll(".", "")) * 100 + Number(encontrado[2]);
}
