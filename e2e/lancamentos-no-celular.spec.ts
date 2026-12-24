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
 * **Lançamentos no celular, de ponta a ponta** (CEL-01 a CEL-04).
 *
 * Quase tudo aqui é geometria e tamanho de texto calculado, que só o navegador
 * dá. O zoom do iPhone não se reproduz fora dele: o que se afirma é a condição
 * que o dispara, texto de campo menor que 16 px.
 *
 * O mês é semeado uma vez e nenhum percurso grava (AD-009 nos nomes e valores).
 */

const MARCO = "2027-03";
/** Mês passado: tudo que não foi pago está vencido, a linha mais cheia. */
const PASSADO = "2026-03";
const COMPRIDO = "Compra de nome bem comprido que quebra em duas linhas";
const CARTAO_COMPRIDO = "Cartão Preto de nome bem comprido";
const CATEGORIAS = ["Dois", "Três", "Quatro", "Cinco", "Seis"].map((n) => `Categoria ${n}`);

let pool: Pool;
let base: CadastroBase;

test.beforeAll(async () => {
  pool = criarPoolDeTeste();
  await recriarBancoDeTeste(pool);
  await limparDados(pool);
  base = await semearCadastroBase(pool);

  const { rows } = await pool.query<{ id: string }>(
    `INSERT INTO meio_pagamento (nome, tipo, gera_fatura, dia_fechamento, dia_vencimento)
     VALUES ($1, 'CARTAO_CREDITO', true, 25, 5) RETURNING id`,
    [CARTAO_COMPRIDO],
  );
  const outroCartao = rows[0]?.id ?? "";

  await semearFixo("Fixo A", MARCO, 20000);
  await semearFixo("Fixo A", PASSADO, 20000);
  await semearParcela("Compra A", MARCO, 2, 4, 5000, base.cartaoId);
  await semearParcela(COMPRIDO, PASSADO, 2, 12, 123456, outroCartao);
  /* Uma categoria por gasto, do maior para o menor: a última fica fora da tela. */
  let centavos = 7000;
  for (const [posicao, nome] of CATEGORIAS.entries()) {
    const { rows: criada } = await pool.query<{ id: string }>(
      "INSERT INTO categoria (nome) VALUES ($1) RETURNING id",
      [nome],
    );
    await inserir({
      descricao: `Item ${posicao + 2}`,
      mes: MARCO,
      dia: posicao + 2,
      centavos,
      meioId: base.contaId,
      categoriaId: criada[0]?.id ?? null,
    });
    centavos -= 1000;
  }
  await inserir({
    descricao: "Item B",
    mes: PASSADO,
    dia: 8,
    centavos: 2000,
    meioId: base.contaId,
  });
});

test.afterAll(async () => {
  await pool.end();
});

test.beforeEach(async ({ page }) => {
  const csrf = await page.request.get("/api/auth/csrf");
  const { csrfToken } = (await csrf.json()) as { csrfToken: string };
  await page.request.post("/api/auth/callback/provedor-de-teste", {
    form: { csrfToken, email: "pessoa-a@example.com", callbackUrl: "/" },
  });
});

