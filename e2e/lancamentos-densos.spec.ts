import { type Browser, expect, type Locator, type Page, test } from "@playwright/test";
import type { Pool } from "pg";
import {
  type CadastroBase,
  criarPoolDeTeste,
  limparDados,
  recriarBancoDeTeste,
  semearCadastroBase,
} from "@/infrastructure/db/testing/banco-de-teste";

/**
 * **Lançamentos em lista densa, de ponta a ponta** (DENS-01 a DENS-04).
 *
 * Março de 2026 já passou, então o que não foi pago aparece como "Vencido":
 * o mês tem, de propósito, uma linha de cada tipo que pode crescer. São elas
 * uma parcela de compra, um fixo com o valor confirmado, um fixo ainda
 * previsto, um avulso pago, um avulso vencido e uma entrada. No bloco do
 * vencido há ainda um avulso de descrição longa, a única linha que pode
 * crescer (edge case "Descrição longa").
 *
 * Layout se prova no navegador, com a caixa medida e o estilo computado. Toda
 * medida espera a página pronta antes. Nomes genéricos e valores redondos
 * (AD-009).
 */

const EMAIL_PERMITIDO = "pessoa-a@example.com";
const MARCO = "2026-03";
/** Longa o bastante para quebrar linha em 1.280, 1.536 e 1.920 px. */
const DESCRICAO_LONGA =
  "Item C com uma descrição longa de propósito, que não cabe numa linha só da tabela e quebra para a linha de baixo";

let pool: Pool;
let base: CadastroBase;

test.describe.configure({ mode: "serial" });

test.beforeAll(async ({ browser }, testInfo) => {
  pool = criarPoolDeTeste();
  await recriarBancoDeTeste(pool);
  await limparDados(pool);
  base = await semearCadastroBase(pool);

  /* Fixo A, confirmado: previa R$ 100,00, veio R$ 105,00. A ocorrência entra
     já gravada, e a materialização a reconhece pela restrição única. */
  const fixoA = await semearRecorrencia("Fixo A", 10000);
  await pool.query(
    `INSERT INTO movimento (natureza, origem, descricao, competencia, data_evento, valor_centavos,
       valor_previsto_centavos, categoria_id, usuario_id, meio_pagamento_id, recorrencia_id)
     VALUES ('DESPESA', 'RECORRENCIA', 'Fixo A', $1, $2, 10500, 10000, $3, $4, $5, $6)`,
    [`${MARCO}-01`, `${MARCO}-10`, base.categoriaId, base.usuarioId, base.contaId, fixoA],
  );
  /* Fixo B, ainda previsto: a materialização o cria ao abrir o mês. */
  await semearRecorrencia("Fixo B", 5000);
  await semearAvulso("Item A", "DESPESA", base.categoriaId, `${MARCO}-05`, `${MARCO}-05`, 2000);
  await semearAvulso("Item B", "DESPESA", base.categoriaId, `${MARCO}-08`, null, 3000);
  /* No mesmo bloco do Item B vencido: a descrição longa aperta a coluna da
     Situação, e só a linha dela pode crescer (L-045). */
  await semearAvulso(
    DESCRICAO_LONGA,
    "DESPESA",
    base.categoriaId,
    `${MARCO}-09`,
    `${MARCO}-09`,
    1000,
  );
  await semearAvulso("Entrada A", "RECEITA", null, `${MARCO}-02`, `${MARCO}-02`, 100000);
  await cadastrarCompraPelaInterface(browser, testInfo.project.use.baseURL);
});

test.afterAll(async () => {
  await pool.end();
});

test.beforeEach(async ({ page }) => {
  await entrar(page, EMAIL_PERMITIDO);
});

async function entrar(page: Page, email: string): Promise<void> {
  const csrf = await page.request.get("/api/auth/csrf");
  const { csrfToken } = (await csrf.json()) as { csrfToken: string };
  await page.request.post("/api/auth/callback/provedor-de-teste", {
    form: { csrfToken, email, callbackUrl: "/" },
  });
}

