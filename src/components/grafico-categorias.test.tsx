import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { SEM_CATEGORIA } from "@/application/mes/filtrar-lancamentos";
import type { Competencia } from "@/domain";
import { type FatiaDeCategoria, GraficoCategorias } from "./grafico-categorias";

/**
 * Testes derivados de LST-04 (ACs 1 a 3) e do Done-when de T7. Cada barra de
 * "Gastos por categoria" leva à lista de Lançamentos do mesmo mês, filtrada
 * por aquela categoria. Os valores são escolhidos pela conta, 3 para 1, para
 * que a porcentagem seja exata (AD-009).
 */

afterEach(cleanup);

const MARCO = "2026-03" as Competencia;
const TITULO = "Gastos por categoria, ordenados do maior para o menor";

const FATIAS: ReadonlyArray<FatiaDeCategoria> = [
  /* Fora de ordem de propósito: o gráfico ordena, e o link segue a fatia. */
  { id: SEM_CATEGORIA, nome: "Sem categoria", valor: 10000, percentual: 2500, cor: null },
  { id: "cat-1", nome: "Categoria Um", valor: 30000, percentual: 7500, cor: "verde" },
];

function montar(fatias: ReadonlyArray<FatiaDeCategoria> = FATIAS) {
  render(<GraficoCategorias titulo={TITULO} competencia={MARCO} fatias={fatias} />);
  return screen.getByRole("list", { name: TITULO });
}

describe("cada barra leva à lista filtrada (LST-04)", () => {
  it("a barra de uma categoria é um link para os lançamentos do mês com o categoriaId dela (AC 1)", () => {
    const grafico = montar();

    const item = within(grafico)
      .getAllByRole("listitem")
      .find((li) => li.textContent?.includes("Categoria Um"));
    if (item === undefined) {
      throw new Error("a barra de Categoria Um não está no gráfico");
    }
    expect(within(item).getByRole("link").getAttribute("href")).toBe(
      "/2026-03/lancamentos?categoriaId=cat-1",
    );
  });

  it("Sem categoria leva a categoriaId=sem-categoria (AC 2)", () => {
    const grafico = montar();

    expect(
      within(grafico)
        .getByRole("link", { name: /^Sem categoria/ })
        .getAttribute("href"),
    ).toBe("/2026-03/lancamentos?categoriaId=sem-categoria");
  });

  it("o nome acessível do link tem o nome, o valor e a porcentagem (AC 3)", () => {
    const grafico = montar();

    expect(
      within(grafico).getByRole("link", { name: "Categoria Um R$ 300,00 75,00%" }),
    ).toBeDefined();
    expect(
      within(grafico).getByRole("link", { name: "Sem categoria R$ 100,00 25,00%" }),
    ).toBeDefined();
  });

  it("uma barra, um link, na ordem do maior para o menor (AC 1)", () => {
    const grafico = montar();

    expect(
      within(grafico)
        .getAllByRole("link")
        .map((link) => link.getAttribute("href")),
    ).toEqual([
      "/2026-03/lancamentos?categoriaId=cat-1",
      "/2026-03/lancamentos?categoriaId=sem-categoria",
    ]);
  });
});

/**
 * Testes derivados de COR-03 (ACs 5 a 7), COR-02 (AC 5) e do Done-when de T5.
 * Cada barra tem a cor da própria categoria; o trilho continua neutro, e o
 * grupo sem categoria e a categoria removida continuam na barra neutra. A
 * barra é procurada dentro do link da linha dela (L-018).
 */
