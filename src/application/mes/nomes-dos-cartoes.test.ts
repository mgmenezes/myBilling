import { describe, expect, it, vi } from "vitest";
import type { CadastroRepository } from "@/application/ports/repositories";
import type { BlocoDoMes } from "@/domain";
import { nomesDosCartoes, nomesDosMeios } from "./nomes-dos-cartoes";
import type { LancamentoDoMes } from "./obter-visao-mensal/handler";

/** Derivado de ORD-02 (ACs 1 e 5). */

const ATIVOS = [{ id: "roxo", nome: "Cartão Roxo" }];

const item = (meioPagamentoId: string, bloco: BlocoDoMes = "CARTAO") =>
  ({ lancamento: { meioPagamentoId }, bloco }) as LancamentoDoMes;

function cadastros(arquivados: Record<string, string>) {
  return {
    buscarMeioDePagamento: vi.fn(async (id: string) =>
      arquivados[id] === undefined ? null : { id, nome: arquivados[id] },
    ) as unknown as CadastroRepository["buscarMeioDePagamento"],
  };
}

describe("o nome do cartão de cada compra (ORD-02)", () => {
  it("com todos ativos, não consulta nada (AC 1)", async () => {
    const repo = cadastros({});

    const nomes = await nomesDosCartoes(repo, [item("roxo")], ATIVOS);

    expect(nomes.get("roxo")).toBe("Cartão Roxo");
    expect(repo.buscarMeioDePagamento).not.toHaveBeenCalled();
  });

  it("busca o arquivado uma vez, seja qual for o número de compras nele (AC 5)", async () => {
    const repo = cadastros({ preto: "Cartão Preto" });

    const nomes = await nomesDosCartoes(repo, [item("preto"), item("preto")], ATIVOS);

    expect(nomes.get("preto")).toBe("Cartão Preto");
    expect(repo.buscarMeioDePagamento).toHaveBeenCalledExactlyOnceWith("preto");
  });

  it("não busca o meio arquivado dos outros blocos, que não o mostram (AC 4)", async () => {
    const repo = cadastros({ conta: "Conta Velha" });

    await nomesDosCartoes(repo, [item("conta", "FIXOS"), item("conta", "AVULSOS")], ATIVOS);

    expect(repo.buscarMeioDePagamento).not.toHaveBeenCalled();
  });

  it("id sem cadastro fica sem nome, em vez de quebrar a página", async () => {
    const nomes = await nomesDosCartoes(cadastros({}), [item("sumiu")], ATIVOS);

    expect(nomes.has("sumiu")).toBe(false);
  });
});

describe("o nome do meio na janela de edição (EDL-02, AC 6)", () => {
  it("busca também a conta arquivada, uma vez, sem buscar as ativas", async () => {
    const repo = cadastros({ conta: "Conta Velha" });

    const nomes = await nomesDosMeios(
      repo,
      [item("conta", "AVULSOS"), item("conta", "AVULSOS"), item("roxo")],
      ATIVOS,
    );

    expect(nomes.get("conta")).toBe("Conta Velha");
    expect(nomes.get("roxo")).toBe("Cartão Roxo");
    expect(repo.buscarMeioDePagamento).toHaveBeenCalledExactlyOnceWith("conta");
  });
});