async function semearRecorrencia(descricao: string, centavos: number): Promise<string> {
  const { rows } = await pool.query<{ id: string }>(
    `INSERT INTO recorrencia (descricao, natureza, categoria_id, usuario_id, meio_pagamento_id,
       competencia_inicio, competencia_fim, dia_vencimento)
     VALUES ($1, 'DESPESA', $2, $3, $4, $5, $5, 10) RETURNING id`,
    [descricao, base.categoriaId, base.usuarioId, base.contaId, `${MARCO}-01`],
  );
  const id = rows[0]?.id;
  if (id === undefined) {
    throw new Error("a recorrência não foi gravada");
  }
  await pool.query(
    "INSERT INTO recorrencia_versao (recorrencia_id, vigente_desde, valor_previsto_centavos) VALUES ($1, $2, $3)",
    [id, `${MARCO}-01`, centavos],
  );
  return id;
}

async function semearAvulso(
  descricao: string,
  natureza: "DESPESA" | "RECEITA",
  categoriaId: string | null,
  dataEvento: string,
  pagoEm: string | null,
  centavos: number,
): Promise<void> {
  await pool.query(
    `INSERT INTO movimento (natureza, origem, descricao, competencia, data_evento, valor_centavos,
       pago_em, categoria_id, usuario_id, meio_pagamento_id)
     VALUES ($1, 'AVULSO', $2, $3, $4, $5, $6, $7, $8, $9)`,
    [
      natureza,
      descricao,
      `${MARCO}-01`,
      dataEvento,
      centavos,
      pagoEm,
      categoriaId,
      base.usuarioId,
      base.contaId,
    ],
  );
}

/** "Compra A": R$ 300,00 em 3 parcelas, a primeira em março. */
async function cadastrarCompraPelaInterface(
  browser: Browser,
  baseURL: string | undefined,
): Promise<void> {
  const contexto = await browser.newContext({ baseURL });
  const page = await contexto.newPage();
  await entrar(page, EMAIL_PERMITIDO);
  await page.goto(`/${MARCO}/lancamentos`);
  await page.getByRole("button", { name: "+ Novo lançamento" }).click();
  const dialogo = page.getByRole("dialog");
  await dialogo.getByRole("tab", { name: "Parcelado" }).click();
  const form = dialogo.getByRole("form", { name: "Nova compra" });
  await form.getByLabel("Descrição", { exact: true }).fill("Compra A");
  await form.getByLabel("Valor total (R$)").fill("300,00");
  await form.getByLabel("Quantidade de parcelas").fill("3");
  await form.getByRole("button", { name: "Cadastrar compra" }).click();
  await expect(form.getByRole("status")).toContainText("Compra A");
  await contexto.close();
}

/** Abre a tela e espera o título, antes de medir qualquer coisa. */
async function abrir(page: Page, caminho: string): Promise<void> {
  await page.goto(caminho);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
}

/** A linha cuja célula da descrição começa pela descrição dada. */
function linha(page: Page, descricao: string): Locator {
  return page
    .locator("table tbody tr")
    .filter({ has: page.locator("td:first-child", { hasText: new RegExp(`^${descricao}( |$)`) }) });
}

async function caixa(
  alvo: Locator,
): Promise<{ x: number; y: number; width: number; height: number }> {
  const medida = await alvo.boundingBox();
  if (medida === null) {
    throw new Error("o elemento não está na tela");
  }
  return medida;
}

/**
 * A altura de cada linha das tabelas, separada em duas listas: as linhas de
 * descrição curta e a de descrição longa.
 */
async function alturasDasLinhas(page: Page): Promise<{
  curtas: Array<{ linha: string; altura: number }>;
  longas: Array<{ linha: string; altura: number }>;
}> {
  const alturas = await page.locator("table tbody tr").evaluateAll((linhas) =>
    linhas.map((tr) => ({
      linha: tr.querySelector("td")?.textContent ?? "",
      altura: tr.getBoundingClientRect().height,
    })),
  );
  return {
    curtas: alturas.filter(({ linha: nome }) => nome !== DESCRICAO_LONGA),
    longas: alturas.filter(({ linha: nome }) => nome === DESCRICAO_LONGA),
  };
}

