import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { editarValor } from "@/app/actions/lancamentos";
import type { Cents, Natureza } from "@/domain";
import { MenuDaLinha } from "./menu-da-linha";
import { BotaoEditarValor, ValorEditavel } from "./valor-editavel";

/** Derivado de EDV-02 (ACs 1 a 9 e 11). Compra A, parcela 2/4 de R$ 10,00. */

afterEach(cleanup);

function montar({
  acao = vi.fn(async () => ({ ok: true as const, data: null })),
  natureza = "DESPESA",
  parcela = { numero: 2, total: 4 },
}: {
  acao?: ReturnType<typeof vi.fn>;
  natureza?: Natureza;
  parcela?: { numero: number; total: number } | null;
} = {}) {
  render(
    <>
      <MenuDaLinha descricao="Compra A">
        <BotaoEditarValor lancamentoId="l-1" descricao="Compra A" />
      </MenuDaLinha>
      <ValorEditavel
        lancamentoId="l-1"
        descricao="Compra A"
        natureza={natureza}
        valor={1000 as Cents}
        parcela={parcela}
        editar={acao as unknown as typeof editarValor}
      />
    </>,
  );
  return { acao, usuario: userEvent.setup() };
}

const botao = () => screen.getByRole("button", { name: /editar o valor de Compra A$/ });
const campo = () => screen.getByLabelText<HTMLInputElement>("Valor de Compra A");

describe("o valor fechado (EDV-02, AC 1)", () => {
  it.each([
    ["DESPESA", "−R$ 10,00"],
    ["RECEITA", "+R$ 10,00"],
  ] as const)("%s é um botão sublinhado com o sinal", (natureza, texto) => {
    montar({ natureza });

    expect(botao().textContent).toContain(texto);
    expect(botao().className.split(" ")).toContain("underline");
  });

  it("não rouba o foco na carga da página", () => {
    montar();

    expect(document.activeElement).toBe(document.body);
  });
});

describe("abrir o campo (EDV-02, ACs 2 e 3)", () => {
  it("abre com o valor atual, focado e selecionado", async () => {
    const { usuario } = montar();

    await usuario.click(botao());

    expect(campo().value).toBe("10,00");
    expect(document.activeElement).toBe(campo());
    expect([campo().selectionStart, campo().selectionEnd]).toEqual([0, 5]);
  });

  it("na parcela, o campo é descrito por Muda só a parcela 2/4", async () => {
    const { usuario } = montar();

    await usuario.click(botao());

    const apoio = screen.getByText("Muda só a parcela 2/4");
    expect(campo().getAttribute("aria-describedby")).toBe(apoio.id);
  });

  it("no avulso não fala de parcela", async () => {
    const { usuario } = montar({ parcela: null });

    await usuario.click(botao());

    expect(screen.queryByText(/parcela/)).toBeNull();
    expect(campo().hasAttribute("aria-describedby")).toBe(false);
  });

  it('"Editar valor" no menu fecha o menu e abre o campo, com o foco nele (AC 11)', async () => {
    const { usuario } = montar();
    const gatilho = screen.getByRole("button", { name: "Mais ações para Compra A" });

    await usuario.click(gatilho);
    await usuario.click(screen.getByRole("button", { name: "Editar valor, Compra A" }));

    expect(gatilho.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(campo());
  });

  it('"Editar valor" com o campo já aberto só devolve o foco a ele, com o digitado (AC 11)', async () => {
    const { usuario } = montar();
    await usuario.click(botao());
    await usuario.keyboard("12,34");

    await usuario.click(screen.getByRole("button", { name: "Mais ações para Compra A" }));
    await usuario.click(screen.getByRole("button", { name: "Editar valor, Compra A" }));

    expect(document.activeElement).toBe(campo());
    expect(campo().value).toBe("12,34");
  });
});

describe("salvar (EDV-02, ACs 4, 5 e 7)", () => {
  it("enquanto grava, outro Enter, Escape e os botões não fazem nada (Edge Case)", async () => {
    let responder = (_: { ok: true; data: null }) => {};
    const { usuario, acao } = montar({
      acao: vi.fn(
        () =>
          new Promise((resolver) => {
            responder = resolver;
          }),
      ),
    });
    await usuario.click(botao());
    await usuario.keyboard("12,34{Enter}");

    await usuario.keyboard("{Enter}{Escape}");
    await usuario.click(screen.getByRole("button", { name: "Cancelar" }));
    await usuario.click(screen.getByRole("button", { name: "Gravando…" }));

    expect(campo().value).toBe("12,34");
    expect(acao).toHaveBeenCalledOnce();

    responder({ ok: true, data: null });
    await waitFor(() => expect(document.activeElement).toBe(botao()));
  });

  it.each(["Enter", "Salvar"])("%s grava os centavos, fecha e devolve o foco", async (gesto) => {
    const { usuario, acao } = montar();

    await usuario.click(botao());
    /* Digita por cima: o texto já está selecionado. */
    await usuario.keyboard("12,34");
    if (gesto === "Enter") {
      await usuario.keyboard("{Enter}");
    } else {
      await usuario.click(screen.getByRole("button", { name: "Salvar" }));
    }

    await waitFor(() => expect(document.activeElement).toBe(botao()));
    expect(acao.mock.calls).toEqual([[{ lancamentoId: "l-1", valorCentavos: 1234 }]]);
  });

  it("o mesmo valor fecha sem chamar o servidor (AC 5)", async () => {
    const { usuario, acao } = montar();

    await usuario.click(botao());
    await usuario.keyboard("{Enter}");

    await waitFor(() => expect(botao()).toBeDefined());
    expect(acao).not.toHaveBeenCalled();
  });
});

describe("desistir (EDV-02, ACs 6 e 7)", () => {
  it.each(["Escape", "Cancelar"])("%s fecha sem gravar e devolve o foco", async (gesto) => {
    const { usuario, acao } = montar();

    await usuario.click(botao());
    await usuario.keyboard("12,34");
    if (gesto === "Escape") {
      await usuario.keyboard("{Escape}");
    } else {
      await usuario.click(screen.getByRole("button", { name: "Cancelar" }));
    }

    expect(document.activeElement).toBe(botao());
    expect(acao).not.toHaveBeenCalled();

    /* Reabrir parte do valor gravado, e não do que foi abandonado. */
    await usuario.click(botao());
    expect(campo().value).toBe("10,00");
  });
});

describe("recusas (EDV-02, ACs 8 e 9)", () => {
  it.each(["abc", "0", "0,00", "-5"])('"%s" é barrado no navegador (AC 8)', async (texto) => {
    const { usuario, acao } = montar();

    await usuario.click(botao());
    await usuario.keyboard(`${texto}{Enter}`);

    expect(screen.getByRole("alert").textContent).toBe("Informe um valor maior que zero.");
    expect(campo().value).toBe(texto);
    expect(acao).not.toHaveBeenCalled();
  });

  it("a recusa do servidor aparece, com o campo aberto e o texto digitado (AC 9)", async () => {
    const { usuario } = montar({
      acao: vi.fn(async () => ({
        ok: false as const,
        erro: { code: "LANCAMENTO_NAO_ENCONTRADO", mensagem: "Esse lançamento não existe mais." },
      })),
    });

    await usuario.click(botao());
    await usuario.keyboard("12,34{Enter}");

    const alerta = await screen.findByRole("alert");
    expect(within(alerta).getByText("Esse lançamento não existe mais.")).toBeDefined();
    expect(campo().value).toBe("12,34");
  });
});