async function inserir(dados: {
  readonly descricao: string;
  readonly mes: string;
  readonly dia: number;
  readonly centavos: number;
  readonly meioId: string;
  readonly categoriaId?: string | null;
  readonly compraId?: string;
  readonly numero?: number;
}): Promise<void> {
  await pool.query(
    `INSERT INTO movimento (natureza, origem, descricao, competencia, data_evento, valor_centavos,
       usuario_id, meio_pagamento_id, categoria_id, compra_id, numero_parcela)
     VALUES ('DESPESA', $1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [
      dados.compraId === undefined ? "AVULSO" : "PARCELA",
      dados.descricao,
      `${dados.mes}-01`,
      `${dados.mes}-${String(dados.dia).padStart(2, "0")}`,
      dados.centavos,
      base.usuarioId,
      dados.meioId,
      dados.categoriaId ?? null,
      dados.compraId ?? null,
      dados.numero ?? null,
    ],
  );
}

async function semearFixo(descricao: string, mes: string, centavos: number): Promise<void> {
  const { rows } = await pool.query<{ id: string }>(
    `INSERT INTO recorrencia (descricao, natureza, categoria_id, usuario_id, meio_pagamento_id,
       competencia_inicio, competencia_fim, dia_vencimento)
     VALUES ($1, 'DESPESA', $2, $3, $4, $5, $5, 10) RETURNING id`,
    [descricao, base.categoriaId, base.usuarioId, base.contaId, `${mes}-01`],
  );
  await pool.query(
    "INSERT INTO recorrencia_versao (recorrencia_id, vigente_desde, valor_previsto_centavos) VALUES ($1, $2, $3)",
    [rows[0]?.id, `${mes}-01`, centavos],
  );
}

/** Só a parcela do mês: as outras não interessam a esta tela. */
async function semearParcela(
  descricao: string,
  mes: string,
  numero: number,
  total: number,
  centavos: number,
  meioId: string,
): Promise<void> {
  const { rows } = await pool.query<{ id: string }>(
    `INSERT INTO compra_parcelada
       (descricao, modo_entrada, valor_total_centavos, qtd_parcelas, parcela_inicial,
        competencia_compra, politica_residuo, valor_amortizado_anterior_centavos,
        usuario_id, meio_pagamento_id, idempotency_key)
     VALUES ($1, 'VALOR_PARCELA', $2, $3, $4, $5, 'PRIMEIRAS', $6, $7, $8, $1)
     RETURNING id`,
    [
      descricao,
      total * centavos,
      total,
      numero,
      `${mes}-01`,
      (numero - 1) * centavos,
      base.usuarioId,
      meioId,
    ],
  );
  await inserir({ descricao, mes, dia: 5, centavos, meioId, compraId: rows[0]?.id, numero });
}

async function abrir(page: Page, caminho: string): Promise<void> {
  await page.goto(caminho);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
}

function cartao(page: Page): Locator {
  return page.locator("#cartao-de-filtros");
}

function abreFiltros(page: Page): Locator {
  return cartao(page).getByRole("button", { name: /^Filtros/ });
}

function painel(page: Page): Locator {
  return page.getByRole("dialog", { name: "Filtros" });
}

function linha(page: Page, descricao: string): Locator {
  return page.getByRole("row", { name: new RegExp(`^${descricao}`) });
}

/** A linha de resumo dos fixos, que leva a Todo mês (FTM-02). */
function resumoDosFixos(page: Page): Locator {
  return page.getByRole("list", { name: "Em Todo mês" }).getByRole("link", { name: /^Fixos / });
}

async function caixa(alvo: Locator) {
  const medida = await alvo.boundingBox();
  if (medida === null) {
    throw new Error("o elemento não foi desenhado");
  }
  return { ...medida, direita: medida.x + medida.width, fim: medida.y + medida.height };
}

async function transbordo(page: Page): Promise<number> {
  return page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
}

/** Atrasa as navegações internas, e conta quantas saíram. */
async function atrasar(page: Page): Promise<{ readonly pedidos: string[] }> {
  const pedidos: string[] = [];
  await page.route(/_rsc=/, async (rota) => {
    pedidos.push(rota.request().url());
    await new Promise((resolver) => setTimeout(resolver, 1200));
    await rota.continue();
  });
  return { pedidos };
}

/** Os campos com texto menor que 16 px, à vista ou não. */
async function camposPequenos(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    [...document.querySelectorAll("input, select, textarea")]
      .filter(
        (campo) => !["checkbox", "radio", "hidden"].includes(campo.getAttribute("type") ?? ""),
      )
      .filter((campo) => Number.parseFloat(getComputedStyle(campo).fontSize) < 16)
      .map((campo) => campo.outerHTML.slice(0, 120)),
  );
}

/* ---------- CEL-01 ---------- */

test.describe("no toque, em 390 px", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

  test("todo campo do app tem texto de 16 px ou mais, e a página se deixa ampliar (CEL-01, ACs 1, 2 e 4)", async ({
    page,
  }) => {
    for (const caminho of [
      "/",
      `/${MARCO}`,
      `/${MARCO}/fixos`,
      `/${MARCO}/simular`,
      `/${MARCO}/cadastros/categorias`,
      `/${MARCO}/cadastros/meios-de-pagamento`,
    ]) {
      await abrir(page, caminho);
      expect(await camposPequenos(page), caminho).toEqual([]);
    }

    await abrir(page, `/${MARCO}/lancamentos`);
    /* Os campos que só existem depois de um toque: o valor na linha e o painel. */
    await linha(page, "Item 2")
      .getByRole("button", { name: /editar o valor/ })
      .tap();
    await expect(page.getByLabel("Valor de Item 2")).toBeVisible();
    expect(await camposPequenos(page), "lista com o valor aberto").toEqual([]);
    await abreFiltros(page).tap();
    await expect(painel(page).getByRole("combobox")).toHaveCount(4);
    expect(await camposPequenos(page), "painel de filtros").toEqual([]);

    const viewport = await page.locator('meta[name="viewport"]').getAttribute("content");
    expect(viewport).not.toMatch(/user-scalable|maximum-scale/);
  });
});

test.describe("no toque, em 1.280 px", () => {
  test.use({ hasTouch: true, viewport: { width: 1280, height: 900 } });

  test("o tablet também tem campos de 16 px (CEL-01, AC 1)", async ({ page }) => {
    await abrir(page, `/${MARCO}/lancamentos`);
    expect(await page.evaluate(() => matchMedia("(pointer: coarse)").matches)).toBe(true);
    expect(await camposPequenos(page)).toEqual([]);
  });
});

test("com mouse, 767 px tem campos de 16 px e 768 px mantém os de antes (CEL-01, ACs 2 e 3)", async ({
  page,
}) => {
  await page.setViewportSize({ width: 767, height: 900 });
  await abrir(page, `/${MARCO}/lancamentos`);
  expect(await page.evaluate(() => matchMedia("(pointer: fine)").matches)).toBe(true);
  expect(await camposPequenos(page)).toEqual([]);

  await page.setViewportSize({ width: 768, height: 900 });
  await expect(cartao(page).getByLabel("Buscar por descrição")).toHaveCSS("font-size", "15px");
  await expect(page.getByLabel("Categoria de Item 2")).toHaveCSS("font-size", "13px");
});

/* ---------- CEL-02 ---------- */

test.describe("filtros, em 390 px", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("busca e Filtros na mesma linha, seletores só no painel, categorias numa faixa que desliza (CEL-02, ACs 1 e 2)", async ({
    page,
  }) => {
    await abrir(page, `/${MARCO}/lancamentos`);
    const busca = await caixa(cartao(page).getByLabel("Buscar por descrição"));
    const botao = await caixa(abreFiltros(page));
    expect(Math.abs(busca.y - botao.y)).toBeLessThan(1);
    expect(botao.x).toBeGreaterThan(busca.direita);
    expect(botao.height).toBeGreaterThanOrEqual(44);
    await expect(cartao(page).getByRole("combobox")).toHaveCount(0);

    const faixa = cartao(page).getByRole("list", { name: "Categoria" });
    const alturas = await faixa
      .locator("button")
      .evaluateAll((botoes) => botoes.map((b) => Math.round(b.getBoundingClientRect().top)));
    expect(alturas.length).toBeGreaterThanOrEqual(6);
    expect(new Set(alturas).size).toBe(1);
    expect(await faixa.evaluate((ul) => ul.scrollWidth - ul.clientWidth)).toBeGreaterThan(0);
    expect(await transbordo(page)).toBe(0);
  });

  test("o chip da categoria escolhida está à vista ao abrir por link (CEL-02, AC 3)", async ({
    page,
  }) => {
    const { rows } = await pool.query<{ id: string }>(
      "SELECT id FROM categoria WHERE nome = 'Categoria Cinco'",
    );
    await abrir(page, `/${MARCO}/lancamentos?categoriaId=${rows[0]?.id}`);
    const ativo = cartao(page).locator("button[aria-pressed='true']");
    await expect(ativo).toContainText("Categoria Cinco");
    await expect(ativo).toBeInViewport({ ratio: 1 });
  });

  test("o painel filtra na hora, conta, limpa só o que é dele e devolve o foco (CEL-02, ACs 4, 5, 7, 8 e 9)", async ({
    page,
  }) => {
    await abrir(page, `/${MARCO}/lancamentos?busca=Item`);
    await expect(abreFiltros(page)).toHaveAccessibleName("Filtros");
    await abreFiltros(page).click();
    const medida = await caixa(painel(page));
    await expect.poll(async () => (await caixa(painel(page))).fim).toBeCloseTo(844, 0);
    expect(medida.width).toBe(390);
    await expect(painel(page).getByRole("button", { name: "Ver 5 lançamentos" })).toBeVisible();

    await painel(page).getByLabel("Meio de pagamento").selectOption(base.cartaoId);
    await expect(painel(page).getByRole("button", { name: "Ver 0 lançamentos" })).toBeVisible();
    await painel(page).getByLabel("Meio de pagamento").selectOption(base.contaId);
    await expect(painel(page).getByRole("button", { name: "Ver 5 lançamentos" })).toBeVisible();
    await painel(page).getByLabel("Situação").selectOption("PENDENTE");
    await expect(page).toHaveURL(/busca=Item&meioPagamentoId=.+&situacao=PENDENTE/);
    await expect(painel(page)).toBeVisible();

    await painel(page).getByRole("button", { name: "Ver 5 lançamentos" }).click();
    await expect(painel(page)).toHaveCount(0);
    await expect(abreFiltros(page)).toHaveAccessibleName("Filtros 2 ativos");
    await expect(abreFiltros(page)).toBeFocused();
    await expect(page.getByRole("row", { name: /^Item/ })).toHaveCount(5);

    await abreFiltros(page).click();
    await painel(page).getByRole("button", { name: "Limpar" }).click();
    await expect(page).toHaveURL(/\?busca=Item$/);
    await expect(painel(page).getByLabel("Situação")).toHaveValue("");
    await page.keyboard.press("Escape");
    await expect(painel(page)).toHaveCount(0);
    await expect(abreFiltros(page)).toBeFocused();
    await expect(abreFiltros(page)).toHaveAccessibleName("Filtros");
  });

  test("dois filtros escolhidos antes de a lista responder valem os dois (CEL-02, AC 6)", async ({
    page,
  }) => {
    await abrir(page, `/${MARCO}/lancamentos`);
    await abreFiltros(page).click();
    await atrasar(page);
    await painel(page).getByLabel("Meio de pagamento").selectOption(base.contaId);
    await expect(painel(page).getByLabel("Meio de pagamento")).toHaveValue(base.contaId);
    await painel(page).getByLabel("Situação").selectOption("PENDENTE");
    /* Ainda sem resposta: o painel mostra a escolha, e a URL é a de antes. */
    expect(page.url()).not.toContain("situacao");
    await expect(cartao(page).getByRole("status", { includeHidden: true })).toHaveText(
      "7 lançamentos. Total R$ 500,00",
    );
    await expect(painel(page).getByLabel("Meio de pagamento")).toHaveValue(base.contaId);
    await expect(painel(page).getByLabel("Situação")).toHaveValue("PENDENTE");
    /* E não promete a contagem de antes para os filtros novos. */
    await expect(painel(page).getByRole("button", { name: "Ver lançamentos" })).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`meioPagamentoId=${base.contaId}&situacao=PENDENTE`));
    await expect(painel(page).getByRole("button", { name: "Ver 6 lançamentos" })).toBeVisible();
  });

  test('o "Filtros" da barra compacta abre o mesmo painel sem sair do lugar (CEL-02, AC 10)', async ({
    page,
  }) => {
    await abrir(page, `/${MARCO}/lancamentos`);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const barra = page.getByRole("search", { name: "Busca e filtros ativos" });
    const antes = await page.evaluate(() => window.scrollY);
    await barra.getByRole("button", { name: "Filtros" }).click();
    await expect(painel(page)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(barra.getByRole("button", { name: "Filtros" })).toBeFocused();
    expect(await page.evaluate(() => window.scrollY)).toBe(antes);
  });

  test("o foco não se perde quando o filtro tira da tela o botão que abriu o painel (CEL-02, AC 7)", async ({
    page,
  }) => {
    await abrir(page, `/${MARCO}/lancamentos`);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const barra = page.getByRole("search", { name: "Busca e filtros ativos" });
    await barra.getByRole("button", { name: "Filtros" }).click();
    await painel(page).getByLabel("Meio de pagamento").selectOption(base.cartaoId);
    await painel(page).getByRole("button", { name: "Ver 1 lançamento" }).click();
    await expect(barra).toHaveCount(0);
    await expect(abreFiltros(page)).toBeFocused();
  });

  test("um termo buscado navega uma vez só, mesmo com a lista demorando (CEL-02, AC 6)", async ({
    page,
  }) => {
    await abrir(page, `/${MARCO}/lancamentos`);
    await page.waitForLoadState("networkidle");
    const { pedidos } = await atrasar(page);
    await cartao(page).getByLabel("Buscar por descrição").fill("Compra");
    await expect(page).toHaveURL(/\?busca=Compra$/);
    await expect(cartao(page).getByRole("status")).toContainText("1 lançamento ");
    expect(pedidos.filter((url) => url.includes("busca=Compra"))).toHaveLength(1);
  });

  test("buscar logo depois de escolher a categoria mantém a categoria (CEL-02, AC 6)", async ({
    page,
  }) => {
    await abrir(page, `/${MARCO}/lancamentos`);
    await atrasar(page);
    await cartao(page)
      .getByRole("button", { name: /^Categoria Dois/ })
      .click();
    await cartao(page).getByLabel("Buscar por descrição").fill("Item");
    await expect(page).toHaveURL(/categoriaId=.+&busca=Item$/);
    await expect(page.getByRole("row", { name: /^Item/ })).toHaveCount(1);
  });

  test("o filtro tirado na barra não volta com o escolhido no painel em seguida (Edge Case)", async ({
    page,
  }) => {
    await abrir(page, `/${MARCO}/lancamentos?situacao=PENDENTE`);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const barra = page.getByRole("search", { name: "Busca e filtros ativos" });
    await expect(barra).toBeVisible();
    await atrasar(page);
    await barra.getByRole("button", { name: "Tirar o filtro Pendente" }).click();
    await barra.getByRole("button", { name: "Filtros" }).click();
    /* Sem repetir a leitura: esperar a lista responder esconderia o defeito. */
    expect(await painel(page).getByLabel("Situação").inputValue()).toBe("");
    await painel(page).getByLabel("Meio de pagamento").selectOption(base.contaId);
    await expect(page).toHaveURL(new RegExp(`\\?meioPagamentoId=${base.contaId}$`));
  });

  test('"Limpar" mantém a ordem escolhida (CEL-02, AC 9)', async ({ page }) => {
    await abrir(page, `/${MARCO}/lancamentos?situacao=PENDENTE`);
    await abreFiltros(page).click();
    await painel(page).getByLabel("Ordenar por").selectOption("NOME");
    await painel(page).getByRole("button", { name: "Limpar" }).click();
    await expect(page).toHaveURL(/\/lancamentos\??$/);
    await expect(painel(page).getByLabel("Ordenar por")).toHaveValue("NOME");
    await page.reload();
    await abreFiltros(page).click();
    await expect(painel(page).getByLabel("Ordenar por")).toHaveValue("NOME");
  });

  test("com movimento reduzido, o painel já aparece no lugar (Edge Case)", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await abrir(page, `/${MARCO}/lancamentos`);
    await abreFiltros(page).click();
    const duracao = await painel(page).evaluate((d) => getComputedStyle(d).transitionDuration);
    expect(Number.parseFloat(duracao)).toBeLessThan(0.001);
  });

  test("virar o celular com o painel aberto não perde os seletores (Edge Case)", async ({
    page,
  }) => {
    await abrir(page, `/${MARCO}/lancamentos`);
    await abreFiltros(page).click();
    await page.setViewportSize({ width: 844, height: 390 });
    await expect(painel(page).getByRole("combobox")).toHaveCount(4);
    await page.keyboard.press("Escape");
    await expect(cartao(page).getByRole("combobox")).toHaveCount(4);
    /* "Filtros" não existe nesta largura: o foco vai para a busca. */
    await expect(cartao(page).getByLabel("Buscar por descrição")).toBeFocused();
  });
});

test("em 767 px, os seletores ainda ficam no painel, com o botão à vista (CEL-02, AC 1)", async ({
  page,
}) => {
  await page.setViewportSize({ width: 767, height: 900 });
  await abrir(page, `/${MARCO}/lancamentos`);
  await expect(cartao(page).getByRole("combobox")).toHaveCount(0);
  await expect(abreFiltros(page)).toBeVisible();
});

test("em 360 px, o primeiro lançamento inteiro cabe nos primeiros 640 px (CEL-02, AC 11)", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await abrir(page, `/${PASSADO}/lancamentos`);
  /* O primeiro lançamento é o do cartão, de nome comprido, abaixo da linha
     de resumo dos fixos (FTM-02). */
  const resumo = await caixa(resumoDosFixos(page));
  const primeiro = await caixa(linha(page, COMPRIDO));
  expect(resumo.fim).toBeLessThanOrEqual(primeiro.y);
  expect(primeiro.fim).toBeLessThanOrEqual(640);
});

test("em 768 px, os quatro seletores continuam no cartão, sem o botão Filtros (CEL-02, AC 12)", async ({
  page,
}) => {
  await page.setViewportSize({ width: 768, height: 900 });
  await abrir(page, `/${MARCO}/lancamentos`);
  await expect(cartao(page).getByRole("combobox")).toHaveCount(4);
  await expect(abreFiltros(page)).toHaveCount(0);
});

/* ---------- CEL-03 ---------- */

/** As células de uma linha, na ordem do DOM do bloco do Cartão. */
async function celulas(page: Page, descricao: string) {
  const [nome, categoria, noCartao, data, situacao, valor] = await linha(page, descricao)
    .locator("td")
    .evaluateAll((tds) =>
      tds.map((td) => {
        const { left, right, top, bottom } = td.getBoundingClientRect();
        return { left, right, top, bottom };
      }),
    );
  if (!nome || !categoria || !noCartao || !data || !situacao || !valor) {
    throw new Error("a linha não tem as seis células");
  }
  return { nome, categoria, noCartao, data, situacao, valor };
}

for (const largura of [360, 390]) {
  test(`em ${largura} px, três linhas por lançamento, valores na mesma margem, sem caixa e sem rolagem (CEL-03, ACs 1, 2, 3 e 6)`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: largura, height: 844 });
    for (const [mes, descricao] of [
      [MARCO, "Compra A"],
      [PASSADO, COMPRIDO],
    ] as const) {
      await abrir(page, `/${mes}/lancamentos`);
      const c = await celulas(page, descricao);
      expect(c.valor.top).toBeLessThan(c.nome.bottom);
      expect(c.valor.left).toBeGreaterThanOrEqual(c.nome.right);
      expect(c.data.top).toBeGreaterThanOrEqual(c.nome.bottom - 1);
      expect(Math.abs(c.data.top - c.noCartao.top)).toBeLessThan(6);
      expect(c.noCartao.left).toBeGreaterThanOrEqual(c.data.right);
      expect(c.categoria.top).toBeGreaterThanOrEqual(c.data.bottom - 1);
      expect(c.situacao.top).toBeLessThan(c.categoria.bottom);
      expect(c.situacao.left).toBeGreaterThanOrEqual(c.categoria.right);
      expect(await transbordo(page)).toBe(0);
    }

    await abrir(page, `/${MARCO}/lancamentos`);
    const direitas = await page
      .locator("tbody tr td:last-child")
      .evaluateAll((tds) => tds.map((td) => Math.round(td.getBoundingClientRect().right)));
    /* Compra A e os cinco itens: o fixo não tem linha (FTM-01, AC 1). */
    expect(direitas).toHaveLength(6);
    expect(new Set(direitas)).toEqual(new Set([largura - 16]));

    const borda = await linha(page, "Item 3").evaluate((tr) => {
      const { borderTopWidth, borderBottomWidth, borderLeftWidth } = getComputedStyle(tr);
      return [borderTopWidth, borderBottomWidth, borderLeftWidth];
    });
    expect(borda).toEqual(["0px", "1px", "0px"]);
  });

  test(`em ${largura} px, o campo do valor aberto cabe na tela e não cobre nada (CEL-03, AC 6)`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: largura, height: 844 });
    await abrir(page, `/${PASSADO}/lancamentos`);
    await linha(page, COMPRIDO)
      .getByRole("button", { name: /editar o valor/ })
      .click();
    await expect(page.getByLabel(`Valor de ${COMPRIDO}`)).toBeFocused();
    const c = await celulas(page, COMPRIDO);
    expect(c.valor.top).toBeGreaterThanOrEqual(c.nome.bottom - 1);
    expect(c.data.top).toBeGreaterThanOrEqual(c.valor.bottom - 1);
    expect(await transbordo(page)).toBe(0);
  });

  test(`em ${largura} px, o campo do valor não espreme o nome do avulso (CEL-03, AC 6)`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: largura, height: 844 });
    await abrir(page, `/${PASSADO}/lancamentos`);
    await linha(page, "Item B")
      .getByRole("button", { name: /editar o valor/ })
      .click();
    await expect(page.getByLabel("Valor de Item B")).toBeFocused();
    const nome = await caixa(linha(page, "Item B").getByRole("cell").first());
    expect(nome.width).toBeGreaterThan(largura - 40);
  });

  /* As duas medidas da nota "previsto" e "confirmado · previa" (CEL-03, AC 6)
     saíram com a linha do fixo (FTM-01). No lugar dela há a linha de resumo. */
  test(`em ${largura} px, a linha de resumo dos fixos cabe numa linha de texto, sem rolagem, e leva a Todo mês (FTM-02, ACs 1, 3 e 10)`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: largura, height: 844 });
    await abrir(page, `/${PASSADO}/lancamentos`);
    const resumo = resumoDosFixos(page);
    await expect(resumo).toContainText("1 · R$ 200,00 · 1 a pagar");
    expect((await caixa(resumo)).height).toBeGreaterThanOrEqual(44);
    /* O texto do resumo não quebra: uma linha de 14 px tem até 24 px. */
    expect((await caixa(resumo.getByText("1 · R$ 200,00 · 1 a pagar"))).height).toBeLessThanOrEqual(
      24,
    );
    expect((await caixa(resumo.getByText("ver em Todo mês"))).direita).toBeLessThanOrEqual(
      largura - 15,
    );
    expect(await transbordo(page)).toBe(0);

    await resumo.click();
    await expect(page).toHaveURL(new RegExp(`/${PASSADO}/fixos#secao-saidas$`));
    await expect(page.getByRole("heading", { level: 1, name: "Todo mês" })).toBeVisible();
  });
}