/*
 * A linha baixa a partir de 1.280 px (DENS-01, AC 1): no notebook comum, com
 * os filtros no topo, e em 1.536 px, a janela mais estreita com a coluna de
 * filtros aberta, que é onde a lista tem menos largura.
 */
for (const largura of [1280, 1536]) {
  test(`em ${largura} px, com ponteiro fino, toda linha das tabelas mede até 48 px, e só a de descrição longa cresce (DENS-01, AC 1)`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    await abrir(page, `/${MARCO}/lancamentos`);
    await expect(linha(page, "Compra A")).toContainText("1/3 · faltam 2");

    /* Sete linhas: as seis de descrição curta e a longa. */
    const { curtas, longas } = await alturasDasLinhas(page);
    /* Entrada A, Fixo A, Fixo B, Compra A, Item A e Item B. */
    expect(curtas).toHaveLength(6);
    for (const { linha: nome, altura } of curtas) {
      expect(altura, nome).toBeLessThanOrEqual(48);
    }
    /* A longa quebra linha e cresce, sozinha (edge case "Descrição longa"). */
    expect(longas).toHaveLength(1);
    for (const { linha: nome, altura } of longas) {
      expect(altura, nome).toBeGreaterThan(48);
    }
  });
}

test.describe("em 1.920 px, com ponteiro fino", () => {
  test.use({ viewport: { width: 1920, height: 1080 } });

  test("toda linha das tabelas mede até 48 px, inclusive a parcela, o fixo confirmado e o vencido, e só a de descrição longa cresce (DENS-01, AC 1)", async ({
    page,
  }) => {
    await abrir(page, `/${MARCO}/lancamentos`);

    /* As linhas que antes cresciam estão todas na tela. */
    await expect(linha(page, "Compra A")).toContainText("1/3 · faltam 2");
    await expect(linha(page, "Fixo A")).toContainText("confirmado · previa");
    await expect(linha(page, "Item B")).toContainText("Vencido");

    const { curtas, longas } = await alturasDasLinhas(page);
    /* Entrada A, Fixo A, Fixo B, Compra A, Item A e Item B. */
    expect(curtas).toHaveLength(6);
    for (const { linha: nome, altura } of curtas) {
      expect(altura, nome).toBeLessThanOrEqual(48);
    }
    expect(longas).toHaveLength(1);
    for (const { linha: nome, altura } of longas) {
      expect(altura, nome).toBeGreaterThan(48);
    }
  });

  test('o fixo confirmado mostra "confirmado · previa" na mesma linha do valor, à esquerda dele (DENS-01, AC 5)', async ({
    page,
  }) => {
    await abrir(page, `/${MARCO}/lancamentos`);

    const fixo = linha(page, "Fixo A");
    const valor = await caixa(fixo.getByRole("button", { name: /confirmar o valor de Fixo A/ }));
    const previsao = await caixa(fixo.getByText("confirmado · previa R$ 100,00"));
    expect(previsao.x + previsao.width).toBeLessThanOrEqual(valor.x + 1);
    expect(previsao.y).toBeLessThan(valor.y + valor.height);
    expect(previsao.y + previsao.height).toBeGreaterThan(valor.y);
  });

  test('o selo fica ao lado de "Vencido" e alterna o pagamento com o mesmo nome (DENS-01, ACs 3 e 4)', async ({
    page,
  }) => {
    await abrir(page, `/${MARCO}/lancamentos`);

    const item = linha(page, "Item B");
    const selo = item.getByRole("button", { name: /^Previsto\s*, Item B/ });
    const vencido = await caixa(item.getByText("Vencido", { exact: true }));
    const caixaDoSelo = await caixa(selo);
    expect(vencido.x).toBeGreaterThanOrEqual(caixaDoSelo.x + caixaDoSelo.width);
    expect(vencido.y).toBeLessThan(caixaDoSelo.y + caixaDoSelo.height);

    await expect(selo).toHaveAttribute("aria-pressed", "false");
    await selo.click();
    const pago = item.getByRole("button", { name: /^Pago\s*, Item B/ });
    await expect(pago).toHaveAttribute("aria-pressed", "true");
    /* Volta ao que era, para os testes seguintes contarem com o vencido. */
    await pago.click();
    await expect(item.getByRole("button", { name: /^Previsto\s*, Item B/ })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });
});

/** A caixa do valor de um fixo e a da previsão dele, na linha do fixo. */
async function valorEPrevisao(
  page: Page,
  descricao: string,
  previsao: string,
): Promise<{
  valor: { x: number; y: number; width: number; height: number };
  previsao: { x: number; y: number; width: number; height: number };
}> {
  const fixo = linha(page, descricao);
  return {
    valor: await caixa(
      fixo.getByRole("button", { name: new RegExp(`confirmar o valor de ${descricao}$`) }),
    ),
    previsao: await caixa(fixo.getByText(previsao, { exact: true })),
  };
}

/*
 * A previsão vai para a linha do valor no mesmo limiar da linha baixa, 1.280
 * px. Abaixo dele, fica embaixo do valor, alinhada à direita com ele, como
 * antes da fatia: na mesma linha, ela alargava a tabela Fixos para fora da
 * coluna em 1.024 px (decisão do dono em 2026-10-31). Os dois lados do limiar,
 * com os dois textos, e a outra ponta da faixa, 768 px, onde o alinhamento à
 * direita começa (L-029, L-050, L-052).
 */
test('em 768 e 1.279 px, "confirmado · previa" e "previsto" ficam embaixo do valor, alinhados à direita com ele; em 1.280 px, na mesma linha, à esquerda dele (DENS-01, AC 5)', async ({
  page,
}) => {
  const fixos = [
    { descricao: "Fixo A", texto: "confirmado · previa R$ 100,00" },
    { descricao: "Fixo B", texto: "previsto" },
  ];

  await page.setViewportSize({ width: 768, height: 900 });
  await abrir(page, `/${MARCO}/lancamentos`);
  for (const largura of [768, 1279]) {
    await page.setViewportSize({ width: largura, height: 900 });
    for (const { descricao, texto } of fixos) {
      const { valor, previsao } = await valorEPrevisao(page, descricao, texto);
      const onde = `${descricao} em ${largura} px`;
      expect(previsao.y, onde).toBeGreaterThanOrEqual(valor.y + valor.height);
      expect(
        Math.abs(previsao.x + previsao.width - (valor.x + valor.width)),
        onde,
      ).toBeLessThanOrEqual(1);
    }
  }

  await page.setViewportSize({ width: 1280, height: 900 });
  for (const { descricao, texto } of fixos) {
    const { valor, previsao } = await valorEPrevisao(page, descricao, texto);
    expect(previsao.x + previsao.width, descricao).toBeLessThanOrEqual(valor.x + 1);
    expect(previsao.y, descricao).toBeLessThan(valor.y + valor.height);
    expect(previsao.y + previsao.height, descricao).toBeGreaterThan(valor.y);
  }
});

/*
 * "confirmado · previa R$ X" é o que mais alarga a coluna do Valor. Com ele na
 * tela, toda tabela cabe na coluna de conteúdo nas larguras de LST-05, AC 3,
 * que esta fatia mantém abaixo de 1.536 px. A tabela de `lista-enxuta.spec.ts`
 * só tem fixos previstos (L-045, L-049).
 */
for (const largura of [1024, 1280, 1440]) {
  test(`em ${largura} px, com o fixo confirmado, toda tabela termina dentro da coluna de conteúdo e a página não rola de lado (LST-05, AC 3)`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    await abrir(page, `/${MARCO}/lancamentos`);
    await expect(linha(page, "Fixo A").getByText("confirmado · previa R$ 100,00")).toBeVisible();

    /* Abaixo de 1.536 px, a coluna de conteúdo é a largura do cartão de filtros. */
    const coluna = await caixa(cartao(page));
    /* Entradas, Fixos, Cartão de Crédito e Gastos do Mês. */
    const tabelas = page.getByRole("table");
    await expect(tabelas).toHaveCount(4);
    for (const tabela of await tabelas.all()) {
      const nome = await tabela.locator("caption").textContent();
      const medida = await caixa(tabela);
      expect(medida.x, `começo da tabela ${nome}`).toBeGreaterThanOrEqual(coluna.x - 0.5);
      expect(medida.x + medida.width, `fim da tabela ${nome}`).toBeLessThanOrEqual(
        coluna.x + coluna.width + 0.5,
      );
    }
    const transbordo = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(transbordo).toBe(0);
  });
}

