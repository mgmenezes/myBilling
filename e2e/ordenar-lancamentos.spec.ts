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
 * **A ordem da lista e o cartão de cada compra, de ponta a ponta** (ORD-01,
 * ORD-02).
 *
 * Cinco compras no cartão em março de 2027, em dois cartões, um deles
 * arquivado e de nome comprido. As datas contrariam as outras duas ordens, e as
 * parcelas que faltam contrariam o nome, para nenhuma passar por acaso. Só a tela prova que a página usa o cookie, que ele
 * atravessa meses, e que a coluna nova cabe (AD-009 nos nomes e valores).
 */

const MARCO = "2027-03";
const ABRIL = "2027-04";
const ARQUIVADO = "Cartão Preto de nome bem comprido";

/** Na ordem de data. `parcela` é [número, total]. */
const COMPRAS = [
  { descricao: "Zebra", dia: 1, parcela: null, arquivado: true },
  { descricao: "Curso", dia: 2, parcela: [3, 4], arquivado: false },
  { descricao: "Bota", dia: 3, parcela: [1, 4], arquivado: true },
  { descricao: "abelha", dia: 4, parcela: null, arquivado: false },
  { descricao: "Água", dia: 5, parcela: [2, 2], arquivado: false },
] as const;

/** Parcelas 2/12 de R$ 1.234,56, uma em cada cartão: o que mais ocupa a linha. */
const VENCIDO = { mes: "2026-03", descricao: "Compra onze" };
const A_VENCER = { mes: "2027-07", descricao: "Compra de vinte letr" };

/*
 * O bloco do Cartão lista "Parcelados" e depois "Avulsos", e a ordem vale
 * dentro de cada grupo (CCG-02): as três parcelas primeiro, as duas compras
 * avulsas depois. Entre as parcelas, data, parcelas que faltam e nome dão três
 * sequências diferentes; entre as avulsas, a data contraria o nome.
 */
const POR_DATA = ["Curso", "Bota", "Água", "Zebra", "abelha"];
const POR_PARCELAS = ["Água", "Curso", "Bota", "abelha", "Zebra"];
const POR_NOME = ["Água", "Bota", "Curso", "abelha", "Zebra"];

let pool: Pool;
let base: CadastroBase;