test.describe("a linha, em 390 px", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

  test("mede até 112 px, com alvos de 44 px (CEL-03, ACs 4 e 5)", async ({ page }) => {
    await abrir(page, `/${MARCO}/lancamentos`);
    for (const nome of ["Compra A", "Item 2"]) {
      expect((await caixa(linha(page, nome))).height, nome).toBeLessThanOrEqual(112);
    }
    const item = linha(page, "Item 2");
    await item.scrollIntoViewIfNeeded();
    for (const alvo of [
      item.getByRole("combobox"),
      item.getByRole("button", { name: /^Previsto/ }),
      item.getByRole("button", { name: /^Mais ações/ }),
    ]) {
      expect((await caixa(alvo)).height).toBeGreaterThanOrEqual(44);
    }
    expect((await caixa(resumoDosFixos(page))).height).toBeGreaterThanOrEqual(44);
    /* O valor recebe o toque numa área maior que o texto: 21 px para cima e
       para baixo do centro dele ainda é ele, no avulso e na parcela. */
    for (const [nome, acao] of [
      ["Item 2", /editar o valor/],
      ["Compra A", /editar o valor/],
    ] as const) {
      const valor = linha(page, nome).getByRole("button", { name: acao });
      await valor.scrollIntoViewIfNeeded();
      const areaDeToque = await valor.evaluate((botao) => {
        botao.scrollIntoView({ block: "center" });
        const { left, width, top, height } = botao.getBoundingClientRect();
        const [x, y] = [left + width / 2, top + height / 2];
        return [-22, 22].map((d) => botao.contains(document.elementFromPoint(x, y + d)));
      });
      expect(areaDeToque, nome).toEqual([true, true]);
    }
  });

  test("o resumo do bloco fica embaixo do título, alinhado com o texto (CEL-03, AC 7)", async ({
    page,
  }) => {
    await abrir(page, `/${MARCO}/lancamentos`);
    for (const [titulo, resumo] of [
      ["Gastos do Mês", "5 · R$ 250,00 · 5 a pagar"],
      ["Cartão de Crédito", "1 · R$ 50,00 · 1 a pagar"],
    ] as const) {
      const bloco = page.getByRole("region", { name: titulo });
      const inicioDoTexto = await bloco.getByRole("button", { name: titulo }).evaluate((botao) => {
        const alcance = document.createRange();
        alcance.selectNodeContents(botao.lastChild as Node);
        const { left, bottom } = alcance.getBoundingClientRect();
        return { left, bottom };
      });
      const texto = bloco.getByText(resumo, { exact: true });
      const linhaDoResumo = await texto.evaluate((span) => {
        const alcance = document.createRange();
        alcance.selectNodeContents(span);
        const { left, top } = alcance.getBoundingClientRect();
        return { left, top };
      });
      expect(Math.abs(linhaDoResumo.left - inicioDoTexto.left), titulo).toBeLessThanOrEqual(1.5);
      expect(linhaDoResumo.top, titulo).toBeGreaterThanOrEqual(inicioDoTexto.bottom - 1);
    }
  });

  test('"+ Novo" na linha do título, com o nome inteiro para leitor de tela (CEL-03, AC 8)', async ({
    page,
  }) => {
    await abrir(page, `/${MARCO}/lancamentos`);
    const botao = page.getByRole("button", { name: "+ Novo lançamento", exact: true });
    await expect(botao.getByText("+ Novo", { exact: true })).toBeVisible();
    const titulo = await caixa(page.getByRole("heading", { level: 1 }));
    const doBotao = await caixa(botao);
    expect(doBotao.y).toBeLessThan(titulo.fim);
    expect(doBotao.fim).toBeGreaterThan(titulo.y);
    expect(doBotao.height).toBeGreaterThanOrEqual(44);
    await botao.tap();
    await expect(page.getByRole("dialog", { name: "Novo lançamento" })).toBeVisible();
  });
});