test.describe("o menu da linha, em 1.920 px", () => {
  test.use({ viewport: { width: 1920, height: 1080 } });

  /* Desde EDL-03 o fixo também tem o "⋯", só com "Editar". */
  test('toda linha tem o "⋯", o do fixo sem "Excluir", e nenhuma linha mostra "Excluir" fora dele (DENS-02, ACs 1, 2 e 6; EXC-01, ACs 1 e 3; EDL-03, AC 1)', async ({
    page,
  }) => {
    await abrir(page, `/${MARCO}/lancamentos`);

    for (const comMenu of ["Entrada A", "Item A", "Item B", "Compra A", "Fixo A", "Fixo B"]) {
      await expect(
        linha(page, comMenu).getByRole("button", { name: `Mais ações para ${comMenu}` }),
      ).toBeVisible();
    }
    await expect(page.getByRole("button", { name: /^Excluir/ })).toHaveCount(0);

    const fixo = linha(page, "Fixo A");
    await fixo.getByRole("button", { name: "Mais ações para Fixo A" }).click();
    await expect(fixo.getByRole("button", { name: /^Editar/ })).toBeVisible();
    await expect(page.getByRole("button", { name: /^Excluir/ })).toHaveCount(0);
  });

  /* O lugar que o dono confirmou: ao lado do selo, e não no fim da linha, para
     os valores ficarem alinhados numa coluna só. Tudo medido dentro da linha
     (L-018). */
  test('o "⋯" fica na célula da Situação, à direita do selo e do "Vencido" (DENS-02, AC 1)', async ({
    page,
  }) => {
    await abrir(page, `/${MARCO}/lancamentos`);

    for (const avulso of ["Entrada A", "Item A", "Item B"]) {
      const item = linha(page, avulso);
      /* A quarta coluna da tabela desta linha é a Situação. */
      await expect(item.locator("xpath=ancestor::table[1]").getByRole("columnheader")).toHaveText([
        "Descrição",
        "Categoria",
        "Data",
        "Situação",
        "Valor",
      ]);
      const situacao = await caixa(item.getByRole("cell").nth(3));
      const selo = await caixa(
        item.getByRole("button", { name: new RegExp(`^(Pago|Previsto)\\s*, ${avulso}`) }),
      );
      const menu = await caixa(item.getByRole("button", { name: `Mais ações para ${avulso}` }));

      expect(menu.x, avulso).toBeGreaterThanOrEqual(situacao.x);
      expect(menu.x + menu.width, avulso).toBeLessThanOrEqual(situacao.x + situacao.width);
      expect(menu.y, avulso).toBeGreaterThanOrEqual(situacao.y);
      expect(menu.y + menu.height, avulso).toBeLessThanOrEqual(situacao.y + situacao.height);
      expect(menu.x, avulso).toBeGreaterThanOrEqual(selo.x + selo.width);
    }

    const vencido = linha(page, "Item B");
    const chip = await caixa(vencido.getByText("Vencido", { exact: true }));
    const menuDoVencido = await caixa(
      vencido.getByRole("button", { name: "Mais ações para Item B" }),
    );
    expect(menuDoVencido.x).toBeGreaterThanOrEqual(chip.x + chip.width);
  });

  test('Escape fecha o menu e devolve o foco ao "⋯"; excluir pelo menu, em dois toques, tira a linha e baixa o total do bloco (DENS-02, ACs 3 a 5)', async ({
    page,
  }) => {
    await abrir(page, `/${MARCO}/lancamentos`);
    const gastos = page.getByRole("region", { name: "Gastos do Mês" });
    /* Item A, Item B e a linha longa. */
    await expect(gastos).toContainText("3 · R$ 60,00");

    const item = linha(page, "Item A");
    const gatilho = item.getByRole("button", { name: "Mais ações para Item A" });
    await gatilho.click();
    await expect(gatilho).toHaveAttribute("aria-expanded", "true");
    /* O foco vai para dentro do menu antes do Escape: só assim a volta ao
       "⋯" depende do menu, e não do foco que já estava nele. */
    const excluir = item.getByRole("button", { name: /^Excluir/ });
    await excluir.focus();
    await expect(excluir).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(gatilho).toHaveAttribute("aria-expanded", "false");
    await expect(gatilho).toBeFocused();

    await gatilho.click();
    await item.getByRole("button", { name: /^Excluir/ }).click();
    await expect(item).toBeVisible();
    await item.getByRole("button", { name: /^Confirmar/ }).click();

    await expect(linha(page, "Item A")).toHaveCount(0);
    await expect(gastos).toContainText("2 · R$ 40,00");
  });
});

