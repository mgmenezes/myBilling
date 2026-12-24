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
 * **A lista de Lançamentos enxuta, de ponta a ponta** (LST-01 a LST-05).
 *
 * Os chips recebem da página os totais de `resumoPorCategoria`, o cookie dos
 * blocos é lido no servidor e a tabela do Cartão depende da largura que o
 * navegador calcula: nenhuma dessas três coisas existe no jsdom. Aqui elas são
 * conferidas pela tela, com os números da Visão geral e o retângulo desenhado
 * (lições L-001 e L-014).
 *
 * **O mês é semeado uma vez.** Os percursos só leem e navegam: filtro e bloco
 * recolhido vivem na URL e no cookie de cada contexto, e nenhum percurso grava
 * no banco. Dez itens iguais entram pelo banco, porque dez cadastros pelo
 * formulário custariam um minuto; os gastos e a compra entram pela interface,
 * como nos outros e2e. Até FTM-01 esses dez eram gastos fixos: o fixo deixou
 * de ter linha em Lançamentos, e o que este arquivo precisa é de uma lista
 * comprida.
 *
 * Os valores são escolhidos pela conta, um total diferente por categoria, para
 * que a ordem dos chips seja uma só. Nomes genéricos (AD-009).
 */

const EMAIL_PERMITIDO = "pessoa-a@example.com";
const MARCO = "2026-03";
const NOME_LONGO = "Categoria Nove de nome comprido que não cabe";

/** Dez itens de R$ 20,00 em Categoria Um: R$ 200,00, o maior total do mês. */
const ITENS = 10;

/** Os gastos avulsos, um por categoria, do maior para o menor total. */
const GASTOS: ReadonlyArray<{
  readonly descricao: string;
  readonly valor: string;
  readonly categoria?: string;
  readonly meio: "Conta Corrente" | "Cartão Roxo";
}> = [
  { descricao: "Gasto C", valor: "70,00", categoria: "Categoria Três", meio: "Conta Corrente" },
  { descricao: "Gasto D", valor: "60,00", categoria: "Categoria Quatro", meio: "Conta Corrente" },
  { descricao: "Gasto E", valor: "50,00", categoria: "Categoria Cinco", meio: "Conta Corrente" },
  { descricao: "Gasto F", valor: "40,00", categoria: "Categoria Seis", meio: "Conta Corrente" },
  { descricao: "Gasto G", valor: "30,00", categoria: "Categoria Sete", meio: "Conta Corrente" },
  { descricao: "Gasto H", valor: "20,00", categoria: "Categoria Oito", meio: "Conta Corrente" },
  { descricao: "Gasto I", valor: "10,00", meio: "Conta Corrente" },
  /* No Cartão, com o nome longo escolhido: é a linha que mais alarga a tabela. */
  { descricao: "Gasto J", valor: "5,00", categoria: NOME_LONGO, meio: "Cartão Roxo" },
];

/** Os chips na ordem do maior gasto: os seis primeiros aparecem sem "+N". */
const SEIS_PRIMEIROS = [
  "Categoria Um · R$ 200,00",
  "Categoria Dois · R$ 150,00",
  "Categoria Três · R$ 70,00",
  "Categoria Quatro · R$ 60,00",
  "Categoria Cinco · R$ 50,00",
  "Categoria Seis · R$ 40,00",
];
/** O resumo de "Gastos do Mês": dezessete linhas, R$ 480,00. */
const RESUMO_DOS_GASTOS = "17 · R$ 480,00 · 10 a pagar";

const OS_OUTROS = [
  "Categoria Sete · R$ 30,00",
  "Categoria Oito · R$ 20,00",
  "Sem categoria · R$ 10,00",
  `${NOME_LONGO} · R$ 5,00`,
];

let pool: Pool;
let base: CadastroBase;

test.describe.configure({ mode: "serial" });

