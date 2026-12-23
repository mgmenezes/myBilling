import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import {
  BotaoEditar,
  type ContextoDaEdicao,
  EdicaoNaLista,
  type ItemEditavel,
} from "./edicao-na-lista";
import type { LancamentoEmEdicao } from "./form-lancamento-avulso";
import type { FixoEmEdicao } from "./form-recorrencia";
import { MenuDaLinha } from "./menu-da-linha";

/** Derivado de EDL-02 (ACs 2, 3, 4, 9 e 10) e EDL-03 (ACs 2 a 4). */

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

/*
 * O jsdom não tem `showModal`. O dublê devolve o foco ao fechar, como o
 * navegador: a quem o tinha ao abrir, se ainda estiver na página.
 */
beforeAll(() => {
  let origem: Element | null = null;
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    origem = document.activeElement;
    this.open = true;
    this.querySelector<HTMLElement>("button")?.focus();
  };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    this.open = false;
    (document.activeElement as HTMLElement | null)?.blur();
    if (origem instanceof HTMLElement && origem.isConnected) {
      origem.focus();
    }
    this.dispatchEvent(new Event("close"));
  };
});

afterEach(cleanup);

const CONTA = "11111111-1111-4111-8111-111111111111";
const PESSOA = "33333333-3333-4333-8333-333333333333";
const LINHA = "44444444-4444-4444-8444-444444444444";
const FIXO_ID = "55555555-5555-4555-8555-555555555555";

const LANCAMENTO: LancamentoEmEdicao = {
  lancamentoId: LINHA,
  descricao: "Item A",
  natureza: "DESPESA",
  valorCentavos: 1000,
  dataEvento: "2027-01-15",
  usuarioId: PESSOA,
  pago: false,
  meio: { id: CONTA, nome: "Conta Corrente", geraFatura: false },
  categoria: null,
  parcela: null,
};
const FIXO: FixoEmEdicao = {
  recorrenciaId: FIXO_ID,
  descricao: "Fixo A",
  natureza: "DESPESA",
  valorCentavos: 1500,
  diaVencimento: 10,
  competenciaInicio: "2026-10",
  competenciaFim: null,
  meioPagamentoId: CONTA,
  categoriaId: null,
  usuarioId: PESSOA,
};

const lancamento = (campos: Partial<LancamentoEmEdicao> = {}): ItemEditavel => ({
  tipo: "LANCAMENTO",
  lancamento: { ...LANCAMENTO, ...campos },
});
const fixo = (campos: Partial<FixoEmEdicao> = {}): ItemEditavel => ({
  tipo: "FIXO",
  fixo: { ...FIXO, ...campos },
});

function contexto(
  item: ItemEditavel | null,
  acoes: { editarLancamento?: unknown; editarFixo?: unknown } = {},
): ContextoDaEdicao {
  return {
    competencia: "2027-01",
    rotuloDaCompetencia: "Janeiro de 2027",
    itens: item === null ? {} : { [LINHA]: item },
    meios: [{ id: CONTA, nome: "Conta Corrente", geraFatura: false }],
    categorias: [],
    usuarios: [{ id: PESSOA, nome: "Pessoa A" }],
    editarLancamento: vi.fn(),
    editarFixo: vi.fn(),
    criarCategoria: vi.fn(),
    criarMeioDePagamento: vi.fn(),
    ...acoes,
  } as unknown as ContextoDaEdicao;
}

/** A página: a janela em volta da linha. `bloco` troca a linha de lugar, como na lista. */
function Pagina({
  item,
  bloco = "gastos",
  acoes,
}: {
  item: ItemEditavel | null;
  bloco?: string;
  acoes?: { editarLancamento?: unknown; editarFixo?: unknown };
}) {
  return (
    <EdicaoNaLista contexto={contexto(item, acoes)}>
      <div key={bloco}>
        <MenuDaLinha lancamentoId={LINHA} descricao="Item A">
          <BotaoEditar lancamentoId={LINHA} descricao="Item A" />
        </MenuDaLinha>
      </div>
    </EdicaoNaLista>
  );
}

const menu = () => screen.getByRole("button", { name: "Mais ações para Item A" });
const janela = () => screen.getByRole<HTMLDialogElement>("dialog");
const titulo = () => within(janela()).getByRole("heading").textContent;

async function abrir(usuario = userEvent.setup()) {
  await usuario.click(menu());
  await usuario.click(screen.getByRole("button", { name: "Editar, Item A" }));
  return usuario;
}