describe("a barra na cor da categoria (COR-03, AC 5)", () => {
  /** O link da linha cujo nome acessível começa pelo nome da fatia. */
  function linhaDe(grafico: HTMLElement, nome: string): HTMLElement {
    return within(grafico).getByRole("link", { name: new RegExp(`^${nome} `) });
  }

  /** A barra é o elemento com a largura proporcional; o trilho é quem a contém. */
  function barraDe(linha: HTMLElement): HTMLElement {
    const barra = linha.querySelector<HTMLElement>("[style*='width']");
    if (barra === null) {
      throw new Error("a linha não tem barra");
    }
    return barra;
  }

  const classes = (elemento: HTMLElement | null) => elemento?.className.split(/\s+/) ?? [];

  const TRES: ReadonlyArray<FatiaDeCategoria> = [
    { id: "cat-1", nome: "Categoria Um", valor: 30000, percentual: 6000, cor: "verde" },
    { id: "cat-2", nome: "Categoria Dois", valor: 15000, percentual: 3000, cor: "roxo" },
    { id: SEM_CATEGORIA, nome: "Sem categoria", valor: 5000, percentual: 1000, cor: null },
  ];

  it("cada barra tem a classe de barra da própria cor, no lugar da neutra", () => {
    const grafico = montar(TRES);

    const um = classes(barraDe(linhaDe(grafico, "Categoria Um")));
    expect(um).toContain("bg-cat-verde-barra");
    expect(um).not.toContain("bg-grafico-barra");
    expect(classes(barraDe(linhaDe(grafico, "Categoria Dois")))).toContain("bg-cat-roxo-barra");
  });

  it("o trilho continua neutro em toda linha", () => {
    const grafico = montar(TRES);

    for (const nome of ["Categoria Um", "Categoria Dois", "Sem categoria"]) {
      const trilho = classes(barraDe(linhaDe(grafico, nome)).parentElement);
      expect(trilho).toContain("bg-grafico-trilho");
      expect(trilho.some((classe) => classe.startsWith("bg-cat-"))).toBe(false);
    }
  });

  it.each([["Sem categoria"], ["Categoria removida"]])(
    "%s fica na barra neutra de hoje (COR-02, AC 5)",
    (nome) => {
      const grafico = montar([
        { id: "cat-1", nome: "Categoria Um", valor: 30000, percentual: 7500, cor: "verde" },
        { id: "cat-x", nome, valor: 10000, percentual: 2500, cor: null },
      ]);

      const barra = classes(barraDe(linhaDe(grafico, nome)));
      expect(barra).toContain("bg-grafico-barra");
      expect(barra.some((classe) => classe.startsWith("bg-cat-"))).toBe(false);
    },
  );

  it("o nome acessível do link não ganha o nome da cor (COR-03, AC 6)", () => {
    const grafico = montar(TRES);

    expect(
      within(grafico)
        .getAllByRole("link")
        .map((link) => link.textContent),
    ).toEqual([
      "Categoria Um R$ 300,00 60,00%",
      "Categoria Dois R$ 150,00 30,00%",
      "Sem categoria R$ 50,00 10,00%",
    ]);
  });
});

describe("o estouro continua por ícone e texto (COR-03, AC 7)", () => {
  function linha(grafico: HTMLElement): HTMLElement {
    return within(grafico).getByRole("link", { name: /^Categoria Um/ });
  }

  it("acima do limite: ícone e texto na linha, e a barra fica na cor da categoria", () => {
    const grafico = montar([
      {
        id: "cat-1",
        nome: "Categoria Um",
        valor: 30000,
        percentual: 10000,
        limite: 20000,
        cor: "laranja",
      },
    ]);

    const link = linha(grafico);
    expect(within(link).getByText("acima do limite")).toBeDefined();
    expect(link.querySelector("svg[aria-hidden='true']")).not.toBeNull();
    const barra = link.querySelector<HTMLElement>("[style*='width']")?.className.split(/\s+/);
    expect(barra).toContain("bg-cat-laranja-barra");
    expect(barra?.some((classe) => classe.includes("negativo"))).toBe(false);
  });

  it("a barra estourada tem exatamente as classes da mesma barra dentro do limite", () => {
    const fatia: FatiaDeCategoria = {
      id: "cat-1",
      nome: "Categoria Um",
      valor: 30000,
      percentual: 10000,
      cor: "laranja",
    };

    const dentro = linha(montar([{ ...fatia, limite: 40000 }]));
    const classesDentro = dentro.querySelector("[style*='width']")?.className;
    expect(within(dentro).queryByText("acima do limite")).toBeNull();
    cleanup();

    const estourada = linha(montar([{ ...fatia, limite: 20000 }]));
    expect(estourada.querySelector("[style*='width']")?.className).toBe(classesDentro);
  });
});

