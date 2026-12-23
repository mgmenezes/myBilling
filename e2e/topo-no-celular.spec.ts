import { expect, type Page, test } from "@playwright/test";
import type { Pool } from "pg";
import {
  criarPoolDeTeste,
  limparDados,
  recriarBancoDeTeste,
  semearCadastroBase,
} from "@/infrastructure/db/testing/banco-de-teste";

/**
 * **A barra do topo do celular cabe numa linha** (TRES-01, AC 9), da tela mais
 * estreita até o menu virar coluna, e um nome comprido é cortado em vez de
 * empurrar o resto para baixo. Layout se prova no navegador, com a caixa
 * medida de cada item.
 */

let pool: Pool;

test.beforeAll(async () => {
  pool = criarPoolDeTeste();
  await recriarBancoDeTeste(pool);
  await limparDados(pool);
  await semearCadastroBase(pool);
});

test.afterAll(async () => {
  await pool.end();
});

async function entrar(page: Page): Promise<void> {
  const csrf = await page.request.get("/api/auth/csrf");
  const { csrfToken } = (await csrf.json()) as { csrfToken: string };
  await page.request.post("/api/auth/callback/provedor-de-teste", {
    form: { csrfToken, email: "pessoa-a@example.com", callbackUrl: "/" },
  });
}

for (const largura of [320, 360, 390, 640, 767]) {
  for (const nome of ["Pessoa A", "Pessoa A de Nome Bastante Comprido da Silva"]) {
    test(`em ${largura} px, com o nome "${nome}", o topo fica numa linha`, async ({ page }) => {
      await page.setViewportSize({ width: largura, height: 850 });
      await entrar(page);
      await page.goto("/2026-03");

      const topo = page.getByRole("complementary", { name: "Menu do Jano" });
      const pessoa = topo.getByText("Pessoa A", { exact: true });
      await expect(pessoa).toBeVisible();
      /* Marcado antes de trocar o texto, que é como o locator o encontra. */
      await pessoa.evaluate((paragrafo, texto) => {
        paragrafo.setAttribute("data-testid", "pessoa");
        paragrafo.textContent = texto;
      }, nome);

      const importar = topo.getByRole("button", { name: "Importar planilha" });
      const itens = [
        topo.getByRole("link", { name: "Jano" }),
        importar,
        topo.getByTestId("pessoa"),
        topo.getByRole("group", { name: "Tema da interface" }),
      ];
      const moldura = await topo.boundingBox();
      const caixas = await Promise.all(itens.map((item) => item.boundingBox()));
      if (moldura === null) {
        throw new Error("o topo não está visível");
      }

      let fimDoAnterior = moldura.x;
      for (const caixa of caixas) {
        if (caixa === null) {
          throw new Error("um item do topo não está visível");
        }
        const centro = caixa.y + caixa.height / 2;
        expect(Math.abs(centro - (moldura.y + moldura.height / 2))).toBeLessThan(1.5);
        expect(caixa.x).toBeGreaterThanOrEqual(fimDoAnterior);
        fimDoAnterior = caixa.x + caixa.width;
      }
      expect(fimDoAnterior).toBeLessThanOrEqual(moldura.x + moldura.width - 15);
      expect(moldura.height).toBeLessThan(80);

      const alvo = await importar.boundingBox();
      expect(alvo?.width).toBeGreaterThanOrEqual(44);
      expect(alvo?.height).toBeGreaterThanOrEqual(44);

      await importar.click();
      await expect(page.getByRole("dialog", { name: "Importar planilha" })).toBeVisible();
    });
  }
}