/*
 * Com ponteiro grosso, a linha não fica densa nem no monitor grande: os alvos
 * continuam com 44 px (DENS-02, AC 7; TOQUE-01, AC 1). Medir só em 400 px não
 * separa a largura da janela do tipo de ponteiro (L-044).
 */
test.describe("com ponteiro grosso, em 1.920 px", () => {
  test.use({ hasTouch: true, viewport: { width: 1920, height: 1080 } });

  test('o selo, o "⋯" e o "Excluir" do menu medem ao menos 44 × 44 (DENS-02, AC 7; TOQUE-01, AC 1)', async ({
    page,
  }) => {
    await abrir(page, `/${MARCO}/lancamentos`);
    expect(await page.evaluate(() => window.matchMedia("(pointer: coarse)").matches)).toBe(true);

    const item = linha(page, "Item B");
    const gatilho = item.getByRole("button", { name: "Mais ações para Item B" });
    const selo = await caixa(item.getByRole("button", { name: /^Previsto\s*, Item B/ }));
    const menu = await caixa(gatilho);
    await gatilho.tap();
    await expect(gatilho).toHaveAttribute("aria-expanded", "true");
    const excluir = await caixa(item.getByRole("button", { name: /^Excluir/ }));

    for (const [nome, alvo] of [
      ["selo", selo],
      ["⋯", menu],
      ["Excluir", excluir],
    ] as const) {
      expect(alvo.width, nome).toBeGreaterThanOrEqual(44);
      expect(alvo.height, nome).toBeGreaterThanOrEqual(44);
    }
  });
});