test.beforeAll(async ({ browser }, testInfo) => {
  pool = criarPoolDeTeste();
  await recriarBancoDeTeste(pool);
  await limparDados(pool);
  base = await semearCadastroBase(pool);
  for (const nome of [
    "Categoria Dois",
    "Categoria Três",
    "Categoria Quatro",
    "Categoria Cinco",
    "Categoria Seis",
    "Categoria Sete",
    "Categoria Oito",
    NOME_LONGO,
  ]) {
    await pool.query("INSERT INTO categoria (nome) VALUES ($1)", [nome]);
  }
  await semearItens();
  await semearPelaInterface(browser, testInfo.project.use.baseURL);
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

/** Dez gastos de março, em Conta Corrente e não pagos: entram em "Gastos do Mês". */
async function semearItens(): Promise<void> {
  for (let n = 1; n <= ITENS; n += 1) {
    await pool.query(
      `INSERT INTO movimento (natureza, origem, descricao, competencia, data_evento, valor_centavos,
         categoria_id, usuario_id, meio_pagamento_id)
       VALUES ('DESPESA', 'AVULSO', $1, $2, $3, 2000, $4, $5, $6)`,
      [
        `Item ${String(n).padStart(2, "0")}`,
        `${MARCO}-01`,
        `${MARCO}-10`,
        base.categoriaId,
        base.usuarioId,
        base.contaId,
      ],
    );
  }
}

async function semearPelaInterface(browser: Browser, baseURL: string | undefined): Promise<void> {
  const contexto = await browser.newContext({ baseURL });
  const page = await contexto.newPage();
  await entrar(page, EMAIL_PERMITIDO);
  await page.goto(`/${MARCO}/lancamentos`);
  await cadastrarCompra(page);
  for (const gasto of GASTOS) {
    await cadastrarAvulso(page, gasto);
  }
  await contexto.close();
}

/** "Compra B": quatro parcelas de R$ 150,00, a primeira deste mês sendo a 2ª. */
async function cadastrarCompra(page: Page): Promise<void> {
  await page.getByRole("button", { name: "+ Novo lançamento" }).click();
  const dialogo = page.getByRole("dialog");
  await dialogo.getByRole("tab", { name: "Parcelado" }).click();
  /* Escopo obrigatório: as duas abas ficam montadas, com campos homônimos. */
  const form = dialogo.getByRole("form", { name: "Nova compra" });
  await form.getByLabel("Descrição", { exact: true }).fill("Compra B");
  await form.getByRole("radio", { name: "Valor da parcela" }).check();
  await form.getByLabel("Valor da parcela (R$)").fill("150,00");
  await form.getByLabel("Quantidade de parcelas").fill("4");
  await form.getByLabel("Já estou na parcela").fill("2");
  await form.getByLabel("Categoria", { exact: true }).selectOption({ label: "Categoria Dois" });
  await form.getByRole("button", { name: "Cadastrar compra" }).click();
  await expect(form.getByRole("status")).toContainText("Compra B");
  await page.keyboard.press("Escape");
}

async function cadastrarAvulso(page: Page, dados: (typeof GASTOS)[number]): Promise<void> {
  await page.getByRole("button", { name: "+ Novo lançamento" }).click();
  const dialogo = page.getByRole("dialog");
  await dialogo.getByRole("tab", { name: "Avulso" }).click();
  const form = dialogo.getByRole("form", { name: "Lançamento avulso" });
  await form.getByLabel("Descrição").fill(dados.descricao);
  await form.getByLabel("Valor (R$)").fill(dados.valor);
  await form.getByLabel("Meio de pagamento").selectOption({ label: dados.meio });
  /* Sempre escolhida: o formulário guarda a do cadastro anterior. */
  await form
    .getByLabel("Categoria", { exact: true })
    .selectOption({ label: dados.categoria ?? "Sem categoria" });
  await form.getByRole("button", { name: "Cadastrar lançamento" }).click();
  await expect(form.getByRole("status")).toContainText(dados.descricao);
  await page.keyboard.press("Escape");
}

/** O cartão de filtros. A barra compacta também é `search`, com outro nome. */
function cartaoDeFiltros(page: Page): Locator {
  return page.locator("#cartao-de-filtros");
}

function barraCompacta(page: Page): Locator {
  return page.getByRole("search", { name: "Busca e filtros ativos" });
}

/** Os chips de categoria, sem o "+N": só eles têm `aria-pressed`. */
function chips(page: Page): Locator {
  return cartaoDeFiltros(page)
    .getByRole("list", { name: "Categoria" })
    .locator("button[aria-pressed]");
}

function chip(page: Page, nome: string): Locator {
  return cartaoDeFiltros(page).getByRole("button", { name: nome, exact: true });
}

/**
 * A folga desenhada, em px, entre o fim do glifo "·" e o começo do total, em
 * cada chip. O `textContent` e o nome acessível dizem "Nome · R$ X" mesmo
 * quando o flex apara o espaço depois do "·" e cola o total nele; só o
 * retângulo do glifo, tirado de um `Range` sobre o nó de texto, mostra o que a
 * pessoa lê (LST-01, AC 1).
 */
async function folgasDepoisDoPonto(page: Page): Promise<number[]> {
  return chips(page).evaluateAll((botoes) =>
    botoes.map((botao) => {
      const total = botao.querySelector(".tabular");
      const textos = document.createTreeWalker(botao, NodeFilter.SHOW_TEXT);
      for (let no = textos.nextNode(); no !== null; no = textos.nextNode()) {
        const posicao = no.textContent?.indexOf("·") ?? -1;
        if (posicao >= 0 && total !== null) {
          const ponto = document.createRange();
          ponto.setStart(no, posicao);
          ponto.setEnd(no, posicao + 1);
          return total.getBoundingClientRect().left - ponto.getBoundingClientRect().right;
        }
      }
      return Number.NaN;
    }),
  );
}

function linha(page: Page, descricao: string): Locator {
  return page.getByRole("row", { name: new RegExp(descricao) });
}

async function rolarAteOFim(page: Page): Promise<void> {
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
}

async function transbordoHorizontal(page: Page): Promise<number> {
  return page.evaluate(() =>
    Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth),
  );
}

test("o chip filtra a lista e mostra o mesmo total da barra na Visão geral, com outro filtro ou sem (LST-01, ACs 1, 2 e 5)", async ({
  page,
}) => {
  await page.goto(`/${MARCO}/lancamentos`);

  /* Um chip por categoria com gasto, do maior para o menor, no cartão. */
  await expect(chips(page)).toHaveText(SEIS_PRIMEIROS);
  /* "Nome · R$ X" também na tela: um espaço visível entre o "·" e o total. */
  const folgas = await folgasDepoisDoPonto(page);
  expect(folgas).toHaveLength(SEIS_PRIMEIROS.length);
  folgas.forEach((folga, indice) => {
    expect(folga, `folga depois do "·" em "${SEIS_PRIMEIROS[indice]}"`).toBeGreaterThanOrEqual(2);
  });
  /* No lugar do select "Categoria" do cartão; o do diálogo de cadastro fica. */
  await expect(cartaoDeFiltros(page).getByRole("combobox", { name: "Categoria" })).toHaveCount(0);

  await chip(page, "Categoria Dois · R$ 150,00").click();
  await expect(page).toHaveURL(/categoriaId=/);
  await expect(chip(page, "Categoria Dois · R$ 150,00")).toHaveAttribute("aria-pressed", "true");
  await expect(linha(page, "Compra B")).toBeVisible();
  await expect(linha(page, "Item 01")).toHaveCount(0);
  await expect(linha(page, "Gasto C")).toHaveCount(0);

  /* O total do chip é o número da barra de Categoria Dois na Visão geral. */
  await page.goto(`/${MARCO}`);
  const grafico = page.getByRole("list", {
    name: "Gastos por categoria, ordenados do maior para o menor",
  });
  await expect(grafico.getByRole("link", { name: /^Categoria Dois / })).toContainText("R$ 150,00");

  /* Com a busca ativa, o total dos chips não muda, e o chip mantém a busca. */
  await page.goto(`/${MARCO}/lancamentos?busca=Gasto`);
  await expect(chips(page)).toHaveText(SEIS_PRIMEIROS);
  await expect(linha(page, "Compra B")).toHaveCount(0);
  await chip(page, "Categoria Quatro · R$ 60,00").click();
  await expect(page).toHaveURL(/busca=Gasto/);
  await expect(page).toHaveURL(/categoriaId=/);
  await expect(linha(page, "Gasto D")).toBeVisible();
  await expect(linha(page, "Gasto C")).toHaveCount(0);

  /* Tocar no chip ativo tira só a categoria. */
  await chip(page, "Categoria Quatro · R$ 60,00").click();
  await expect(page).not.toHaveURL(/categoriaId=/);
  await expect(page).toHaveURL(/busca=Gasto/);
  await expect(linha(page, "Gasto C")).toBeVisible();
});

test('"+4 categorias" revela as outras na mesma coleção, e Sem categoria lista só o gasto sem categoria (LST-01, ACs 3, 4 e 9)', async ({
  page,
}) => {
  await page.goto(`/${MARCO}/lancamentos`);

  const mais = cartaoDeFiltros(page).getByRole("button", { name: "+4 categorias" });
  await expect(mais).toHaveAttribute("aria-expanded", "false");
  await expect(chips(page)).toHaveCount(6);

  await mais.click();
  await expect(
    cartaoDeFiltros(page).getByRole("button", { name: "Mostrar menos" }),
  ).toHaveAttribute("aria-expanded", "true");
  await expect(chips(page)).toHaveText([...SEIS_PRIMEIROS, ...OS_OUTROS]);
  /* Revelar não é cortar: todos os chips inteiros dentro do cartão. */
  const caixaDoCartao = await cartaoDeFiltros(page).boundingBox();
  for (const caixa of await Promise.all(
    (await chips(page).all()).map((umChip) => umChip.boundingBox()),
  )) {
    expect(caixa).not.toBeNull();
    expect(caixa?.x ?? -1).toBeGreaterThanOrEqual(caixaDoCartao?.x ?? Number.POSITIVE_INFINITY);
    expect((caixa?.x ?? 0) + (caixa?.width ?? 0)).toBeLessThanOrEqual(
      (caixaDoCartao?.x ?? 0) + (caixaDoCartao?.width ?? 0),
    );
  }

  await chip(page, "Sem categoria · R$ 10,00").click();
  await expect(page).toHaveURL(/categoriaId=sem-categoria/);
  await expect(linha(page, "Gasto I")).toBeVisible();
  await expect(linha(page, "Gasto H")).toHaveCount(0);
  await expect(linha(page, "Item 01")).toHaveCount(0);
});

test("recolher Gastos do Mês e recarregar mantém o bloco recolhido, com o resumo, já no HTML do servidor (LST-02, ACs 1 a 4)", async ({
  page,
}) => {
  await page.goto(`/${MARCO}/lancamentos`);

  const gastos = page.getByRole("region", { name: "Gastos do Mês" });
  const botao = gastos.getByRole("button", { name: "Gastos do Mês" });
  /* Os dez itens de R$ 20,00 e os sete gastos em conta, de R$ 70,00 a
     R$ 10,00. Os dez não estão pagos: os de março já venceram, e vencido é a
     pagar. */
  await expect(gastos).toContainText(RESUMO_DOS_GASTOS);
  await expect(botao).toHaveAttribute("aria-expanded", "true");
  await expect(linha(page, "Item 01")).toBeVisible();

  await botao.click();
  await expect(botao).toHaveAttribute("aria-expanded", "false");
  await expect(linha(page, "Item 01")).toBeHidden();

  await page.reload();
  await expect(botao).toHaveAttribute("aria-expanded", "false");
  await expect(linha(page, "Item 01")).toBeHidden();
  await expect(gastos).toContainText(RESUMO_DOS_GASTOS);
  /* Os outros blocos continuam abertos. */
  await expect(linha(page, "Compra B")).toBeVisible();

  /* O servidor já manda o bloco fechado: ele não abre e fecha diante da pessoa. */
  const html = await (await page.request.get(`/${MARCO}/lancamentos`)).text();
  expect(html).toMatch(/<div id="linhas-avulsos" hidden="">/);
  expect(html).toMatch(/<div id="linhas-cartao">/);
});

test("rolar até o fim mostra a barra com o filtro ativo, o × tira o filtro e voltar ao topo esconde a barra (LST-03, ACs 1, 2 e 4)", async ({
  page,
}) => {
  /* Janela baixa: filtrada, a lista só mostra "Gastos do Mês", com os dez
     itens (CEL-04), e em 720 px a página inteira caberia sem o cartão sair da
     tela. */
  await page.setViewportSize({ width: 1280, height: 500 });
  await page.goto(`/${MARCO}/lancamentos`);
  await chip(page, "Categoria Um · R$ 200,00").click();
  await expect(page).toHaveURL(/categoriaId=/);
  await expect(linha(page, "Gasto C")).toHaveCount(0);

  /* Com o cartão na tela, nada de barra. */
  await expect(barraCompacta(page)).toHaveCount(0);

  await rolarAteOFim(page);
  const barra = barraCompacta(page);
  await expect(barra).toBeVisible();
  await expect(barra.getByLabel("Buscar por descrição")).toBeVisible();
  await expect(barra.getByRole("button", { name: "Filtros" })).toBeVisible();
  const tirar = barra.getByRole("button", { name: "Tirar o filtro Categoria Um" });
  await expect(tirar).toHaveText("Categoria Um ×");

  await tirar.click();
  await expect(page).not.toHaveURL(/categoriaId=/);
  await expect(linha(page, "Gasto C")).toHaveCount(1);

  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(barraCompacta(page)).toHaveCount(0);
});

test.describe("em 400 pixels", () => {
  test.use({ viewport: { width: 400, height: 900 } });

  test("a barra mostra dois filtros e +1, sem rolagem horizontal (LST-03, AC 7)", async ({
    page,
  }) => {
    await page.goto(
      `/${MARCO}/lancamentos?categoriaId=${base.categoriaId}&usuarioId=${base.usuarioId}&meioPagamentoId=${base.contaId}`,
    );
    await expect(linha(page, "Item 10")).toHaveCount(1);

    await rolarAteOFim(page);
    const barra = barraCompacta(page);
    await expect(barra).toBeVisible();
    await expect(
      barra.getByRole("button", { name: /^Tirar o filtro / }).filter({ visible: true }),
    ).toHaveCount(2);
    await expect(barra.getByText("+1", { exact: true })).toBeVisible();
    expect(await transbordoHorizontal(page)).toBe(0);
  });
});

/**
 * A coluna de conteúdo é a largura do cartão de filtros, que a ocupa inteira.
 * Nenhuma tabela da lista passar dela é o que o dono pediu (LST-05, AC 3), e
 * não só a do Cartão, onde ele viu o defeito: cada bloco tem a sua tabela.
 */
for (const largura of [1024, 1280, 1440]) {
  test.describe(`em ${largura} pixels`, () => {
    test.use({ viewport: { width: largura, height: 900 } });

    test("as tabelas terminam dentro da coluna de conteúdo, com a parcela na célula da descrição e o seletor de 36 px de altura e largura fixa (LST-05, ACs 1, 3, 4 e 5)", async ({
      page,
    }) => {
      await page.goto(`/${MARCO}/lancamentos`);
      /* Medir só com a página pronta: logo depois do `goto`, o cartão pode
         ainda não ter sido desenhado. */
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

      const coluna = await cartaoDeFiltros(page).boundingBox();
      if (coluna === null) {
        throw new Error("a coluna de conteúdo não foi desenhada");
      }
      /* Cartão de Crédito e Gastos do Mês; março não tem entrada avulsa, e o
         bloco dela só aparece quando há alguma (FTM-01, AC 4). */
      const tabelas = page.getByRole("table");
      await expect(tabelas).toHaveCount(2);
      for (const tabela of await tabelas.all()) {
        const nome = await tabela.locator("caption").textContent();
        const caixa = await tabela.boundingBox();
        if (caixa === null) {
          throw new Error(`a tabela ${nome} não foi desenhada`);
        }
        expect(caixa.x, `começo da tabela ${nome}`).toBeGreaterThanOrEqual(coluna.x - 0.5);
        expect(caixa.x + caixa.width, `fim da tabela ${nome}`).toBeLessThanOrEqual(
          coluna.x + coluna.width + 0.5,
        );
      }
      expect(await transbordoHorizontal(page)).toBe(0);

      /* O projeto do Playwright é um computador, com ponteiro fino: o seletor
         da linha tem 36 px de altura e, a partir de `md`, a mesma largura em
         toda linha, qualquer que seja o nome escolhido (LST-05, ACs 4 e 5). */
      expect(await page.evaluate(() => window.matchMedia("(pointer: fine)").matches)).toBe(true);
      const seletores = await page
        .getByRole("combobox", { name: /^Categoria de / })
        .evaluateAll((elementos) =>
          elementos.map((elemento) => {
            const { height, width } = elemento.getBoundingClientRect();
            return {
              nome: elemento.getAttribute("title"),
              noCartao: elemento.closest("section")?.querySelector("#bloco-cartao") != null,
              altura: height,
              largura: width,
            };
          }),
        );
      /* Os dez itens, Compra B e os oito gastos avulsos. */
      expect(seletores).toHaveLength(ITENS + 1 + GASTOS.length);
      expect(seletores.filter(({ noCartao }) => noCartao)).toHaveLength(2);
      for (const { nome, noCartao, altura, largura: larguraDoSeletor } of seletores) {
        /* No bloco do cartão o seletor cede largura à coluna Cartão, que existe
           a partir de 1.280 px (ORD-02, AC 7). */
        const esperada = noCartao && largura >= 1280 ? 144 : 176;
        expect(altura, `altura do seletor com ${nome}`).toBeCloseTo(36, 0);
        expect(larguraDoSeletor, `largura do seletor com ${nome}`).toBeCloseTo(esperada, 0);
      }

      /* A parcela fica na célula da descrição, e não noutra coluna, e na mesma
         linha dela, curta (DENS-01, AC 2, que substitui a segunda linha de
         LST-05, AC 1). */
      const descricao = linha(page, "Compra B").getByRole("cell").first();
      await expect(descricao).toContainText("Compra B");
      await expect(descricao.getByText("2/4 · faltam 2")).toBeVisible();
      /* "Mesma linha": a caixa da parcela cruza a altura do texto da descrição.
         Garantida a partir de 1.280 px (DENS-01, AC 1); em 1.024 px a coluna da
         descrição é estreita, e a parcela pode quebrar para baixo. */
      const { topoDaDescricao, peDaDescricao, topoDaParcela, peDaParcela } =
        await descricao.evaluate((celula) => {
          const texto = document.createRange();
          texto.selectNodeContents(celula.firstChild as Node);
          const caixaDoTexto = texto.getBoundingClientRect();
          const caixaDaParcela = celula.lastElementChild?.getBoundingClientRect();
          return {
            topoDaDescricao: caixaDoTexto.top,
            peDaDescricao: caixaDoTexto.bottom,
            topoDaParcela: caixaDaParcela?.top ?? -1,
            peDaParcela: caixaDaParcela?.bottom ?? -1,
          };
        });
      if (largura >= 1280) {
        expect(topoDaParcela).toBeLessThan(peDaDescricao);
        expect(peDaParcela).toBeGreaterThan(topoDaDescricao);
      }
      await expect(
        page.getByRole("region", { name: "Cartão de Crédito" }).getByRole("columnheader"),
      ).toHaveText(
        /* A coluna Cartão existe a partir de 1.280 px (ORD-02). */
        ["Descrição", "Categoria", "Cartão", "Data", "Situação", "Valor"].filter(
          (coluna) => largura >= 1280 || coluna !== "Cartão",
        ),
      );
    });
  });
}

test("a barra de uma categoria na Visão geral abre a lista com o chip dela ativo, e Sem categoria abre sem-categoria (LST-04, ACs 1 e 2)", async ({
  page,
}) => {
  await page.goto(`/${MARCO}`);
  const grafico = page.getByRole("list", {
    name: "Gastos por categoria, ordenados do maior para o menor",
  });

  await grafico.getByRole("link", { name: /^Categoria Dois / }).click();
  await expect(page).toHaveURL(new RegExp(`/${MARCO}/lancamentos\\?categoriaId=[0-9a-f-]{36}$`));
  await expect(chip(page, "Categoria Dois · R$ 150,00")).toHaveAttribute("aria-pressed", "true");
  await expect(linha(page, "Compra B")).toBeVisible();
  await expect(linha(page, "Item 01")).toHaveCount(0);

  await page.goto(`/${MARCO}`);
  await grafico.getByRole("link", { name: /^Sem categoria / }).click();
  await expect(page).toHaveURL(new RegExp(`/${MARCO}/lancamentos\\?categoriaId=sem-categoria$`));
  /* O chip está além dos seis primeiros: a coleção chega aberta para mostrá-lo. */
  await expect(chip(page, "Sem categoria · R$ 10,00")).toHaveAttribute("aria-pressed", "true");
  await expect(linha(page, "Gasto I")).toBeVisible();
  await expect(linha(page, "Gasto H")).toHaveCount(0);
});
