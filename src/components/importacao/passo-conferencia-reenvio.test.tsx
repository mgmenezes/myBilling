import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PreviaDeReenvioParaATela } from "@/app/actions/importacao";
import type { Cents } from "@/domain";
import { PassoConferenciaReenvio } from "./passo-conferencia-reenvio";
import { previaDeReenvio } from "./previas-de-teste";

/**
 * Testes derivados de REEN-07 (AC 1 a 6), sobre a prévia que `planejarReenvio`
 * monta da fixture sintética de outubro (AD-009).
 */

afterEach(cleanup);

function montar(
  previa: PreviaDeReenvioParaATela,
  { gravando = false, erro = null }: { gravando?: boolean; erro?: string | null } = {},
) {
  const aoAtualizar = vi.fn();
  render(
    <PassoConferenciaReenvio
      previa={previa}
      gravando={gravando}
      erro={erro}
      aoAtualizar={aoAtualizar}
    />,
  );
  return aoAtualizar;
}

/** Cada linha do bloco como a tela a mostra: "nome valor destino". */
function linhasDo(titulo: string): string[] {
  const detalhes = screen.getByText(titulo, { selector: "summary *" }).closest("details");
  if (!detalhes) {
    throw new Error(`bloco "${titulo}" não é abrível`);
  }
  return within(detalhes).getAllByRole("listitem", { hidden: true }).map(textoDoItem);
}

/** As partes do item separadas por espaço; o não separável do dinheiro vira espaço. */
function textoDoItem(item: HTMLElement): string {
  return [...item.children].map((parte) => parte.textContent?.replaceAll("\u00a0", " ")).join(" ");
}

function secao(titulo: string): string[] {
  return within(screen.getByRole("list", { name: titulo }))
    .getAllByRole("listitem")
    .map(textoDoItem);
}

const botao = (nome: string) => screen.getByRole("button", { name: nome }) as HTMLButtonElement;
const confirmacao = () =>
  screen.getByRole("checkbox", { name: "Entendi a diferença, importar mesmo assim" });

describe("PassoConferenciaReenvio — título e totais (REEN-07, AC 1)", () => {
  it('intitula "Atualização de Outubro de 2026" e mantém a comparação com os totais', () => {
    montar(previaDeReenvio());

    expect(screen.getByRole("heading", { name: "Atualização de Outubro de 2026" })).toBeDefined();
    expect(screen.queryByText(/^Conferência de/)).toBeNull();
    const gastos = screen.getByText("Gastos do Mês", { selector: "summary *" }).closest("summary");
    expect(gastos?.textContent?.replaceAll("\u00a0", " ")).toContain("Diverge em R$ 12,00");
  });

  it("com divergência, só atualiza depois da confirmação, que segue junto", async () => {
    const aoAtualizar = montar(previaDeReenvio());
    expect(botao("Atualizar Outubro de 2026").disabled).toBe(true);

    await userEvent.click(confirmacao());
    await userEvent.click(botao("Atualizar Outubro de 2026"));

    expect(aoAtualizar).toHaveBeenCalledWith(true);
  });
});

describe("PassoConferenciaReenvio — o destino de cada linha (REEN-07, AC 2)", () => {
  it("com mês importado depois, os fixos mudam só em outubro", () => {
    montar(previaDeReenvio());

    expect(linhasDo("Fixos")).toEqual([
      "Aluguel R$ 1.500,00 sem mudança",
      "Internet R$ 100,00 valor novo: R$ 90,00 → R$ 100,00",
      "Academia R$ 120,00 sem mudança",
      "Academia R$ 120,00 novo, só em Outubro de 2026",
    ]);
  });

  it("no último mês importado, valem dali em diante", () => {
    montar(previaDeReenvio({ ultimoMes: true }));

    expect(linhasDo("Fixos")).toEqual([
      "Aluguel R$ 1.500,00 sem mudança",
      "Internet R$ 100,00 valor novo a partir de Outubro de 2026: R$ 90,00 → R$ 100,00",
      "Academia R$ 120,00 sem mudança",
      "Academia R$ 120,00 novo",
    ]);
  });

  it("a compra nova e a que se junta à do mês seguinte", () => {
    montar(previaDeReenvio());

    expect(linhasDo("Cartão de Crédito")).toEqual([
      "Sofá R$ 210,00 junta-se à compra que já está em Novembro de 2026",
      "Fone R$ 33,34 sem mudança",
      "Curso R$ 50,00 compra nova",
      "Óculos R$ 80,00 sem mudança",
      "Livro R$ 20,00 sem mudança",
      "Livro R$ 30,00 sem mudança",
    ]);
  });

  it("o gasto já lançado à mão e o novo", () => {
    montar(previaDeReenvio());

    expect(linhasDo("Gastos do Mês")).toEqual([
      "Feira R$ 87,40 sem mudança",
      "Farmácia R$ 25,10 já lançado à mão",
      "Padaria R$ 12,00 novo",
    ]);
  });
});

describe("PassoConferenciaReenvio — o que sai e o que fica (REEN-07, AC 3 e 4)", () => {
  it("o que sai, com nome e valor, e na compra as parcelas e o último mês", () => {
    montar(previaDeReenvio());

    expect(secao("Sai de Outubro de 2026")).toEqual([
      "Natação R$ 70,00",
      "Mesa R$ 50,00 4 parcelas, até Janeiro de 2027",
    ]);
  });

  it("o que fica, com o motivo", () => {
    montar(previaDeReenvio());

    expect(secao("Fica, mesmo fora da planilha")).toEqual([
      "Luz R$ 80,00 feito à mão",
      "Cama R$ 60,00 já pago",
    ]);
  });

  it("a linha que não deu para ler também fica, e diz por quê (REEN-05, AC 5)", () => {
    const previa = previaDeReenvio();
    montar({
      ...previa,
      ficam: [{ id: "x", descricao: "Tapete", valor: 4000 as Cents, motivo: "LINHA_NAO_LIDA" }],
    });

    expect(secao("Fica, mesmo fora da planilha")).toEqual([
      "Tapete R$ 40,00 linha não lida na planilha",
    ]);
  });

  it("sem nada fora da planilha, as duas seções não aparecem", () => {
    montar(previaDeReenvio({ iguais: true }));

    expect(screen.queryByText(/^Sai de/)).toBeNull();
    expect(screen.queryByText("Fica, mesmo fora da planilha")).toBeNull();
  });
});

describe("PassoConferenciaReenvio — o botão (REEN-07, AC 5 e 6)", () => {
  it('nada a gravar: diz "Nada mudou em Outubro de 2026." e o botão fica desabilitado', () => {
    montar(previaDeReenvio({ iguais: true }));

    expect(screen.getByText("Nada mudou em Outubro de 2026.")).toBeDefined();
    expect(botao("Atualizar Outubro de 2026").disabled).toBe(true);
    expect(screen.queryByRole("checkbox")).toBeNull();
  });

  it("havendo o que gravar, não diz que nada mudou", () => {
    montar(previaDeReenvio());

    expect(screen.queryByText(/Nada mudou/)).toBeNull();
  });

  it("enquanto grava, o botão fica desabilitado", () => {
    montar(previaDeReenvio(), { gravando: true });

    expect(botao("Atualizando…").disabled).toBe(true);
  });

  it("a recusa do servidor aparece no passo", () => {
    montar(previaDeReenvio(), { erro: "Não foi possível concluir a operação." });

    expect(screen.getByRole("alert").textContent).toBe("Não foi possível concluir a operação.");
  });
});
