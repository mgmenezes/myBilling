import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SeletorDeOrdem } from "./seletor-de-ordem";

/** Derivado de ORD-01 (ACs 7 a 9). */

const { refresh } = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

const seletor = () => screen.getByLabelText<HTMLSelectElement>("Ordenar por");

afterEach(() => {
  cleanup();
  refresh.mockReset();
  vi.restoreAllMocks();
});

describe("Ordenar por", () => {
  it("oferece as três ordens, com a guardada escolhida (ACs 7 e 9)", () => {
    render(<SeletorDeOrdem ordem="PARCELAS" className="" />);

    expect([...seletor().options].map((opcao) => opcao.textContent)).toEqual([
      "Data",
      "Parcelas acabando",
      "Nome (A a Z)",
    ]);
    expect(seletor().selectedOptions[0]?.textContent).toBe("Parcelas acabando");
  });

  it("escolher guarda por um ano, para o app inteiro, e só então pede a lista de novo (ACs 8 e 9)", async () => {
    const gravados: string[] = [];
    vi.spyOn(document, "cookie", "set").mockImplementation((texto) => {
      expect(refresh).not.toHaveBeenCalled();
      gravados.push(texto);
    });
    render(<SeletorDeOrdem ordem="DATA" className="" />);

    await userEvent.selectOptions(seletor(), "Nome (A a Z)");

    expect(gravados).toEqual([
      "ordem-dos-lancamentos=NOME; path=/; max-age=31536000; samesite=lax",
    ]);
    expect(refresh).toHaveBeenCalledOnce();
    expect(seletor().value).toBe("NOME");
  });

  it("acompanha a lista quando ela chega em outra ordem, escolhida em outra aba", () => {
    const { rerender } = render(<SeletorDeOrdem ordem="DATA" className="" />);

    rerender(<SeletorDeOrdem ordem="NOME" className="" />);

    expect(seletor().value).toBe("NOME");
  });
});
