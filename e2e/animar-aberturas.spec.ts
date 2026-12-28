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
 * **O que abre e fecha se move, em vez de pular** (ANI-01 e ANI-02).
 *
 * Cada percurso lê a tela a cada quadro enquanto a animação corre: o que fica
 * embaixo passa por posições entre a antiga e a nova, e termina exatamente na
 * nova. Nomes e valores genéricos (AD-009).
 */

const MAIO = "2027-05";
const MARCO = "2027-03";

let pool: Pool;
let base: CadastroBase;

test.beforeAll(async () => {
  pool = criarPoolDeTeste();
  await recriarBancoDeTeste(pool);
  await limparDados(pool);
  base = await semearCadastroBase(pool);
  for (let n = 1; n <= 8; n += 1) {
    const { rows } = await pool.query<{ id: string }>(
      "INSERT INTO categoria (nome) VALUES ($1) RETURNING id",
      [`Categoria ${n}`],
    );
    await inserir({
      descricao: `Item ${n}`,
      mes: MARCO,
      centavos: n * 100,
      categoriaId: rows[0]?.id ?? null,
    });
  }
  for (let n = 1; n <= 4; n += 1) {
    await semearParcela(`Compra parcelada ${n}`, MAIO, n, 10);
  }
  await inserir({ descricao: "Compra avulsa", mes: MAIO, centavos: 1, noCartao: true });
  await inserir({ descricao: "Gasto na conta", mes: MAIO, centavos: 100 });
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

async function abrir(page: Page, caminho: string): Promise<void> {
  await page.goto(caminho);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
}

/**
 * Aciona o botão e lê, a cada quadro por 600 ms, o topo de `observado`
 * contado do alto da página, para a rolagem não entrar na conta. O clique é
 * dado dentro da página, para o primeiro quadro não se perder.
 */
async function posicoes(
  botao: Locator,
  observado: Locator,
  cliques = 1,
): Promise<ReadonlyArray<number>> {
  const alvo = await observado.elementHandle();
  if (alvo === null) {
    throw new Error("o elemento observado não está na página");
  }
  return botao.evaluate(
    async (el, { alvo, cliques }) => {
      const topo = () => Math.round((alvo as Element).getBoundingClientRect().top + window.scrollY);
      const lidas = [topo()];
      (el as HTMLElement).click();
      const inicio = performance.now();
      let faltam = cliques - 1;
      while (performance.now() - inicio < 600) {
        await new Promise((pronto) => requestAnimationFrame(pronto));
        lidas.push(topo());
        if (faltam > 0 && performance.now() - inicio > 60) {
          faltam -= 1;
          (el as HTMLElement).click();
        }
      }
      return lidas;
    },
    { alvo, cliques },
  );
}

/** Quantas posições diferentes há estritamente entre a primeira e a última. */
function intermediarias(lidas: ReadonlyArray<number>): number {
  const de = lidas[0] ?? 0;
  const ate = lidas.at(-1) ?? 0;
  return new Set(lidas.filter((y) => y > Math.min(de, ate) && y < Math.max(de, ate))).size;
}

/** Vai num sentido só: nenhum quadro volta, nem no fim, quando o conteúdo sai. */
function semTranco(lidas: ReadonlyArray<number>): void {
  const sentido = Math.sign((lidas.at(-1) ?? 0) - (lidas[0] ?? 0));
  for (const [posicao, y] of lidas.entries()) {
    const antes = lidas[posicao - 1] ?? y;
    expect((y - antes) * sentido, `quadro ${posicao}: ${lidas.join(" ")}`).toBeGreaterThanOrEqual(
      -1,
    );
  }
  /* Os últimos quadros da curva são lentos: um salto ali é o conteúdo saindo. */
  const mudancas = lidas.flatMap((y, i) =>
    i > 0 && y !== lidas[i - 1] ? [y - (lidas[i - 1] ?? y)] : [],
  );
  expect(Math.abs(mudancas.at(-1) ?? 0), lidas.join(" ")).toBeLessThanOrEqual(8);
}

for (const [largura, altura] of [
  [390, 844],
  [1280, 900],
] as const) {
  test.describe(`em ${largura} px`, () => {
    test.use({ viewport: { width: largura, height: altura } });

    const regiao = (page: Page, name: string) => page.getByRole("region", { name });

    /** A página já responde: o menu de uma linha abre e fecha. */
    async function pronta(page: Page): Promise<void> {
      const menu = page.getByRole("button", { name: "Mais ações para Gasto na conta" });
      await expect(async () => {
        await menu.click();
        await expect(menu).toHaveAttribute("aria-expanded", "true", { timeout: 500 });
      }).toPass();
      await page.keyboard.press("Escape");
      await expect(menu).toHaveAttribute("aria-expanded", "false");
    }

    for (const [nome, observado] of [
      ["Cartão de Crédito", "bloco"],
      ["Parcelados", "grupo"],
    ] as const) {
      test(`fechar e abrir "${nome}" leva junto o que vem embaixo, sem pular (ANI-01, ACs 1 e 2)`, async ({
        page,
      }) => {
        await abrir(page, `/${MAIO}/lancamentos`);
        await pronta(page);
        const cartao = regiao(page, "Cartão de Crédito");
        const botao = cartao.getByRole("button", { name: nome, exact: true });
        const embaixo = [regiao(page, "Gastos do Mês")];
        if (observado === "grupo") {
          embaixo.push(cartao.getByRole("rowheader", { name: /^Avulsos/ }));
        }

        for (const alvo of embaixo) {
          const fechando = await posicoes(botao, alvo);
          await expect(botao).toHaveAttribute("aria-expanded", "false");
          expect(intermediarias(fechando), fechando.join(" ")).toBeGreaterThanOrEqual(3);
          semTranco(fechando);

          const abrindo = await posicoes(botao, alvo);
          await expect(botao).toHaveAttribute("aria-expanded", "true");
          expect(intermediarias(abrindo), abrindo.join(" ")).toBeGreaterThanOrEqual(3);
          expect(abrindo.at(-1)).toBe(fechando[0]);
          semTranco(abrindo);
        }
      });
    }

    test("dois toques seguidos voltam ao começo, sem resto da animação (ANI-01, AC 3)", async ({
      page,
    }) => {
      await abrir(page, `/${MAIO}/lancamentos`);
      await pronta(page);
      const botao = page.getByRole("button", { name: "Parcelados", exact: true });

      const lidas = await posicoes(botao, regiao(page, "Gastos do Mês"), 2);

      expect(lidas.at(-1)).toBe(lidas[0]);
      await expect(botao).toHaveAttribute("aria-expanded", "true");
      expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
    });

    test("com movimento reduzido, a troca é num quadro só (ANI-01, AC 4)", async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await abrir(page, `/${MAIO}/lancamentos`);
      await pronta(page);

      const lidas = await posicoes(
        page.getByRole("button", { name: "Parcelados", exact: true }),
        regiao(page, "Gastos do Mês"),
      );

      expect(intermediarias(lidas), lidas.join(" ")).toBe(0);
      expect(lidas.at(-1)).toBeLessThan(lidas[0] ?? 0);
    });

    test('o menu "⋯" aparece descendo e termina no lugar (ANI-02, AC 1)', async ({ page }) => {
      await abrir(page, `/${MAIO}/lancamentos`);
      await pronta(page);
      const menu = page.getByRole("button", { name: "Mais ações para Compra avulsa" });

      const opacidades = await menu.evaluate(async (el) => {
        (el as HTMLElement).click();
        const lidas: number[] = [];
        const inicio = performance.now();
        while (performance.now() - inicio < 400) {
          await new Promise((pronto) => requestAnimationFrame(pronto));
          const painel = document.getElementById(el.getAttribute("aria-controls") ?? "");
          if (painel !== null) {
            lidas.push(Number(getComputedStyle(painel).opacity));
          }
        }
        return lidas;
      });

      expect(opacidades.some((o) => o > 0 && o < 1)).toBe(true);
      expect(opacidades.at(-1)).toBe(1);
    });
  });
}

test("no celular, as outras categorias se revelam e o botão desce junto (ANI-01, ACs 1 e 2)", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await abrir(page, `/${MARCO}`);
  const botao = page.getByRole("button", { name: /^Ver (as outras|só as)/ });
  await expect(async () => {
    await botao.click();
    await expect(botao).toHaveAttribute("aria-expanded", "true", { timeout: 500 });
  }).toPass();
  await expect.poll(() => page.evaluate(() => document.getAnimations().length)).toBe(0);

  const fechando = await posicoes(botao, botao);
  const abrindo = await posicoes(botao, botao);

  for (const lidas of [fechando, abrindo]) {
    expect(intermediarias(lidas), lidas.join(" ")).toBeGreaterThanOrEqual(3);
    semTranco(lidas);
  }
  expect(abrindo.at(-1)).toBe(fechando[0]);
});

test('no computador, "+N categorias" abre a coleção com a lista descendo junto (ANI-02, AC 2)', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1024, height: 900 });
  await abrir(page, `/${MARCO}/lancamentos`);
  const botao = page.getByRole("button", { name: /^(\+\d+ categorias?|Mostrar menos)$/ });
  await expect(async () => {
    await botao.click();
    await expect(botao).toHaveAttribute("aria-expanded", "true", { timeout: 500 });
  }).toPass();
  await expect.poll(() => page.evaluate(() => document.getAnimations().length)).toBe(0);

  const bloco = page.getByRole("region", { name: "Gastos do Mês" });
  const fechando = await posicoes(botao, bloco);
  const abrindo = await posicoes(botao, bloco);

  for (const lidas of [fechando, abrindo]) {
    expect(intermediarias(lidas), lidas.join(" ")).toBeGreaterThanOrEqual(3);
    semTranco(lidas);
  }
});
