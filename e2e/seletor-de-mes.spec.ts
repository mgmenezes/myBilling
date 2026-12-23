import { expect, type Page, test } from "@playwright/test";
import type { Pool } from "pg";
import {
  criarPoolDeTeste,
  limparDados,
  recriarBancoDeTeste,
  semearCadastroBase,
} from "@/infrastructure/db/testing/banco-de-teste";

/**
 * **O seletor de mês cabe numa linha, do celular ao monitor.** Quando quebrava
 * em duas, o pill virava uma elipse por cima dos próprios controles. Layout se
 * prova no navegador, com a caixa medida de cada controle.
 *
 * Setembro é o mês de nome mais largo entre os que o campo mostra.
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

for (const largura of [360, 390, 640, 768, 1280]) {
  test(`em ${largura} px, os cinco controles ficam numa linha, dentro do pill e sem cortar o mês`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: largura, height: 850 });
    await entrar(page);
    await page.goto("/2027-09");

    const pill = page.getByRole("navigation", { name: "Navegação entre meses" });
    const mes = pill.getByLabel("Mês", { exact: true });
    const controles = [
      pill.getByRole("link", { name: /^Mês anterior/ }),
      mes,
      pill.getByLabel("Ano"),
      pill.getByRole("link", { name: /^Próximo mês/ }),
      pill.getByRole("link", { name: /^Ir para o mês atual/ }),
    ];
    await expect(pill).toBeVisible();
    const moldura = await pill.boundingBox();
    const caixas = await Promise.all(controles.map((controle) => controle.boundingBox()));
    if (moldura === null || caixas.some((caixa) => caixa === null)) {
      throw new Error("um controle do seletor não está visível");
    }

    let fimDoAnterior = moldura.x;
    for (const caixa of caixas) {
      if (caixa === null) {
        continue;
      }
      expect(caixa.height).toBeGreaterThanOrEqual(44);
      expect(caixa.width).toBeGreaterThanOrEqual(44);
      expect(Math.abs(caixa.y + caixa.height / 2 - (moldura.y + moldura.height / 2))).toBeLessThan(
        1,
      );
      expect(caixa.x).toBeGreaterThanOrEqual(fimDoAnterior);
      fimDoAnterior = caixa.x + caixa.width;
    }
    /* A folga da direita é pelo menos a da esquerda: nada encosta na curva. */
    const folga = (caixas[0]?.x ?? 0) - moldura.x;
    expect(moldura.x + moldura.width - fimDoAnterior).toBeGreaterThanOrEqual(folga - 0.5);

    const { texto, espaco } = await mes.evaluate((campo: HTMLSelectElement) => {
      const estilo = getComputedStyle(campo);
      const contexto = document.createElement("canvas").getContext("2d");
      if (contexto === null) {
        throw new Error("sem canvas para medir o texto");
      }
      contexto.font = `${estilo.fontWeight} ${estilo.fontSize} ${estilo.fontFamily}`;
      return {
        texto: contexto.measureText("Setembro").width,
        espaco:
          campo.clientWidth -
          Number.parseFloat(estilo.paddingLeft) -
          Number.parseFloat(estilo.paddingRight),
      };
    });
    expect(espaco).toBeGreaterThanOrEqual(texto);
    await expect(pill.getByText("Mês atual", { exact: true })).toBeVisible({
      visible: largura >= 640,
    });
  });
}