describe("abrir a janela (EDL-02, ACs 2 a 4)", () => {
  it("fecha o menu e abre preenchida", async () => {
    render(<Pagina item={lancamento()} />);
    await abrir();

    expect(menu().getAttribute("aria-expanded")).toBe("false");
    expect(janela().open).toBe(true);
    expect(within(janela()).getByLabelText<HTMLInputElement>("Descrição").value).toBe("Item A");
  });

  it.each([
    [lancamento(), "Editar gasto: Item A"],
    [lancamento({ natureza: "RECEITA" }), "Editar entrada: Item A"],
    [lancamento({ parcela: { numero: 2, total: 4 } }), "Editar compra: Item A, 4 parcelas"],
    [lancamento({ parcela: { numero: 1, total: 1 } }), "Editar compra: Item A, 1 parcela"],
    [fixo(), "Editar gasto fixo: Fixo A"],
    [fixo({ natureza: "RECEITA" }), "Editar entrada fixa: Fixo A"],
  ])("o título diz o que se edita (%#)", async (item, esperado) => {
    render(<Pagina item={item} />);
    await abrir();

    expect(titulo()).toBe(esperado);
  });

  it("na parcela, diz o que muda na compra inteira e o que muda só nela", async () => {
    render(<Pagina item={lancamento({ parcela: { numero: 2, total: 4 } })} />);
    await abrir();

    expect(
      screen.getByText(
        "Nome, cartão, categoria, pessoa e data mudam na compra inteira, inclusive nas parcelas já pagas. O valor muda só na parcela 2/4.",
      ),
    ).toBeDefined();
  });

  it("no avulso não fala de compra nem de todos os meses", async () => {
    render(<Pagina item={lancamento()} />);
    await abrir();

    expect(screen.queryByText(/compra inteira|todos os meses/)).toBeNull();
  });

  it('linha sem edição não oferece "Editar"', async () => {
    render(<Pagina item={null} />);
    await userEvent.click(menu());

    expect(screen.queryByRole("button", { name: /^Editar/ })).toBeNull();
  });

  it("salvar chama a action do lançamento, com o id dele", async () => {
    const editarLancamento = vi.fn(async () => ({ ok: true, data: { mudou: true } }));
    render(<Pagina item={lancamento()} acoes={{ editarLancamento }} />);
    const usuario = await abrir();
    await usuario.click(screen.getByRole("button", { name: "Salvar alterações" }));

    expect(editarLancamento).toHaveBeenCalledExactlyOnceWith({ lancamentoId: LINHA });
    expect(await screen.findByText("Alterações salvas.")).toBeDefined();
    expect(janela().open).toBe(true);
  });
});

describe("fechar e reabrir (EDL-02, ACs 9 e 10)", () => {
  it('devolve o foco ao "⋯"', async () => {
    render(<Pagina item={lancamento()} />);
    const usuario = await abrir();
    await usuario.click(within(janela()).getByRole("button", { name: "Fechar" }));

    expect(document.activeElement).toBe(menu());
  });

  it('devolve o foco ao "⋯" novo, se a linha mudou de bloco', async () => {
    const { rerender } = render(<Pagina item={lancamento()} />);
    const usuario = await abrir();
    const antigo = menu();
    rerender(<Pagina item={lancamento({ descricao: "Item B" })} bloco="cartao" />);
    expect(antigo.isConnected).toBe(false);
    expect(titulo()).toBe("Editar gasto: Item B");

    await usuario.click(within(janela()).getByRole("button", { name: "Fechar" }));

    expect(document.activeElement).toBe(menu());
  });

  it("reabrir mostra o gravado, e não o digitado e não salvo", async () => {
    render(<Pagina item={lancamento()} />);
    const usuario = await abrir();
    await usuario.type(screen.getByLabelText("Descrição"), " rascunho");
    await usuario.click(within(janela()).getByRole("button", { name: "Fechar" }));
    expect(screen.queryByLabelText("Descrição")).toBeNull();

    await abrir(usuario);

    expect(screen.getByLabelText<HTMLInputElement>("Descrição").value).toBe("Item A");
  });

  it("se o item sai do mês com a janela aberta, ela continua com o da abertura", async () => {
    const { rerender } = render(<Pagina item={fixo()} />);
    await abrir();
    rerender(<Pagina item={null} />);

    expect(titulo()).toBe("Editar gasto fixo: Fixo A");
  });
});

describe("o fixo (EDL-03, ACs 2 a 4)", () => {
  it("diz que vale para todos os meses e grava pela action do fixo, com o mês exibido", async () => {
    const editarFixo = vi.fn(async () => ({ ok: true, data: { mudou: false } }));
    render(<Pagina item={fixo()} acoes={{ editarFixo }} />);
    const usuario = await abrir();

    expect(
      screen.getByText(
        "As mudanças valem para todos os meses, inclusive os que já passaram. O valor muda a partir do mês que você escolher.",
      ),
    ).toBeDefined();
    expect(screen.queryByLabelText("Vale a partir de")).toBeNull();

    await usuario.click(screen.getByRole("button", { name: "Salvar alterações" }));

    expect(editarFixo).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        recorrenciaId: FIXO_ID,
        valorCentavos: 1500,
        competenciaExibida: "2027-01",
      }),
    );
    expect(await screen.findByText("Nada mudou: já estava tudo assim.")).toBeDefined();
  });
});