/**
 * CCG-01: no celular a seção é curta. A faixa do alto mostra a composição, as
 * linhas além das cinco maiores esperam o botão, e nada disso entra no nome
 * acessível das linhas.
 *
 * O jsdom não aplica as classes de largura de tela: o que some e o que cabe é
 * medido no navegador, em `e2e/categorias-e-cartao.spec.ts`. Aqui se prova a
 * estrutura: o que a faixa tem, o que o botão diz e o que ele controla.
 *
 * Os valores são potências de dois, e as porcentagens somam 100,00% (AD-009).
 */
describe("a seção curta do celular (CCG-01)", () => {
  const SETE: ReadonlyArray<FatiaDeCategoria> = [
    /* Fora de ordem de propósito: quem ordena é o gráfico. */
    { id: "cat-g", nome: "Categoria G", valor: 100, percentual: 100, cor: "marrom" },
    { id: "cat-a", nome: "Categoria A", valor: 6400, percentual: 5000, cor: "verde" },
    { id: "cat-c", nome: "Categoria C", valor: 1600, percentual: 1300, cor: "roxo" },
    { id: "cat-b", nome: "Categoria B", valor: 3200, percentual: 2500, cor: "azul" },
    { id: SEM_CATEGORIA, nome: "Sem categoria", valor: 800, percentual: 600, cor: null },
    { id: "cat-e", nome: "Categoria E", valor: 400, percentual: 300, cor: "rosa" },
    { id: "cat-f", nome: "Categoria F", valor: 200, percentual: 200, cor: "ciano" },
  ];
  const CINCO = SETE.filter((fatia) => fatia.id !== "cat-f" && fatia.id !== "cat-g");

  function segmentos(): ReadonlyArray<HTMLElement> {
    return [...document.querySelectorAll<HTMLElement>("[data-faixa] [data-segmento]")];
  }

  const classes = (elemento: Element | null | undefined) => elemento?.className.split(/\s+/) ?? [];

  it("a faixa tem um segmento para cada uma das cinco maiores, do maior para o menor (AC 1)", () => {
    montar(SETE);

    expect(
      segmentos()
        .slice(0, 5)
        .map((s) => s.dataset.segmento),
    ).toEqual(["cat-a", "cat-b", "cat-c", SEM_CATEGORIA, "cat-e"]);
  });

  it("cada segmento cresce na medida da porcentagem da categoria, e tem a cor dela (AC 1)", () => {
    montar(SETE);

    const [a, b, c] = segmentos();
    expect(a?.style.flexGrow).toBe("5000");
    expect(b?.style.flexGrow).toBe("2500");
    expect(c?.style.flexGrow).toBe("1300");
    expect(classes(a)).toContain("bg-cat-verde-barra");
    expect(classes(b)).toContain("bg-cat-azul-barra");
    expect(classes(c)).toContain("bg-cat-roxo-barra");
  });

  it("com mais de cinco, a faixa fecha com um segmento neutro na medida somada das demais (AC 2)", () => {
    montar(SETE);

    const ultimo = segmentos().at(-1);
    /* As sete e o neutro: as duas de fora e o neutro se revezam pelo botão. */
    expect(segmentos()).toHaveLength(8);
    expect(ultimo?.dataset.segmento).toBe("outras");
    expect(ultimo?.style.flexGrow).toBe("300");
    expect(classes(ultimo).some((classe) => classe.startsWith("bg-cat-"))).toBe(false);
  });

  it("as que passam das cinco têm segmento próprio, na cor delas, para a faixa aberta (AC 5)", () => {
    montar(SETE);

    const [f, g] = segmentos().slice(5, 7);
    expect([f?.dataset.segmento, g?.dataset.segmento]).toEqual(["cat-f", "cat-g"]);
    expect(f?.style.flexGrow).toBe("200");
    expect(classes(f)).toContain("bg-cat-ciano-barra");
    expect(classes(g)).toContain("bg-cat-marrom-barra");
  });

  it("o botão diz quantas ficaram de fora, quanto somam e que parte são (AC 4)", () => {
    montar(SETE);

    expect(screen.getByRole("button", { name: "Ver as outras 2 R$ 3,00 3,00%" })).toBeDefined();
  });

  it("o botão começa fechado e aponta para a lista das categorias (AC 9)", () => {
    const grafico = montar(SETE);

    const botao = screen.getByRole("button", { name: /^Ver as outras 2 / });
    expect(botao.getAttribute("aria-expanded")).toBe("false");
    expect(botao.getAttribute("aria-controls")).toBe(grafico.id);
    expect(grafico.id).not.toBe("");
  });

  it('acionado, o botão vira "Ver só as 5 maiores" e diz que está aberto; de novo, volta (ACs 5 e 6)', async () => {
    montar(SETE);

    await userEvent.click(screen.getByRole("button", { name: /^Ver as outras 2 / }));

    const aberto = screen.getByRole("button", { name: "Ver só as 5 maiores" });
    expect(aberto.getAttribute("aria-expanded")).toBe("true");
    expect(screen.queryByRole("button", { name: /^Ver as outras/ })).toBeNull();

    await userEvent.click(aberto);

    expect(
      screen
        .getByRole("button", { name: "Ver as outras 2 R$ 3,00 3,00%" })
        .getAttribute("aria-expanded"),
    ).toBe("false");
  });

  it("as sete continuam na lista, na ordem do maior para o menor, com o link de cada uma (ACs 5 e 8)", () => {
    const grafico = montar(SETE);

    expect(
      within(grafico)
        .getAllByRole("link")
        .map((link) => link.getAttribute("href")),
    ).toEqual(
      ["cat-a", "cat-b", "cat-c", SEM_CATEGORIA, "cat-e", "cat-f", "cat-g"].map(
        (id) => `/2026-03/lancamentos?categoriaId=${id}`,
      ),
    );
  });

  it("com cinco categorias não há botão nem segmento neutro (AC 7)", () => {
    montar(CINCO);

    expect(screen.queryByRole("button")).toBeNull();
    expect(segmentos().map((s) => s.dataset.segmento)).toEqual([
      "cat-a",
      "cat-b",
      "cat-c",
      SEM_CATEGORIA,
      "cat-e",
    ]);
  });

  it("o nome acessível da linha continua sendo nome, valor e porcentagem (AC 8)", () => {
    const grafico = montar(SETE);

    expect(
      within(grafico).getByRole("link", { name: "Categoria A R$ 64,00 50,00%" }),
    ).toBeDefined();
    expect(
      within(grafico).getByRole("link", { name: "Sem categoria R$ 8,00 6,00%" }),
    ).toBeDefined();
  });

  it("a faixa e a placa de cada linha ficam fora do leitor de tela (AC 9)", () => {
    const grafico = montar(SETE);

    expect(document.querySelector("[data-faixa]")?.getAttribute("aria-hidden")).toBe("true");
    const placas = [...grafico.querySelectorAll("[data-placa]")];
    expect(placas).toHaveLength(7);
    expect(placas.every((placa) => placa.getAttribute("aria-hidden") === "true")).toBe(true);
  });

  it("Sem categoria fica na neutra na placa e no segmento; a categoria, na cor dela (AC 10)", () => {
    const grafico = montar(SETE);

    const placa = (id: string) => classes(grafico.querySelector(`[data-placa="${id}"]`));
    const segmento = (id: string) => classes(segmentos().find((s) => s.dataset.segmento === id));
    expect(placa(SEM_CATEGORIA)).toContain("bg-grafico-barra");
    expect(segmento(SEM_CATEGORIA)).toContain("bg-grafico-barra");
    expect(placa("cat-b")).toContain("bg-cat-azul-barra");
    expect(placa("cat-b")).not.toContain("bg-grafico-barra");
  });

  it("Categoria removida também fica na neutra, na placa e no segmento (AC 10)", () => {
    const grafico = montar([
      { id: "cat-a", nome: "Categoria A", valor: 300, percentual: 7500, cor: "verde" },
      { id: "cat-x", nome: "Categoria removida", valor: 100, percentual: 2500, cor: null },
    ]);

    const placa = classes(grafico.querySelector('[data-placa="cat-x"]'));
    const segmento = classes(segmentos().find((s) => s.dataset.segmento === "cat-x"));
    for (const lista of [placa, segmento]) {
      expect(lista).toContain("bg-grafico-barra");
      expect(lista.some((classe) => classe.startsWith("bg-cat-"))).toBe(false);
    }
  });

  it("o mês sem categoria não tem faixa nem botão (Edge Case)", () => {
    render(<GraficoCategorias titulo={TITULO} competencia={MARCO} fatias={[]} />);

    expect(document.querySelector("[data-faixa]")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByText(/Nenhuma despesa categorizada neste mês/)).toBeDefined();
  });
});
