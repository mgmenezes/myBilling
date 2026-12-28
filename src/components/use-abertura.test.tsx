import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useRef, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useAbertura } from "./use-abertura";

/**
 * Testes derivados de ANI-01. O jsdom não tem Web Animations: aqui ela é
 * trocada por uma que só termina quando o teste manda. O movimento em si é
 * medido no navegador, em `e2e/animar-aberturas.spec.ts`.
 */

interface AnimacaoFalsa {
  readonly quadros: ReadonlyArray<Keyframe>;
  progresso: number;
  onfinish: (() => void) | null;
  readonly cancel: ReturnType<typeof vi.fn>;
}

let animacoes: AnimacaoFalsa[] = [];
let menosMovimento = false;

beforeEach(() => {
  animacoes = [];
  menosMovimento = false;
  Element.prototype.animate = vi.fn((quadros: Keyframe[]) => {
    const falsa: AnimacaoFalsa = { quadros, progresso: 0, onfinish: null, cancel: vi.fn() };
    animacoes.push(falsa);
    return Object.assign(falsa, {
      effect: { getComputedTiming: () => ({ progress: falsa.progresso }) },
    }) as unknown as Animation;
  }) as unknown as Element["animate"];
  vi.stubGlobal("matchMedia", (consulta: string) => ({
    matches: consulta.includes("reduce") && menosMovimento,
  }));
});

afterEach(() => {
  cleanup();
  Reflect.deleteProperty(Element.prototype, "animate");
  vi.unstubAllGlobals();
});

function Caixa({ inicio }: { readonly inicio: boolean }) {
  const [aberta, setAberta] = useState(inicio);
  const conteudo = useRef<HTMLParagraphElement>(null);
  const desenhada = useAbertura(aberta, () => {
    const elemento = conteudo.current;
    return elemento === null ? null : (fracao) => [[elemento, { opacity: fracao }]];
  });
  return (
    <>
      <button type="button" aria-expanded={aberta} onClick={() => setAberta(!aberta)}>
        Alternar
      </button>
      <p ref={conteudo} hidden={!desenhada}>
        Conteúdo
      </p>
    </>
  );
}

const botao = () => screen.getByRole("button", { name: "Alternar" });
const escondido = () => screen.getByText("Conteúdo").hasAttribute("hidden");
const terminar = (qual: number) => act(() => animacoes[qual]?.onfinish?.());

describe("abrir e fechar com movimento (ANI-01)", () => {
  it("ao fechar, o botão responde na hora e o conteúdo só sai no fim (AC 2)", async () => {
    render(<Caixa inicio={true} />);

    await userEvent.click(botao());

    expect(botao().getAttribute("aria-expanded")).toBe("false");
    expect(escondido()).toBe(false);
    expect(animacoes.map((a) => a.quadros)).toEqual([[{ opacity: 1 }, { opacity: 0 }]]);

    terminar(0);

    expect(escondido()).toBe(true);
    expect(animacoes[0]?.cancel).toHaveBeenCalled();
  });

  it("ao abrir, o conteúdo entra na hora e se revela (AC 1)", async () => {
    render(<Caixa inicio={false} />);
    expect(escondido()).toBe(true);

    await userEvent.click(botao());

    expect(escondido()).toBe(false);
    expect(animacoes.map((a) => a.quadros)).toEqual([[{ opacity: 0 }, { opacity: 1 }]]);
    terminar(0);
    expect(escondido()).toBe(false);
  });

  it("o segundo toque no meio do caminho volta de onde está (AC 3)", async () => {
    render(<Caixa inicio={true} />);
    await userEvent.click(botao());
    const [primeira] = animacoes;
    if (primeira === undefined) {
      throw new Error("fechar não animou");
    }
    primeira.progresso = 0.75;

    await userEvent.click(botao());

    expect(primeira.cancel).toHaveBeenCalled();
    expect(animacoes[1]?.quadros).toEqual([{ opacity: 0.25 }, { opacity: 1 }]);
    terminar(1);
    expect(escondido()).toBe(false);
  });

  it("quem pede menos movimento vê a troca na hora, sem animação (AC 4)", async () => {
    menosMovimento = true;
    render(<Caixa inicio={true} />);

    await userEvent.click(botao());
    expect(escondido()).toBe(true);
    await userEvent.click(botao());
    expect(escondido()).toBe(false);
    expect(animacoes).toHaveLength(0);
  });

  it("a página que abre já fechada ou já aberta não anima (AC 5)", () => {
    render(<Caixa inicio={true} />);
    render(<Caixa inicio={false} />);

    expect(animacoes).toHaveLength(0);
  });

  it("sair da página no meio do movimento o cancela", async () => {
    const { unmount } = render(<Caixa inicio={true} />);
    await userEvent.click(botao());

    unmount();

    expect(animacoes[0]?.cancel).toHaveBeenCalled();
  });
});