/*
 * O outro lado do limiar de 768 px: com o ponteiro fino do projeto, em 767 px
 * os alvos ainda têm 44 px. Medir só em 400 px deixaria passar a densidade
 * começando antes, em 640 px (L-029, L-048).
 */
test.describe("com ponteiro fino, em 767 px", () => {
  test.use({ viewport: { width: 767, height: 900 } });

  test('o selo, o "⋯" e o "Excluir" do menu medem ao menos 44 × 44 (DENS-02, AC 7; TOQUE-01, AC 1)', async ({
    page,
  }) => {
    await abrir(page, `/${MARCO}/lancamentos`);
    expect(await page.evaluate(() => window.matchMedia("(pointer: fine)").matches)).toBe(true);

    const item = linha(page, "Item B");
    const gatilho = item.getByRole("button", { name: "Mais ações para Item B" });
    const selo = await caixa(item.getByRole("button", { name: /^Previsto\s*, Item B/ }));
    const menu = await caixa(gatilho);
    await gatilho.click();
    await expect(gatilho).toHaveAttribute("aria-expanded", "true");
    const excluir = await caixa(item.getByRole("button", { name: /^Excluir/ }));

    for (const [nome, alvo] of [
      ["selo", selo],
      ["⋯", menu],
      ["Excluir", excluir],
    ] as const) {
      expect(alvo.width, nome).toBeGreaterThanOrEqual(44);
      expect(alvo.height, nome).toBeGreaterThanOrEqual(44);
    }
  });
});

/** O cartão de filtros, que a partir de 1.536 px é a coluna da direita. */
function cartao(page: Page): Locator {
  return page.locator("#cartao-de-filtros");
}

