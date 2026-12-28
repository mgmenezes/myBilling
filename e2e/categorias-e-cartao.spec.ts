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
 * **Categorias curtas no celular e Cartão em grupos, de ponta a ponta**
 * (CCG-01 e CCG-02).
 *
 * O que some, o que cabe e o que fica na mesma linha só o navegador mede: o
 * teste de componente prova a estrutura, e este, o que a pessoa vê.
 *
 * Cada mês tem uma coisa só, para a conta de um não entrar na do outro
 * (AD-009 nos nomes e valores):
 *
 * - **março**: oito categorias que somam R$ 100,00, então a porcentagem de
 *   cada uma é o próprio valor: 40, 25, 15, 10, 5, 3, 1,5 e 0,5. As cinco
 *   maiores somam 95, e as três de fora, 5.
 * - **abril**: duas categorias, de 75 e 25.
 * - **junho**: uma categoria só, de nome comprido.
 * - **julho**: uma categoria só, de nome que não cabe nem em 767 px.
 * - **maio**: a fatura. Duas parcelas e duas compras avulsas no cartão, cada
 *   uma numa potência de dez, e um gasto na conta.
 *
 * O mês é semeado uma vez e nenhum percurso grava.
 */

const MARCO = "2027-03";
const ABRIL = "2027-04";
const MAIO = "2027-05";
const JUNHO = "2027-06";
/** Não cabe ao lado do valor em 360 px: 48 letras, e o cadastro aceita 60. */
const NOME_COMPRIDO = "Categoria de nome comprido que não cabe na linha";
const JULHO = "2027-07";
/** 60 letras em maiúsculas: não cabe ao lado do valor nem em 767 px. */
const NOME_MAIUSCULO = "CATEGORIA EM MAIÚSCULAS COM O NOME MAIS COMPRIDO DO CADASTRO";
const LISTA = "Gastos por categoria, ordenados do maior para o menor";

/** Do maior para o menor: nome e centavos. */
const OITO: ReadonlyArray<readonly [string, number]> = [
  ["Categoria A", 4000],
  ["Categoria B", 2500],
  ["Categoria C", 1500],
  ["Categoria D", 1000],
  ["Categoria E", 500],
  ["Categoria F", 300],
  ["Categoria G", 150],
  ["Categoria H", 50],
];
const NOMES = OITO.map(([nome]) => nome);

let pool: Pool;
let base: CadastroBase;