test("em 768 px, a lista continua sendo tabela (CEL-03, AC 9)", async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 900 });
  await abrir(page, `/${MARCO}/lancamentos`);
  await expect(linha(page, "Item 2")).toHaveCSS("display", "table-row");
  await expect(
    page.getByRole("region", { name: "Gastos do Mês" }).getByRole("columnheader"),
  ).toHaveText(["Descrição", "Categoria", "Data", "Situação", "Valor"]);
  const botao = page.getByRole("button", { name: "+ Novo lançamento" });
  await expect(botao.getByText("+ Novo", { exact: true })).toBeHidden();
  const texto = await caixa(botao.getByText("+ Novo lançamento", { exact: true }));
  expect(texto.width).toBeGreaterThan(100);
});

/* ---------- CEL-04 ---------- */

for (const largura of [390, 1280]) {
  test(`em ${largura} px, a busca deixa só os blocos e o resumo com resultado, e limpar traz tudo de volta (CEL-04; FTM-01, ACs 2, 4 e 5; FTM-02, ACs 4, 5 e 9)`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const blocos = page.locator("section[aria-labelledby^='bloco-'] h3");
    await abrir(page, `/${MARCO}/lancamentos`);
    /* Sem entrada avulsa no mês, o bloco dela não aparece; o fixo é resumo. */
    await expect(blocos).toHaveText(["Cartão de Crédito", "Gastos do Mês"]);
    await expect(resumoDosFixos(page)).toContainText("1 · R$ 200,00 · 1 a pagar");

    await cartao(page).getByLabel("Buscar por descrição").fill("Compra A");
    await expect(blocos).toHaveText(["Cartão de Crédito"]);
    await expect(resumoDosFixos(page)).toHaveCount(0);

    /* Só o fixo corresponde: nenhum bloco, o resumo com ele, e nada de
       "nenhum resultado". */
    await cartao(page).getByLabel("Buscar por descrição").fill("Fixo A");
    await expect(blocos).toHaveCount(0);
    await expect(resumoDosFixos(page)).toContainText("1 · R$ 200,00 · 1 a pagar");
    await expect(page.getByText(/^Nenhum lançamento corresponde aos filtros/)).toHaveCount(0);

    await cartao(page).getByLabel("Buscar por descrição").fill("não existe");
    await expect(page.getByText(/^Nenhum lançamento corresponde aos filtros/)).toBeVisible();
    await expect(blocos).toHaveCount(0);
    await expect(resumoDosFixos(page)).toHaveCount(0);

    await cartao(page).getByRole("button", { name: "Limpar filtros" }).click();
    await expect(blocos).toHaveCount(2);
    await expect(resumoDosFixos(page)).toBeVisible();
  });
}