test.describe("a coluna de filtros, em 1.920 px", () => {
  test.use({ viewport: { width: 1920, height: 1080 } });

  test("os filtros ficam à direita da lista, separados por uma linha fina, com a contagem no alto (DENS-03, ACs 1 e 3)", async ({
    page,
  }) => {
    await abrir(page, `/${MARCO}/lancamentos`);

    const coluna = await caixa(cartao(page));
    const entradas = await caixa(page.getByRole("region", { name: "Entradas" }));
    expect(coluna.x).toBeGreaterThanOrEqual(entradas.x + entradas.width);

    const linhaFina = await cartao(page)
      .locator("xpath=..")
      .evaluate((elemento) => {
        const estilo = getComputedStyle(elemento);
        return { largura: estilo.borderLeftWidth, tipo: estilo.borderLeftStyle };
      });
    expect(linhaFina).toEqual({ largura: "1px", tipo: "solid" });

    const filtros = cartao(page).locator("search");
    await expect(filtros.getByLabel("Buscar por descrição")).toBeVisible();
    await expect(filtros.getByRole("list", { name: "Categoria" })).toBeVisible();
    for (const rotulo of ["Meio de pagamento", "Pessoa", "Situação"]) {
      await expect(filtros.getByLabel(rotulo)).toBeVisible();
    }
    const contagem = await caixa(filtros.getByRole("status"));
    const busca = await caixa(filtros.getByLabel("Buscar por descrição"));
    expect(contagem.y + contagem.height).toBeLessThanOrEqual(busca.y);
  });

  test("os chips da coluna são os de hoje: dentro da coluna, e escolher um filtra a lista (DENS-03, ACs 4 e 7)", async ({
    page,
  }) => {
    await abrir(page, `/${MARCO}/lancamentos`);

    const coluna = await caixa(cartao(page));
    const chip = cartao(page).getByRole("button", { name: /^Categoria Um · / });
    const caixaDoChip = await caixa(chip);
    expect(caixaDoChip.x).toBeGreaterThanOrEqual(coluna.x);
    expect(caixaDoChip.x + caixaDoChip.width).toBeLessThanOrEqual(coluna.x + coluna.width);

    await chip.click();
    await expect(page).toHaveURL(/categoriaId=/);
    await expect(cartao(page).getByRole("button", { name: /^Categoria Um · / })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(linha(page, "Entrada A")).toHaveCount(0);
  });

  test("a lista mede até 1.100 px e fica centrada entre o menu e a coluna (DENS-03, AC 8)", async ({
    page,
  }) => {
    await abrir(page, `/${MARCO}/lancamentos`);

    const menu = await caixa(page.getByRole("complementary", { name: "Menu do Jano" }));
    const coluna = await caixa(cartao(page).locator("xpath=.."));
    const lista = await caixa(page.getByRole("region", { name: "Entradas" }));
    expect(lista.width).toBeLessThanOrEqual(1100);
    const folgaEsquerda = lista.x - (menu.x + menu.width);
    const folgaDireita = coluna.x - (lista.x + lista.width);
    expect(Math.abs(folgaEsquerda - folgaDireita)).toBeLessThanOrEqual(1);
  });
});

/** A barra de filtros compacta de LST-03. */
function barraCompacta(page: Page): Locator {
  return page.getByRole("search", { name: "Busca e filtros ativos" });
}

async function rolarAteOFim(page: Page): Promise<void> {
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
}

/* A coluna presa e sem barra compacta, colada no limiar de 1.536 px e longe
   dele (L-029). */
for (const largura of [1536, 1920]) {
  test(`rolando até o fim em ${largura} px, a coluna continua à vista e a barra compacta não aparece (DENS-03, ACs 2 e 6)`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: largura, height: 480 });
    await abrir(page, `/${MARCO}/lancamentos`);

    await rolarAteOFim(page);

    await expect(cartao(page).getByLabel("Buscar por descrição")).toBeInViewport();
    await expect(barraCompacta(page)).toHaveCount(0);
  });
}