test.beforeAll(async () => {
  pool = criarPoolDeTeste();
  await recriarBancoDeTeste(pool);
  await limparDados(pool);
  base = await semearCadastroBase(pool);
  const { rows } = await pool.query<{ id: string }>(
    `INSERT INTO meio_pagamento (nome, tipo, gera_fatura, dia_fechamento, dia_vencimento, arquivado_em)
     VALUES ($1, 'CARTAO_CREDITO', true, 25, 5, now()) RETURNING id`,
    [ARQUIVADO],
  );
  for (const compra of COMPRAS) {
    await semear(compra, compra.arquivado ? (rows[0]?.id ?? "") : base.cartaoId);
  }
  for (const cheio of [VENCIDO, A_VENCER]) {
    for (const meioId of [base.cartaoId, rows[0]?.id ?? ""]) {
      await semearLinhaCheia(cheio, meioId);
    }
  }
  for (const [descricao, mes] of [
    ["Pera", MARCO],
    ["Uva", ABRIL],
    ["Banana", ABRIL],
  ]) {
    await inserir(`${descricao}`, `${mes}`, 10, base.contaId, null, null);
  }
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

async function inserir(
  descricao: string,
  mes: string,
  dia: number,
  meioId: string,
  compraId: string | null,
  numero: number | null,
  centavos = 1000,
): Promise<void> {
  await pool.query(
    `INSERT INTO movimento (natureza, origem, descricao, competencia, data_evento, valor_centavos,
       usuario_id, meio_pagamento_id, compra_id, numero_parcela)
     VALUES ('DESPESA', $1, $2, $3, $4, $9, $5, $6, $7, $8)`,
    [
      compraId === null ? "AVULSO" : "PARCELA",
      descricao,
      `${mes}-01`,
      `${mes}-${String(dia).padStart(2, "0")}`,
      base.usuarioId,
      meioId,
      compraId,
      numero,
      centavos,
    ],
  );
}

/** A compra com todas as parcelas, da vista em março até a última. */
async function semear(compra: (typeof COMPRAS)[number], meioId: string): Promise<void> {
  if (compra.parcela === null) {
    await inserir(compra.descricao, MARCO, compra.dia, meioId, null, null);
    return;
  }
  const [numero, total] = compra.parcela;
  const { rows } = await pool.query<{ id: string }>(
    `INSERT INTO compra_parcelada
       (descricao, modo_entrada, valor_total_centavos, qtd_parcelas, parcela_inicial,
        competencia_compra, politica_residuo, valor_amortizado_anterior_centavos,
        usuario_id, meio_pagamento_id, idempotency_key)
     VALUES ($1, 'VALOR_PARCELA', $2, $3, $4, '2026-12-01', 'PRIMEIRAS', $5, $6, $7, $1)
     RETURNING id`,
    [compra.descricao, total * 1000, total, numero, (numero - 1) * 1000, base.usuarioId, meioId],
  );
  for (let n = numero; n <= total; n += 1) {
    const mes = `2027-${String(3 + n - numero).padStart(2, "0")}`;
    await inserir(compra.descricao, mes, compra.dia, meioId, rows[0]?.id ?? "", n);
  }
}

async function semearLinhaCheia({ mes, descricao }: typeof VENCIDO, meioId: string): Promise<void> {
  const { rows } = await pool.query<{ id: string }>(
    `INSERT INTO compra_parcelada
       (descricao, modo_entrada, valor_total_centavos, qtd_parcelas, parcela_inicial,
        competencia_compra, politica_residuo, valor_amortizado_anterior_centavos,
        usuario_id, meio_pagamento_id, idempotency_key)
     VALUES ($1, 'VALOR_PARCELA', $2, 12, 2, $3, 'PRIMEIRAS', $4, $5, $6, $7)
     RETURNING id`,
    [descricao, 12 * 123456, `${mes}-01`, 123456, base.usuarioId, meioId, `${mes}-${meioId}`],
  );
  /* As dez seguintes existem: sem elas a linha diria "última", que é mais curto. */
  const [ano, primeiro] = mes.split("-").map(Number) as [number, number];
  for (let n = 2; n <= 12; n += 1) {
    const indice = ano * 12 + primeiro - 1 + n - 2;
    const competencia = `${Math.floor(indice / 12)}-${String((indice % 12) + 1).padStart(2, "0")}`;
    await inserir(descricao, competencia, 5, meioId, rows[0]?.id ?? "", n, 123456);
  }
}

async function abrir(page: Page, caminho: string): Promise<void> {
  await page.goto(caminho);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
}

function bloco(page: Page, nome: string): Locator {
  return page.getByRole("region", { name: nome });
}

/** O texto da descrição, sem a parcela: o primeiro nó de texto da célula. */
async function esperarOrdem(page: Page, nome: string, ordem: ReadonlyArray<string>) {
  await expect
    .poll(() =>
      bloco(page, nome)
        .locator("tbody tr td:first-child")
        .evaluateAll((celulas) => celulas.map((celula) => celula.firstChild?.textContent)),
    )
    .toEqual(ordem);
}

function ordenarPor(page: Page): Locator {
  return page.locator("#cartao-de-filtros").getByLabel("Ordenar por");
}

test("a ordem escolhida vale na hora, no filtro, depois de recarregar e em outro mês (ORD-01, ACs 1 a 11)", async ({
  page,
}) => {
  await abrir(page, `/${MARCO}/lancamentos`);
  const contagem = page.locator("#cartao-de-filtros").getByRole("status");
  await expect(ordenarPor(page)).toHaveValue("DATA");
  await esperarOrdem(page, "Cartão de Crédito", POR_DATA);
  await expect(contagem).toHaveText("6 lançamentos. Total R$ 60,00");

  await ordenarPor(page).selectOption({ label: "Parcelas acabando" });
  await esperarOrdem(page, "Cartão de Crédito", POR_PARCELAS);
  await expect(contagem).toHaveText("6 lançamentos. Total R$ 60,00");
  await expect(page).toHaveURL(new RegExp(`/${MARCO}/lancamentos$`));

  await page.reload();
  await expect(ordenarPor(page)).toHaveValue("PARCELAS");
  await esperarOrdem(page, "Cartão de Crédito", POR_PARCELAS);

  await ordenarPor(page).selectOption({ label: "Nome (A a Z)" });
  await esperarOrdem(page, "Cartão de Crédito", POR_NOME);

  await page
    .locator("#cartao-de-filtros")
    .getByLabel("Meio de pagamento")
    .selectOption(base.cartaoId);
  await esperarOrdem(page, "Cartão de Crédito", ["Água", "Curso", "abelha"]);

  await page.getByRole("link", { name: /^Próximo mês/ }).click();
  await expect(page).toHaveURL(new RegExp(`/${ABRIL}/lancamentos$`));
  await expect(ordenarPor(page)).toHaveValue("NOME");
  await esperarOrdem(page, "Gastos do Mês", ["Banana", "Uva"]);
});

/** O nome do cartão que a pessoa vê na linha: nem zero, nem dois. */
async function cartaoVisivel(page: Page, descricao: string): Promise<string> {
  const linha = bloco(page, "Cartão de Crédito")
    .locator("tbody tr")
    .filter({ has: page.locator("td:first-child", { hasText: new RegExp(`^${descricao}( |$)`) }) });
  const visiveis = linha.getByText(/^Cartão /).filter({ visible: true });
  await expect(visiveis).toHaveCount(1);
  return (await visiveis.textContent()) ?? "";
}

for (const largura of [360, 768, 1024, 1280, 1440, 1920]) {
  test(`em ${largura} px, cada compra diz o cartão dela uma vez, inclusive o arquivado, e a coluna cabe (ORD-02)`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    await abrir(page, `/${MARCO}/lancamentos`);

    for (const { descricao, arquivado } of COMPRAS) {
      expect(await cartaoVisivel(page, descricao), descricao).toBe(
        arquivado ? ARQUIVADO : "Cartão Roxo",
      );
    }
    await expect(bloco(page, "Gastos do Mês").getByText(/^(Cartão|Conta) /)).toHaveCount(0);

    if (largura >= 1024) {
      const colunas = ["Descrição", "Categoria", "Cartão", "Data", "Situação", "Valor"];
      await expect(bloco(page, "Cartão de Crédito").getByRole("columnheader")).toHaveText(
        colunas.filter((coluna) => largura >= 1280 || coluna !== "Cartão"),
      );
      const medida = await page.evaluate(() => {
        const secao = document.querySelector("#bloco-cartao")?.closest("section");
        const tabela = secao?.querySelector("table");
        return {
          sobra: (tabela?.scrollWidth ?? 1e6) - (secao?.clientWidth ?? 0),
          pagina: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          maisAlta: Math.max(
            ...[...(tabela?.querySelectorAll("tbody tr") ?? [])].map(
              (linha) => linha.getBoundingClientRect().height,
            ),
          ),
        };
      });
      expect(medida.sobra).toBeLessThanOrEqual(0);
      expect(medida.pagina).toBeLessThanOrEqual(0);
      if (largura >= 1280) {
        expect(medida.maisAlta).toBeLessThanOrEqual(48);
      }
    }
  });
}

/** Altura das linhas do bloco do cartão, e quanto a tabela e a página passam da margem. */
async function medirBloco(page: Page) {
  return page.evaluate(() => {
    const secao = document.querySelector("#bloco-cartao")?.closest("section");
    const tabela = secao?.querySelector("table");
    return {
      alturas: [...(tabela?.querySelectorAll("tbody tr") ?? [])].map(
        (linha) => linha.getBoundingClientRect().height,
      ),
      sobra: (tabela?.scrollWidth ?? 1e6) - (secao?.clientWidth ?? 0),
      pagina: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    };
  });
}

for (const largura of [1280, 1440, 1536, 1640, 1920]) {
  test(`em ${largura} px, a parcela vencida e a de nome comprido continuam numa linha só (ORD-02, AC 7; DENS-01, AC 1)`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    for (const { mes, descricao } of [VENCIDO, A_VENCER]) {
      await abrir(page, `/${mes}/lancamentos`);
      await expect(bloco(page, "Cartão de Crédito").getByText("Vencido")).toHaveCount(
        mes === VENCIDO.mes ? 2 : 0,
      );

      await expect(bloco(page, "Cartão de Crédito").getByText("2/12 · faltam 10")).toHaveCount(2);

      const fechado = await medirBloco(page);
      expect(fechado.alturas, mes).toHaveLength(2);
      expect(Math.max(...fechado.alturas), mes).toBeLessThanOrEqual(48);
      expect(fechado.sobra, mes).toBeLessThanOrEqual(0);

      await bloco(page, "Cartão de Crédito")
        .getByRole("button", { name: new RegExp(`valor de ${descricao}`) })
        .first()
        .click();
      await expect(page.getByLabel(`Valor de ${descricao}`)).toBeVisible();
      const aberto = await medirBloco(page);
      expect(aberto.sobra, `${mes}, campo aberto`).toBeLessThanOrEqual(0);
      expect(aberto.pagina, `${mes}, campo aberto`).toBeLessThanOrEqual(0);
    }
  });
}