test.beforeAll(async () => {
  pool = criarPoolDeTeste();
  await recriarBancoDeTeste(pool);
  await limparDados(pool);
  base = await semearCadastroBase(pool);

  for (const [posicao, [nome, centavos]] of OITO.entries()) {
    const { rows } = await pool.query<{ id: string }>(
      "INSERT INTO categoria (nome) VALUES ($1) RETURNING id",
      [nome],
    );
    const categoriaId = rows[0]?.id ?? null;
    await inserir({ descricao: `Item ${posicao + 1}`, mes: MARCO, centavos, categoriaId });
    if (posicao === 0) {
      await inserir({ descricao: "Item 9", mes: ABRIL, centavos: 7500, categoriaId });
    }
    if (posicao === 1) {
      await inserir({ descricao: "Item 10", mes: ABRIL, centavos: 2500, categoriaId });
    }
  }

  const { rows: comprida } = await pool.query<{ id: string }>(
    "INSERT INTO categoria (nome) VALUES ($1) RETURNING id",
    [NOME_COMPRIDO],
  );
  await inserir({
    descricao: "Item 11",
    mes: JUNHO,
    centavos: 10000,
    categoriaId: comprida[0]?.id ?? null,
  });

  const { rows: maiuscula } = await pool.query<{ id: string }>(
    "INSERT INTO categoria (nome) VALUES ($1) RETURNING id",
    [NOME_MAIUSCULO],
  );
  await inserir({
    descricao: "Item 12",
    mes: JULHO,
    centavos: 10000,
    categoriaId: maiuscula[0]?.id ?? null,
  });

  /* A compra avulsa entra antes da parcela, e os nomes estão fora de ordem:
     quem põe "Parcelados" primeiro é a tela, e quem ordena é "Ordenar por". */
  await inserir({ descricao: "Compra avulsa B", mes: MAIO, dia: 3, centavos: 100, noCartao: true });
  await semearParcela("Compra parcelada B", MAIO, 4, 1000);
  await inserir({ descricao: "Compra avulsa A", mes: MAIO, dia: 6, centavos: 1, noCartao: true });
  await semearParcela("Compra parcelada A", MAIO, 7, 10);
  await inserir({ descricao: "Gasto na conta", mes: MAIO, dia: 8, centavos: 10000 });
  /* Um fixo, para a linha de resumo "Fixos" ocupar o lugar dela acima dos blocos. */
  await semearFixo("Fixo A", MAIO, 20000);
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
  readonly centavos: number;
  readonly dia?: number;
  readonly categoriaId?: string | null;
  readonly noCartao?: boolean;
  readonly compraId?: string;
}): Promise<void> {
  await pool.query(
    `INSERT INTO movimento (natureza, origem, descricao, competencia, data_evento, valor_centavos,
       usuario_id, meio_pagamento_id, categoria_id, compra_id, numero_parcela)
     VALUES ('DESPESA', $1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [
      dados.compraId === undefined ? "AVULSO" : "PARCELA",
      dados.descricao,
      `${dados.mes}-01`,
      `${dados.mes}-${String(dados.dia ?? 2).padStart(2, "0")}`,
      dados.centavos,
      base.usuarioId,
      dados.noCartao === true || dados.compraId !== undefined ? base.cartaoId : base.contaId,
      dados.categoriaId ?? null,
      dados.compraId ?? null,
      dados.compraId === undefined ? null : 2,
    ],
  );
}

/** Só a parcela do mês, a segunda de três: as outras não interessam a esta tela. */
async function semearParcela(
  descricao: string,
  mes: string,
  dia: number,
  centavos: number,
): Promise<void> {
  const { rows } = await pool.query<{ id: string }>(
    `INSERT INTO compra_parcelada
       (descricao, modo_entrada, valor_total_centavos, qtd_parcelas, parcela_inicial,
        competencia_compra, politica_residuo, valor_amortizado_anterior_centavos,
        usuario_id, meio_pagamento_id, idempotency_key)
     VALUES ($1, 'VALOR_PARCELA', $2, 3, 2, $3, 'PRIMEIRAS', $4, $5, $6, $1)
     RETURNING id`,
    [descricao, 3 * centavos, `${mes}-01`, centavos, base.usuarioId, base.cartaoId],
  );
  await inserir({ descricao, mes, dia, centavos, compraId: rows[0]?.id });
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

async function abrir(page: Page, caminho: string): Promise<void> {
  await page.goto(caminho);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
}

async function semRolagemHorizontal(page: Page): Promise<void> {
  const sobra = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(sobra).toBeLessThanOrEqual(0);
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

function lista(page: Page): Locator {
  return page.getByRole("list", { name: LISTA });
}

function secao(page: Page): Locator {
  return page.getByRole("region", { name: "Gastos por categoria" });
}

function faixa(page: Page): Locator {
  return secao(page).locator("[data-faixa]");
}

/** Os nomes das categorias que estão à vista, na ordem da tela. */
async function categoriasVisiveis(page: Page): Promise<ReadonlyArray<string>> {
  const nomes: string[] = [];
  for (const link of await lista(page).getByRole("link").all()) {
    if (await link.isVisible()) {
      nomes.push(((await link.textContent()) ?? "").replace(/\s*R\$.*$/, ""));
    }
  }
  return nomes;
}

test.describe("Gastos por categoria no celular (CCG-01)", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

  test("com oito categorias, só as cinco maiores aparecem, e o botão diz o que ficou de fora (AC 4)", async ({
    page,
  }) => {
    await abrir(page, `/${MARCO}`);

    expect(await categoriasVisiveis(page)).toEqual(NOMES.slice(0, 5));
    const botao = secao(page).getByRole("button", { name: "Ver as outras 3 R$ 5,00 5,00%" });
    await expect(botao).toBeVisible();
    await expect(botao).toHaveAttribute("aria-expanded", "false");
    const medida = await caixa(botao);
    expect(medida.height).toBeGreaterThanOrEqual(44);
    /* Abaixo das cinco linhas, e não acima da lista. */
    const quinta = await caixa(lista(page).getByRole("link", { name: /^Categoria E / }));
    expect(medida.y).toBeGreaterThanOrEqual(quinta.y + quinta.height - 1);
  });

  test("a faixa tem as cinco maiores na largura da parte de cada uma, e fecha com o resto (ACs 1 e 2)", async ({
    page,
  }) => {
    await abrir(page, `/${MARCO}`);

    await expect(faixa(page)).toBeVisible();
    const segmentos = faixa(page).locator("[data-segmento]:visible");
    await expect(segmentos).toHaveCount(6);
    /* Numa leitura só: a seção entra com movimento, e medidas tiradas em
       momentos diferentes não se comparam. */
    const { inteira, caixas, titulo, primeiraLinha } = await faixa(page).evaluate((el) => {
      const medir = (alvo: Element | null | undefined) => {
        const { left, right, width, top, bottom } = alvo?.getBoundingClientRect() ?? new DOMRect();
        return { left, right, width, top, bottom };
      };
      const secaoDela = el.closest("section");
      return {
        titulo: medir(secaoDela?.querySelector("h2")),
        primeiraLinha: medir(secaoDela?.querySelector("ol a")),
        inteira: medir(el),
        caixas: [...el.querySelectorAll("[data-segmento]")]
          .filter((segmento) => getComputedStyle(segmento).display !== "none")
          .map(medir),
      };
    });
    /* Acima da lista: depois do título da seção e antes da primeira linha. */
    expect(titulo.bottom).toBeGreaterThan(0);
    expect(inteira.top).toBeGreaterThanOrEqual(titulo.bottom);
    expect(inteira.bottom).toBeLessThanOrEqual(primeiraLinha.top);
    /* 40, 25, 15, 10, 5 e os 5 das três de fora. Os vãos entre os segmentos
       tiram uns pixels de cada um: a folga é de dois pontos percentuais. */
    const partes = caixas.map((segmento) => (segmento.width / inteira.width) * 100);
    expect(partes).toHaveLength(6);
    for (const [posicao, esperado] of [40, 25, 15, 10, 5, 5].entries()) {
      expect(Math.abs((partes[posicao] ?? 0) - esperado)).toBeLessThan(2);
    }
    /* Do maior para o menor, da esquerda para a direita, da ponta à ponta. */
    const esquerdas = caixas.map((segmento) => segmento.left);
    expect([...esquerdas].sort((a, b) => a - b)).toEqual(esquerdas);
    expect(Math.abs((caixas[0]?.left ?? 0) - inteira.left)).toBeLessThan(1);
    expect(Math.abs((caixas.at(-1)?.right ?? 0) - inteira.right)).toBeLessThan(1);
  });

  test("cada segmento tem a cor da placa da linha dele, e o do resto, a da placa do botão (ACs 1, 2 e 3)", async ({
    page,
  }) => {
    await abrir(page, `/${MARCO}`);

    const cor = (alvo: Locator) => alvo.evaluate((el) => getComputedStyle(el).backgroundColor);
    const segmentos = await faixa(page).locator("[data-segmento]:visible").all();
    const links = await lista(page).getByRole("link").all();
    for (const posicao of [0, 1, 2, 3, 4]) {
      const placa = links[posicao]?.locator("[data-placa]");
      const segmento = segmentos[posicao];
      if (placa === undefined || segmento === undefined) {
        throw new Error(`falta a placa ou o segmento ${posicao}`);
      }
      await expect(placa).toBeVisible();
      expect(await cor(segmento)).toBe(await cor(placa));
    }
    const doBotao = secao(page).getByRole("button").locator("span[aria-hidden='true']").first();
    expect(await cor(faixa(page).locator('[data-segmento="outras"]'))).toBe(await cor(doBotao));
  });

  test("cada categoria ocupa uma linha só, de 44 px, sem a barra própria (AC 3)", async ({
    page,
  }) => {
    await abrir(page, `/${MARCO}`);

    for (const link of (await lista(page).getByRole("link").all()).slice(0, 5)) {
      const medida = await caixa(link);
      expect(medida.height).toBeGreaterThanOrEqual(44);
      expect(medida.height).toBeLessThan(50);
      /* A barra é o elemento com largura proporcional dentro do link. */
      await expect(link.locator("[style*='width']")).toBeHidden();
      /* Nome à esquerda e valor à direita, na mesma linha. */
      const nome = await caixa(link.locator("[data-placa]"));
      const valor = await caixa(link.getByText(/^R\$/));
      expect(Math.abs(nome.y + nome.height / 2 - (valor.y + valor.height / 2))).toBeLessThan(6);
      /* O nome que cabe ao lado do valor aparece inteiro. */
      const inteiro = await link
        .getByText(/^Categoria [A-H]$/)
        .evaluate((el) => el.scrollWidth <= el.clientWidth);
      expect(inteiro).toBe(true);
    }
  });

  test('"Ver as outras 3" mostra as oito, do maior para o menor; "Ver só as 5 maiores" volta (ACs 5 e 6)', async ({
    page,
  }) => {
    await abrir(page, `/${MARCO}`);

    await secao(page)
      .getByRole("button", { name: /^Ver as outras 3 / })
      .click();

    expect(await categoriasVisiveis(page)).toEqual(NOMES);
    await expect(
      lista(page).getByRole("link", { name: "Categoria H R$ 0,50 0,50%" }),
    ).toBeVisible();
    const aberto = secao(page).getByRole("button", { name: "Ver só as 5 maiores" });
    await expect(aberto).toHaveAttribute("aria-expanded", "true");
    await expect(secao(page).getByRole("button", { name: /^Ver as outras/ })).toHaveCount(0);
    /* A faixa acompanha: as três de fora ganham o segmento delas, e o neutro sai. */
    await expect(faixa(page).locator("[data-segmento]:visible")).toHaveCount(8);
    await expect(faixa(page).locator('[data-segmento="outras"]')).toBeHidden();

    await aberto.click();

    /* As de fora saem no fim da animação de fechar (ANI-01). */
    await expect.poll(() => categoriasVisiveis(page)).toEqual(NOMES.slice(0, 5));
    await expect(secao(page).getByRole("button", { name: /^Ver as outras 3 / })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    await expect(faixa(page).locator("[data-segmento]:visible")).toHaveCount(6);
    await expect(faixa(page).locator('[data-segmento="outras"]')).toBeVisible();
  });

  test("a linha continua levando aos lançamentos da categoria, inclusive a que estava de fora (AC 8)", async ({
    page,
  }) => {
    await abrir(page, `/${MARCO}`);

    await secao(page)
      .getByRole("button", { name: /^Ver as outras 3 / })
      .click();
    await lista(page).getByRole("link", { name: "Categoria G R$ 1,50 1,50%" }).click();

    await expect(page).toHaveURL(new RegExp(`/${MARCO}/lancamentos\\?categoriaId=`));
    await expect(page.getByText("Item 7", { exact: true })).toBeVisible();
    await expect(page.getByText("Item 1", { exact: true })).toHaveCount(0);
  });

  test("com duas categorias, as duas aparecem, sem botão e sem segmento do resto (AC 7)", async ({
    page,
  }) => {
    await abrir(page, `/${ABRIL}`);

    expect(await categoriasVisiveis(page)).toEqual(["Categoria A", "Categoria B"]);
    await expect(secao(page).getByRole("button")).toHaveCount(0);
    await expect(faixa(page).locator("[data-segmento]:visible")).toHaveCount(2);
    await expect(faixa(page).locator('[data-segmento="outras"]')).toHaveCount(0);
  });

  test("trocar de mês com o resto aberto abre o mês novo curto (Edge Case)", async ({ page }) => {
    await abrir(page, `/${ABRIL}`);
    const pill = page.getByRole("navigation", { name: "Navegação entre meses" });
    await pill.getByRole("link", { name: /^Mês anterior/ }).click();
    await expect(page).toHaveURL(new RegExp(`/${MARCO}$`));
    await secao(page)
      .getByRole("button", { name: /^Ver as outras 3 / })
      .click();
    expect(await categoriasVisiveis(page)).toEqual(NOMES);

    await pill.getByRole("link", { name: /^Próximo mês/ }).click();
    await expect(page).toHaveURL(new RegExp(`/${ABRIL}$`));
    await pill.getByRole("link", { name: /^Mês anterior/ }).click();
    await expect(page).toHaveURL(new RegExp(`/${MARCO}$`));

    await expect(secao(page).getByRole("button", { name: /^Ver as outras 3 / })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    expect(await categoriasVisiveis(page)).toEqual(NOMES.slice(0, 5));
  });
});

test.describe("em 360 px (CCG-01, ACs 12 e 13; CCG-02, ACs 9 e 10)", () => {
  test.use({ hasTouch: true, viewport: { width: 360, height: 780 } });

  test("a seção fechada cabe em 360 px de altura, do título ao botão, sem rolagem horizontal", async ({
    page,
  }) => {
    await abrir(page, `/${MARCO}`);

    const titulo = await caixa(page.getByRole("heading", { name: "Gastos por categoria" }));
    const botao = await caixa(secao(page).getByRole("button", { name: /^Ver as outras 3 / }));
    expect(botao.y + botao.height - titulo.y).toBeLessThanOrEqual(360);
    await semRolagemHorizontal(page);
  });

  test("o nome que não cabe ao lado do valor é cortado, e a linha continua uma só (CCG-01, AC 13)", async ({
    page,
  }) => {
    await abrir(page, `/${JUNHO}`);

    /* O nome inteiro continua sendo o nome acessível do link. */
    const link = lista(page).getByRole("link", {
      name: `${NOME_COMPRIDO} R$ 100,00 100,00%`,
    });
    await expect(link).toBeVisible();
    const medida = await caixa(link);
    expect(medida.height).toBeGreaterThanOrEqual(44);
    expect(medida.height).toBeLessThan(50);
    const valor = await caixa(link.getByText("R$ 100,00"));
    const porcentagem = await caixa(link.getByText("100,00%"));
    const placa = await caixa(link.locator("[data-placa]"));
    /* Valor e porcentagem inteiros, dentro da linha, na altura da placa. */
    expect(porcentagem.x + porcentagem.width).toBeLessThanOrEqual(medida.x + medida.width);
    expect(Math.abs(placa.y + placa.height / 2 - (valor.y + valor.height / 2))).toBeLessThan(6);
    /* O nome foi cortado, e não empurrou nada: sobra texto escondido nele.
       O vão até o valor sai de uma leitura só: a seção entra com movimento,
       e medidas tiradas em momentos diferentes não se comparam. */
    const { cortado, reticencias, vao } = await link.getByText(NOME_COMPRIDO).evaluate((el) => {
      const doValor = [...(el.closest("a")?.querySelectorAll("span") ?? [])].find(
        (span) => span.textContent === "R$ 100,00",
      );
      return {
        cortado: el.scrollWidth > el.clientWidth,
        reticencias: getComputedStyle(el).textOverflow,
        vao:
          (doValor?.getBoundingClientRect().left ?? Number.NaN) - el.getBoundingClientRect().right,
      };
    });
    expect(cortado).toBe(true);
    expect(reticencias).toBe("ellipsis");
    /* Só o que não cabe é cortado: o nome vai até o vão antes do valor. */
    expect(vao).toBeLessThanOrEqual(24);
    await semRolagemHorizontal(page);
  });

  test("o título de cada grupo do Cartão e o subtotal ficam numa linha só, sem rolagem horizontal", async ({
    page,
  }) => {
    await abrir(page, `/${MAIO}/lancamentos`);

    const cartao = page.getByRole("region", { name: "Cartão de Crédito" });
    for (const nome of ["Parcelados 2 · R$ 10,10", "Avulsos 2 · R$ 1,01"]) {
      const titulo = cartao.getByRole("rowheader", { name: nome });
      await expect(titulo).toBeVisible();
      /* Uma linha de texto de 14 px, com o respiro de cima e de baixo. Só o
         texto conta: a seta e o botão têm a altura deles. */
      const linhas = await titulo.evaluate((th) => {
        const textos = document.createTreeWalker(th, NodeFilter.SHOW_TEXT);
        const bases = new Set<number>();
        while (textos.nextNode()) {
          const faixa = document.createRange();
          faixa.selectNodeContents(textos.currentNode);
          for (const r of faixa.getClientRects()) {
            bases.add(Math.round(r.bottom));
          }
        }
        return bases.size;
      });
      expect(linhas).toBe(1);
    }
    await semRolagemHorizontal(page);
  });

  test("com os dois grupos e a linha de resumo dos fixos, o título do primeiro grupo mede até 32 px e o primeiro lançamento cabe nos primeiros 640 px", async ({
    page,
  }) => {
    await abrir(page, `/${MAIO}/lancamentos`);

    const cartao = page.getByRole("region", { name: "Cartão de Crédito" });
    await expect(
      page.getByRole("list", { name: "Em Todo mês" }).getByRole("link", { name: /^Fixos / }),
    ).toBeVisible();
    const titulo = await caixa(cartao.getByRole("rowheader", { name: /^Parcelados / }));
    const primeira = await caixa(
      cartao.getByRole("row").filter({
        has: page.getByRole("cell", { name: /^Compra parcelada B/ }),
      }),
    );
    expect(titulo.height).toBeLessThanOrEqual(32);
    expect(titulo.y + titulo.height).toBeLessThanOrEqual(primeira.y + 1);
    expect(primeira.y + primeira.height).toBeLessThanOrEqual(640);
  });
});

test.describe("Gastos por categoria no computador (CCG-01, AC 11)", () => {
  test.use({ viewport: { width: 1280, height: 900 } });

  test("todas as categorias com a barra de cada uma, sem faixa, sem placa e sem botão", async ({
    page,
  }) => {
    await abrir(page, `/${MARCO}`);

    expect(await categoriasVisiveis(page)).toEqual(NOMES);
    await expect(faixa(page)).toBeHidden();
    await expect(secao(page).getByRole("button")).toBeHidden();
    for (const link of await lista(page).getByRole("link").all()) {
      await expect(link.locator("[style*='width']")).toBeVisible();
      await expect(link.locator("[data-placa]")).toBeHidden();
    }
  });

  test("o nome comprido não é cortado", async ({ page }) => {
    await abrir(page, `/${JULHO}`);

    const link = lista(page).getByRole("link", { name: `${NOME_MAIUSCULO} R$ 100,00 100,00%` });
    const estado = await link.getByText(NOME_MAIUSCULO).evaluate((el) => ({
      inteiro: el.scrollWidth <= el.clientWidth,
      dentro:
        el.getBoundingClientRect().right <=
        (el.closest("a")?.getBoundingClientRect().right ?? 0) + 0.5,
    }));
    expect(estado).toEqual({ inteiro: true, dentro: true });
  });
});

test.describe("em 768 px, onde o celular acaba (CCG-01, AC 11)", () => {
  test.use({ viewport: { width: 768, height: 900 } });

  test("a seção já é a inteira, com a barra de cada categoria e sem placa", async ({ page }) => {
    await abrir(page, `/${MARCO}`);

    expect(await categoriasVisiveis(page)).toEqual(NOMES);
    await expect(faixa(page)).toBeHidden();
    await expect(secao(page).getByRole("button")).toBeHidden();
    for (const link of await lista(page).getByRole("link").all()) {
      await expect(link.locator("[style*='width']")).toBeVisible();
      await expect(link.locator("[data-placa]")).toBeHidden();
    }
  });

  test("o nome comprido não é cortado: o corte é só do celular", async ({ page }) => {
    await abrir(page, `/${JULHO}`);

    const link = lista(page).getByRole("link", { name: `${NOME_MAIUSCULO} R$ 100,00 100,00%` });
    /* Inteiro e dentro da linha: nem cortado, nem saindo pela direita dela. */
    const estado = await link.getByText(NOME_MAIUSCULO).evaluate((el) => ({
      inteiro: el.scrollWidth <= el.clientWidth,
      dentro:
        el.getBoundingClientRect().right <=
        (el.closest("a")?.getBoundingClientRect().right ?? 0) + 0.5,
    }));
    expect(estado).toEqual({ inteiro: true, dentro: true });
  });
});

test.describe("em 767 px, o último pixel do celular (CCG-01, ACs 1 a 4)", () => {
  test.use({ viewport: { width: 767, height: 900 } });

  test("a seção ainda é a curta: cinco linhas com placa e sem barra, a faixa e o botão", async ({
    page,
  }) => {
    await abrir(page, `/${MARCO}`);

    expect(await categoriasVisiveis(page)).toEqual(NOMES.slice(0, 5));
    await expect(faixa(page)).toBeVisible();
    await expect(secao(page).getByRole("button", { name: /^Ver as outras 3 / })).toBeVisible();
    for (const link of (await lista(page).getByRole("link").all()).slice(0, 5)) {
      await expect(link.locator("[data-placa]")).toBeVisible();
      await expect(link.locator("[style*='width']")).toBeHidden();
      expect((await caixa(link)).height).toBeGreaterThanOrEqual(44);
    }
  });

  test("o nome que não cabe ainda é cortado, numa linha só (AC 13)", async ({ page }) => {
    await abrir(page, `/${JULHO}`);

    const link = lista(page).getByRole("link", { name: `${NOME_MAIUSCULO} R$ 100,00 100,00%` });
    expect((await caixa(link)).height).toBeLessThan(50);
    const estado = await link.getByText(NOME_MAIUSCULO).evaluate((el) => ({
      cortado: el.scrollWidth > el.clientWidth,
      reticencias: getComputedStyle(el).textOverflow,
    }));
    expect(estado).toEqual({ cortado: true, reticencias: "ellipsis" });
  });
});

test.describe("o Cartão em dois grupos (CCG-02)", () => {
  test.use({ viewport: { width: 1280, height: 900 } });

  const cartao = (page: Page) => page.getByRole("region", { name: "Cartão de Crédito" });

  /** As descrições das linhas do grupo, na ordem da tela. */
  async function linhasDe(
    page: Page,
    titulo: "Parcelados" | "Avulsos",
  ): Promise<ReadonlyArray<string>> {
    const corpo = cartao(page)
      .locator("tbody")
      .filter({ has: page.getByRole("rowheader", { name: new RegExp(`^${titulo} `) }) });
    await expect(corpo).toHaveCount(1);
    return corpo
      .locator("tr > td:first-child")
      .evaluateAll((tds) => tds.map((td) => td.firstChild?.textContent ?? ""));
  }

  test("Parcelados primeiro e Avulsos depois, cada um com as linhas e o subtotal dele; o bloco, com o total (ACs 1 a 4)", async ({
    page,
  }) => {
    await abrir(page, `/${MAIO}/lancamentos`);

    const titulos = cartao(page).getByRole("rowheader");
    await expect(titulos).toHaveText([/^Parcelados/, /^Avulsos/]);
    await expect(
      cartao(page).getByRole("rowheader", { name: "Parcelados 2 · R$ 10,10" }),
    ).toBeVisible();
    await expect(
      cartao(page).getByRole("rowheader", { name: "Avulsos 2 · R$ 1,01" }),
    ).toBeVisible();
    expect([...(await linhasDe(page, "Parcelados"))].sort()).toEqual([
      "Compra parcelada A",
      "Compra parcelada B",
    ]);
    expect([...(await linhasDe(page, "Avulsos"))].sort()).toEqual([
      "Compra avulsa A",
      "Compra avulsa B",
    ]);
    await expect(cartao(page).getByText("4 · R$ 11,11 · 4 a pagar")).toBeVisible();
  });

  test('"Ordenar por" vale dentro de cada grupo, e os grupos não se misturam (AC 5)', async ({
    page,
  }) => {
    await abrir(page, `/${MAIO}/lancamentos`);
    const ordenar = page.locator("#cartao-de-filtros").getByLabel("Ordenar por");

    /* Por data, a ordem de chegada: o B de cada grupo é de antes do A. */
    expect(await linhasDe(page, "Parcelados")).toEqual([
      "Compra parcelada B",
      "Compra parcelada A",
    ]);
    expect(await linhasDe(page, "Avulsos")).toEqual(["Compra avulsa B", "Compra avulsa A"]);

    await ordenar.selectOption({ label: "Nome (A a Z)" });

    await expect(async () => {
      expect(await linhasDe(page, "Parcelados")).toEqual([
        "Compra parcelada A",
        "Compra parcelada B",
      ]);
      expect(await linhasDe(page, "Avulsos")).toEqual(["Compra avulsa A", "Compra avulsa B"]);
    }).toPass();

    await ordenar.selectOption({ label: "Data" });

    await expect(async () => {
      expect(await linhasDe(page, "Parcelados")).toEqual([
        "Compra parcelada B",
        "Compra parcelada A",
      ]);
      expect(await linhasDe(page, "Avulsos")).toEqual(["Compra avulsa B", "Compra avulsa A"]);
    }).toPass();
  });

  test("a busca que só acha compra avulsa deixa o bloco numa lista só, sem título de grupo (AC 6)", async ({
    page,
  }) => {
    await abrir(page, `/${MAIO}/lancamentos?busca=avulsa`);

    await expect(
      cartao(page).getByRole("cell", { name: "Compra avulsa A", exact: true }),
    ).toBeVisible();
    await expect(
      cartao(page).getByRole("cell", { name: "Compra avulsa B", exact: true }),
    ).toBeVisible();
    await expect(cartao(page).getByText("2 · R$ 1,01 · 2 a pagar")).toBeVisible();
    await expect(cartao(page).getByRole("rowheader")).toHaveCount(0);
    await expect(cartao(page).getByText("Compra parcelada A")).toHaveCount(0);
  });

  test('"Gastos do Mês" continua numa lista só, sem título de grupo (AC 7)', async ({ page }) => {
    await abrir(page, `/${MAIO}/lancamentos`);

    const gastos = page.getByRole("region", { name: "Gastos do Mês" });
    await expect(gastos.getByRole("cell", { name: "Gasto na conta", exact: true })).toBeVisible();
    await expect(gastos.getByRole("rowheader")).toHaveCount(0);
  });

  test("o título de cada grupo mede menos que uma linha de lançamento, até 48 px (AC 11)", async ({
    page,
  }) => {
    await abrir(page, `/${MAIO}/lancamentos`);

    for (const titulo of await cartao(page).getByRole("rowheader").all()) {
      expect((await caixa(titulo)).height).toBeLessThanOrEqual(48);
    }
  });

  test("os títulos das colunas aparecem uma vez só no bloco, acima do primeiro grupo (AC 8)", async ({
    page,
  }) => {
    await abrir(page, `/${MAIO}/lancamentos`);

    await expect(cartao(page).getByRole("columnheader", { name: "Descrição" })).toHaveCount(1);
    const colunas = await caixa(cartao(page).getByRole("columnheader", { name: "Descrição" }));
    const grupo = await caixa(cartao(page).getByRole("rowheader", { name: /^Parcelados/ }));
    expect(colunas.y).toBeLessThan(grupo.y);
  });
});

/** RGC-01: cada percurso tem o próprio contexto, então o cookie não vaza. */
test.describe("cada grupo do Cartão recolhe (RGC-01)", () => {
  test.use({ hasTouch: true, viewport: { width: 360, height: 640 } });

  const cartao = (page: Page) => page.getByRole("region", { name: "Cartão de Crédito" });
  const linha = (page: Page, nome: RegExp) => cartao(page).getByRole("cell", { name: nome });

  test("fechar Parcelados sobe os Avulsos, e o grupo continua fechado ao recarregar (ACs 2 a 4)", async ({
    page,
  }) => {
    await abrir(page, `/${MAIO}/lancamentos`);
    const parcelados = cartao(page).getByRole("button", { name: "Parcelados" });
    const antes = await caixa(cartao(page).getByRole("rowheader", { name: /^Avulsos/ }));

    await expect(async () => {
      if ((await parcelados.getAttribute("aria-expanded")) === "true") {
        await parcelados.tap();
      }
      await expect(parcelados).toHaveAttribute("aria-expanded", "false", { timeout: 500 });
    }).toPass();

    await expect(linha(page, /^Compra parcelada A/)).toHaveCount(0);
    await expect(linha(page, /^Compra avulsa A/)).toBeVisible();
    await expect(
      cartao(page).getByRole("rowheader", { name: "Parcelados 2 · R$ 10,10" }),
    ).toBeVisible();
    const depois = await caixa(cartao(page).getByRole("rowheader", { name: /^Avulsos/ }));
    expect(depois.y).toBeLessThan(antes.y - 100);
    await semRolagemHorizontal(page);

    await page.reload();
    await expect(parcelados).toHaveAttribute("aria-expanded", "false");
    await expect(linha(page, /^Compra parcelada A/)).toHaveCount(0);
    await expect(linha(page, /^Compra avulsa A/)).toBeVisible();
  });

  for (const recolhidos of ["", "CARTAO_PARCELADOS,CARTAO_AVULSOS"]) {
    test(`o toque no título pega em 44 px de altura, ${recolhidos === "" ? "com os grupos abertos" : "com os dois fechados"} (AC 7)`, async ({
      page,
      baseURL,
    }) => {
      if (recolhidos !== "") {
        await page
          .context()
          .addCookies([{ name: "blocos-recolhidos", value: recolhidos, url: baseURL ?? "" }]);
      }
      await abrir(page, `/${MAIO}/lancamentos`);

      for (const nome of ["Parcelados", "Avulsos"]) {
        const botao = cartao(page).getByRole("button", { name: nome });
        /* No meio da tela, longe da barra de baixo, que cobre o que passa por ela. */
        await botao.evaluate((el) => el.scrollIntoView({ block: "center" }));
        /* Quantos pixels, na vertical do meio do título, caem no botão. */
        const altura = await botao.evaluate((el) => {
          const r = el.getBoundingClientRect();
          const x = r.left + r.width / 2;
          const meio = r.top + r.height / 2;
          let pixels = 0;
          for (let y = meio - 40; y <= meio + 40; y += 1) {
            if (el.contains(document.elementFromPoint(x, y))) {
              pixels += 1;
            }
          }
          return pixels;
        });
        expect(altura).toBeGreaterThanOrEqual(44);
      }
    });
  }
});