/* Do outro lado do limiar, o cartão no topo sai da tela e a barra compacta de
   hoje aparece (DENS-03, AC 6; LST-03). */
test("rolando até o fim em 1.535 px, o cartão sai da tela e a barra compacta aparece (DENS-03, AC 6)", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1535, height: 480 });
  await abrir(page, `/${MARCO}/lancamentos`);
  await expect(barraCompacta(page)).toHaveCount(0);

  await rolarAteOFim(page);

  await expect(cartao(page).getByLabel("Buscar por descrição")).not.toBeInViewport();
  await expect(barraCompacta(page)).toBeVisible();
});

/* O limiar da coluna (DENS-03, ACs 1 e 5), dos dois lados (L-029). */
test("em 1.535 px os filtros ficam no topo, acima da lista; em 1.536 px, na coluna à direita (DENS-03, ACs 1 e 5)", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1535, height: 900 });
  await abrir(page, `/${MARCO}/lancamentos`);
  const entradas = page.getByRole("region", { name: "Entradas" });

  const noTopo = await caixa(cartao(page));
  expect(noTopo.y + noTopo.height).toBeLessThanOrEqual((await caixa(entradas)).y);

  await page.setViewportSize({ width: 1536, height: 900 });
  const naColuna = await caixa(cartao(page));
  const lista = await caixa(entradas);
  expect(naColuna.x).toBeGreaterThanOrEqual(lista.x + lista.width);
});

/**
 * Rola até o meio do bloco "Fixos": o topo da seção passa do alto da tela, e
 * as linhas dele continuam à vista.
 */
async function rolarAteOMeioDosFixos(page: Page): Promise<void> {
  await page.evaluate(() => {
    const titulo = document.getElementById("bloco-fixos");
    const secao = titulo?.closest("section");
    if (secao === null || secao === undefined) {
      throw new Error("o bloco Fixos não está na página");
    }
    window.scrollTo(0, secao.getBoundingClientRect().top + window.scrollY + 60);
  });
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
}

/* O limiar dos títulos presos (DENS-04), dos dois lados (L-029). */
test('em 1.536 px o título "Fixos" fica preso no alto ao rolar até o meio do bloco; em 1.535 px, não (DENS-04, AC 1)', async ({
  page,
}) => {
  const titulo = page.getByRole("heading", { level: 3, name: "Fixos" });

  await page.setViewportSize({ width: 1536, height: 420 });
  await abrir(page, `/${MARCO}/lancamentos`);
  await rolarAteOMeioDosFixos(page);
  expect(Math.abs((await caixa(titulo)).y)).toBeLessThanOrEqual(1);
  await expect(linha(page, "Fixo B")).toBeInViewport();
  /* O resumo fica preso junto: inteiro na tela, e não só um pedaço, e na
     faixa do título (L-010). */
  const resumo = page
    .getByRole("region", { name: "Fixos" })
    .getByText("2 · R$ 155,00 · 2 a pagar", { exact: true });
  await expect(resumo).toBeInViewport({ ratio: 1 });
  const faixa = await caixa(titulo);
  const caixaDoResumo = await caixa(resumo);
  expect(caixaDoResumo.y).toBeGreaterThanOrEqual(faixa.y);
  expect(caixaDoResumo.y + caixaDoResumo.height).toBeLessThanOrEqual(faixa.y + faixa.height);

  await page.setViewportSize({ width: 1535, height: 420 });
  await abrir(page, `/${MARCO}/lancamentos`);
  await rolarAteOMeioDosFixos(page);
  expect((await caixa(titulo)).y).toBeLessThan(-1);
});

test("com o título preso, recolher e expandir o bloco continua funcionando (DENS-04, AC 2)", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await abrir(page, `/${MARCO}/lancamentos`);
  const alternar = page.getByRole("button", { name: "Fixos" });

  await alternar.click();
  await expect(alternar).toHaveAttribute("aria-expanded", "false");
  await expect(linha(page, "Fixo A")).toBeHidden();

  await alternar.click();
  await expect(alternar).toHaveAttribute("aria-expanded", "true");
  await expect(linha(page, "Fixo A")).toBeVisible();
});
