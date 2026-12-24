import { act, cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { DialogoDeCadastro } from "./dialogo-de-cadastro";

/** Testes derivados de AVUL-05 (AC 2 a 5 e 7) e da variante discreta do rodapé (TRES-01). */

/*
 * O jsdom não implementa `showModal`/`close` do `<dialog>`. Os dublês abaixo
 * reproduzem o contrato observável do elemento: o atributo `open` e o evento
 * `close`. O que eles **não** simulam — armadilha de foco, inércia e devolução
 * do foco — é justamente o que o navegador entrega e o motivo de usar o nativo:
 * testá-lo aqui seria testar o dublê. Isso é coberto pelo e2e.
 */
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    this.open = false;
    this.dispatchEvent(new Event("close"));
  };
});

afterEach(cleanup);

function montar(conteudo: React.ReactNode = <input aria-label="Descrição" />) {
  render(
    <DialogoDeCadastro rotuloDoBotao="+ Novo lançamento" titulo="Novo lançamento">
      {conteudo}
    </DialogoDeCadastro>,
  );
}

function elementoDoDialogo(): HTMLDialogElement {
  const dialogo = document.querySelector("dialog");
  if (!dialogo) {
    throw new Error("nenhum <dialog> renderizado");
  }
  return dialogo;
}

describe("DialogoDeCadastro — abrir (AVUL-05, AC 2)", () => {
  it("começa fechado", () => {
    montar();

    expect(elementoDoDialogo().open).toBe(false);
  });

  it("o botão abre o diálogo", async () => {
    montar();

    await userEvent.click(screen.getByRole("button", { name: "+ Novo lançamento" }));

    expect(elementoDoDialogo().open).toBe(true);
  });

  it("o botão declara que abre um diálogo e se ele está aberto", async () => {
    montar();
    const botao = screen.getByRole("button", { name: "+ Novo lançamento" });

    expect(botao.getAttribute("aria-haspopup")).toBe("dialog");
    expect(botao.getAttribute("aria-expanded")).toBe("false");

    await userEvent.click(botao);

    expect(botao.getAttribute("aria-expanded")).toBe("true");
  });
});

describe("DialogoDeCadastro — fechar", () => {
  it("o botão de fechar fecha", async () => {
    montar();
    await userEvent.click(screen.getByRole("button", { name: "+ Novo lançamento" }));

    await userEvent.click(screen.getByRole("button", { name: "Fechar" }));

    expect(elementoDoDialogo().open).toBe(false);
  });

  it("clicar no backdrop fecha, e clicar no conteúdo não", async () => {
    montar();
    await userEvent.click(screen.getByRole("button", { name: "+ Novo lançamento" }));

    await userEvent.click(screen.getByLabelText("Descrição"));
    expect(elementoDoDialogo().open).toBe(true);

    await userEvent.click(elementoDoDialogo());
    expect(elementoDoDialogo().open).toBe(false);
  });

  /* O `<dialog>` fecha no `Escape` sem passar pelo nosso código. Sem ouvir o
     evento `close`, o React continuaria achando que está aberto. */
  it("acompanha o fechamento vindo do próprio elemento — AC 4", async () => {
    montar();
    const botao = screen.getByRole("button", { name: "+ Novo lançamento" });
    await userEvent.click(botao);

    /* `act` porque o fechamento vem do elemento, fora de um evento do React. */
    act(() => elementoDoDialogo().close());

    expect(botao.getAttribute("aria-expanded")).toBe("false");
  });
});

describe("DialogoDeCadastro — gravar não fecha (AVUL-05, AC 5)", () => {
  /*
   * A primeira versão fechava ao gravar, e o e2e mostrou a consequência: a
   * confirmação do que foi gravado vive dentro do formulário e ia embora junto.
   * O diálogo só fecha por gesto explícito — botão, backdrop ou `Escape`.
   */
  it("não fecha por submissão de formulário que aconteceu lá dentro", async () => {
    render(
      <DialogoDeCadastro rotuloDoBotao="+ Novo lançamento" titulo="Novo lançamento">
        <form aria-label="Formulário" onSubmit={(evento) => evento.preventDefault()}>
          <button type="submit">Cadastrar</button>
          <p role="status">Gravado.</p>
        </form>
      </DialogoDeCadastro>,
    );
    await userEvent.click(screen.getByRole("button", { name: "+ Novo lançamento" }));

    await userEvent.click(screen.getByRole("button", { name: "Cadastrar" }));

    expect(elementoDoDialogo().open).toBe(true);
    expect(screen.getByRole("status").textContent).toBe("Gravado.");
  });
});

describe("DialogoDeCadastro — o que foi digitado fica (AVUL-05, AC 7)", () => {
  it("não desmonta o conteúdo ao fechar", async () => {
    montar();
    await userEvent.click(screen.getByRole("button", { name: "+ Novo lançamento" }));
    await userEvent.type(screen.getByLabelText("Descrição"), "Almoço");

    await userEvent.click(screen.getByRole("button", { name: "Fechar" }));
    await userEvent.click(screen.getByRole("button", { name: "+ Novo lançamento" }));

    expect((screen.getByLabelText("Descrição") as HTMLInputElement).value).toBe("Almoço");
  });
});

describe("DialogoDeCadastro — nome acessível", () => {
  it("o diálogo é nomeado pelo próprio título", async () => {
    montar();
    /* Aberto: `<dialog>` fechado não renderiza, e o título não estaria na
       árvore de acessibilidade para ser encontrado. */
    await userEvent.click(screen.getByRole("button", { name: "+ Novo lançamento" }));

    const titulo = screen.getByRole("heading", { name: "Novo lançamento" });
    expect(elementoDoDialogo().getAttribute("aria-labelledby")).toBe(titulo.id);
  });
});

describe("DialogoDeCadastro — variante do botão (TRES-01, azul escasso)", () => {
  it("por padrão o botão é o azul de ação", () => {
    montar();

    expect(screen.getByRole("button", { name: "+ Novo lançamento" }).className).toContain(
      "bg-primary",
    );
  });

  it("com ícone, o nome do botão continua sendo o texto (TRES-01, AC 9)", () => {
    render(
      <DialogoDeCadastro
        rotuloDoBotao="Importar planilha"
        titulo="Importar planilha"
        icone={<svg data-testid="icone" />}
      >
        <p>conteúdo</p>
      </DialogoDeCadastro>,
    );

    const botao = screen.getByRole("button", { name: "Importar planilha" });
    expect(botao.contains(screen.getByTestId("icone"))).toBe(true);
  });

  it("com rótulo curto, mostra os dois textos e o nome é só o inteiro (CEL-03, AC 8)", () => {
    render(
      <DialogoDeCadastro
        rotuloDoBotao="+ Novo lançamento"
        rotuloCurto="+ Novo"
        titulo="Novo lançamento"
      >
        <p>conteúdo</p>
      </DialogoDeCadastro>,
    );

    const botao = screen.getByRole("button", { name: "+ Novo lançamento" });
    expect(within(botao).getByText("+ Novo").getAttribute("aria-hidden")).toBe("true");
  });

  it("a variante discreta não usa o azul de ação", () => {
    render(
      <DialogoDeCadastro
        rotuloDoBotao="Importar planilha"
        titulo="Importar planilha"
        variante="discreto"
      >
        <p>conteúdo</p>
      </DialogoDeCadastro>,
    );

    const botao = screen.getByRole("button", { name: "Importar planilha" });
    expect(botao.className).not.toContain("bg-primary");
    expect(botao.className).toContain("text-ink-muted");
  });
});
