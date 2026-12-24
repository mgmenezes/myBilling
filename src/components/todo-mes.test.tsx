import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { alternarPagamento, confirmarValorDaOcorrencia } from "@/app/actions/pagamentos";
import type {
  criarRecorrencia,
  editarRecorrencia,
  encerrarRecorrencia,
  registrarNovaVigencia,
} from "@/app/actions/recorrencias";
import type { ContextoDoFormulario } from "./painel-do-fixo";
import type { ItemDeFixo } from "./tabela-de-fixos";
import { TodoMes } from "./todo-mes";

/**
 * Derivado de FIXCOL-03 (AC 1), FIXCOL-06 (ACs 1 e 2), FIXCOL-07 (ACs 3, 5 e 6,
 * na ordem do DOM; a medida é do e2e), FIXCOL-08 (ACs 2 e 4) e FIXCOL-09.
 *
 * O endereço é o do jsdom. O que o componente faz é pedir o endereço ao
 * roteador do Next, por `router.replace`, e isso se prova pela chamada. Os
 * testes que leem `window.location` depois de cada gesto contam com o mock,
 * que muda a URL como o Next muda depois da resposta.
 */

const { refresh, navegar, empurrar } = vi.hoisted(() => ({
  refresh: vi.fn(),
  /* O `router.replace` do Next troca o endereço sem entrada nova no histórico:
     aqui, pelo `replaceState` do jsdom, para os testes lerem a URL que fica. */
  navegar: vi.fn((endereco: string, _opcoes?: { readonly scroll?: boolean }) =>
    window.history.replaceState(null, "", endereco),
  ),
  /* O `router.push`, que criaria uma entrada no histórico. */
  empurrar: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh, replace: navegar, push: empurrar }),
}));

const UUID_CONTA = "22222222-2222-4222-8222-222222222222";
const UUID_U = "11111111-1111-4111-8111-111111111111";

const FIXO_A: ItemDeFixo = {
  id: "rec-a",
  descricao: "Fixo A",
  natureza: "DESPESA",
  diaVencimento: 5,
  categoria: "Categoria Um",
  corDaCategoria: "roxo",
  meio: "Conta Corrente",
  pessoa: "Pessoa A",
  valorDoMes: "R$ 105,00",
  previstoDoMes: "R$ 100,00",
  confirmado: true,
  ocorrenciaId: "mov-a",
  pago: false,
  vencido: false,
  inicio: "Janeiro de 2026",
  comecaDepois: false,
  fim: null,
  encerrada: false,
  historico: [{ desde: "Janeiro de 2026", valor: "R$ 100,00", valeNoMes: true }],
  competenciaInicio: "2026-01",
  competenciaFim: null,
  meioPagamentoId: UUID_CONTA,
  categoriaId: null,
  usuarioId: UUID_U,
  valorNoMesCentavos: 10000,
};
const FIXO_B: ItemDeFixo = {
  ...FIXO_A,
  id: "rec-b",
  descricao: "Fixo B",
  diaVencimento: 10,
  valorDoMes: "R$ 50,00",
  previstoDoMes: "R$ 50,00",
  confirmado: false,
  ocorrenciaId: "mov-b",
};
const ENTRADA_A: ItemDeFixo = {
  ...FIXO_A,
  id: "rec-e",
  descricao: "Entrada A",
  natureza: "RECEITA",
  categoria: "Receita",
  corDaCategoria: null,
  valorDoMes: "R$ 1.000,00",
  previstoDoMes: "R$ 1.000,00",
  confirmado: false,
  ocorrenciaId: "mov-e",
};

const FORMULARIO: ContextoDoFormulario = {
  meios: [{ id: UUID_CONTA, nome: "Conta Corrente", geraFatura: false }],
  categorias: [],
  usuarios: [{ id: UUID_U, nome: "Pessoa A" }],
  criar: vi.fn() as unknown as typeof criarRecorrencia,
  editar: vi.fn() as unknown as typeof editarRecorrencia,
  criarCategoria: vi.fn(),
  criarMeioDePagamento: vi.fn(),
};

const ENDERECO = "/2026-03/fixos";

beforeEach(() => {
  window.history.replaceState(null, "", `${ENDERECO}?outro=1`);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  refresh.mockReset();
  navegar.mockReset();
  empurrar.mockReset();
  alternar.mockClear();
  confirmar.mockClear();
});

interface Opcoes {
  readonly saidas?: ReadonlyArray<ItemDeFixo>;
  readonly fixoInicial?: string | null;
  readonly saidasAPagar?: number;
}

const alternar = vi.fn<typeof alternarPagamento>(async (lancamentoId, pago) => ({
  ok: true as const,
  data: { lancamentoId, pagoEm: pago ? "2026-03-05" : null },
}));
const confirmar = vi.fn<typeof confirmarValorDaOcorrencia>(async (_id, valorCentavos) => ({
  ok: true as const,
  data: { valorCentavos },
}));

function tela(opcoes: Opcoes) {
  return (
    <TodoMes
      competencia="2026-03"
      rotuloDaCompetencia="Março de 2026"
      nomeDoMes="Março"
      entradas={[ENTRADA_A]}
      saidas={opcoes.saidas ?? [FIXO_A, FIXO_B]}
      totalEntradas="R$ 1.000,00"
      totalSaidas="R$ 155,00"
      entradasAReceber={1}
      saidasAPagar={opcoes.saidasAPagar ?? 2}
      fixoInicial={opcoes.fixoInicial ?? null}
      formulario={FORMULARIO}
      registrarVigencia={vi.fn() as unknown as typeof registrarNovaVigencia}
      encerrar={vi.fn() as unknown as typeof encerrarRecorrencia}
      alternarPagamento={alternar}
      confirmarValor={confirmar}
    />
  );
}

function montar(opcoes: Opcoes = {}) {
  const utils = render(tela(opcoes));
  return {
    ...utils,
    usuario: userEvent.setup(),
    mudar: (novas: Opcoes) => utils.rerender(tela({ ...opcoes, ...novas })),
  };
}

function oPainel(): HTMLElement | null {
  return screen.queryByRole("complementary", { name: "Painel do fixo" });
}

function tituloDoPainel(): HTMLElement {
  const painel = oPainel();
  if (painel === null) {
    throw new Error("o painel não está aberto");
  }
  return within(painel).getByRole("heading", { level: 2 });
}

/**
 * Nada aberto: o painel diz "Nenhum fixo aberto", e a coluna que o envolve só
 * aparece a partir de 1.536 px, por `hidden 2xl:block` (FIXCOL-07, ACs 3 e 6).
 * O jsdom não aplica o CSS: a medida dos dois lados de 1.536 px é do e2e.
 */
function nadaAberto(): boolean {
  const painel = oPainel();
  if (painel === null) {
    return false;
  }
  const coluna = painel.parentElement?.className.split(/\s+/) ?? [];
  return (
    tituloDoPainel().textContent === "Nenhum fixo aberto" &&
    coluna.includes("hidden") &&
    coluna.includes("2xl:block")
  );
}

/** A coluna do painel aparece em toda largura: nada a esconde. */
function colunaAVista(): boolean {
  const coluna = oPainel()?.parentElement?.className.split(/\s+/) ?? ["hidden"];
  return !coluna.includes("hidden");
}

function botaoDaLinha(descricao: string): HTMLElement {
  return screen.getByRole("button", { name: descricao });
}

function botaoNovo(): HTMLElement {
  return screen.getByRole("button", { name: "+ Novo fixo" });
}

/** O total do alto: a definição logo depois do termo. */
function total(termo: string): string | null | undefined {
  return screen.getByText(termo, { selector: "dt" }).nextElementSibling?.textContent;
}

/** `a` vem antes de `b` na ordem do documento. */
function antes(a: Node, b: Node): boolean {
  return (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
}

describe("o alto da tela (FIXCOL-06, AC 1; FIXCOL-03, AC 1)", () => {
  it('"Todo mês" e "+ Novo fixo" vêm antes dos totais e das seções', () => {
    montar();

    const totais = screen.getByText("Saídas fixas em Março de 2026", { selector: "dt" });
    const secoes = screen.getByRole("region", { name: "Entradas fixas" });
    for (const topo of [screen.getByRole("heading", { level: 1, name: "Todo mês" }), botaoNovo()]) {
      expect(antes(topo, totais)).toBe(true);
      expect(antes(topo, secoes)).toBe(true);
    }
  });

  it("os dois totais do mês, cada um com o seu valor", () => {
    montar();

    expect(total("Saídas fixas em Março de 2026")).toBe("R$ 155,00");
    expect(total("Entradas fixas em Março de 2026")).toBe("R$ 1.000,00");
  });
});

describe("o painel na ordem da tela (FIXCOL-07, ACs 5 e 6)", () => {
  it('sem nada aberto, o painel diz "Nenhum fixo aberto" e a coluna dele some abaixo de 1.536 px', () => {
    montar();

    expect(nadaAberto()).toBe(true);
  });

  it("com um fixo aberto, o painel fica entre os totais e as seções", async () => {
    const { usuario } = montar();

    await usuario.click(botaoDaLinha("Fixo B"));

    const painel = oPainel();
    expect(painel).not.toBeNull();
    expect(colunaAVista()).toBe(true);
    const totais = screen.getByText("Entradas fixas em Março de 2026", { selector: "dt" });
    expect(antes(totais, painel as HTMLElement)).toBe(true);
    expect(
      antes(painel as HTMLElement, screen.getByRole("region", { name: "Entradas fixas" })),
    ).toBe(true);
  });

  it("com o cadastro aberto, também", async () => {
    const { usuario } = montar();

    await usuario.click(botaoNovo());

    const painel = oPainel() as HTMLElement;
    expect(colunaAVista()).toBe(true);
    expect(
      antes(screen.getByText("Saídas fixas em Março de 2026", { selector: "dt" }), painel),
    ).toBe(true);
    expect(antes(painel, screen.getByRole("region", { name: "Saídas fixas" }))).toBe(true);
  });
});

describe("abrir um fixo e o endereço (FIXCOL-09, ACs 1 a 3; FIXCOL-08, AC 2)", () => {
  it("abrir a linha mostra o fixo no painel, marca a linha e leva o foco ao título", async () => {
    const { usuario } = montar();

    await usuario.click(botaoDaLinha("Fixo B"));

    expect(tituloDoPainel().textContent).toBe("Fixo B");
    expect(botaoDaLinha("Fixo B").getAttribute("aria-expanded")).toBe("true");
    expect(document.activeElement).toBe(tituloDoPainel());
  });

  /* O que o componente faz, e não o que o mock faz: ele pede o endereço ao
     `router.replace`, que não cria entrada no histórico. O "sem entrada nova"
     no navegador está no e2e, pelo `history.length`. */
  it("põe `?fixo=<id>` pelo `router.replace`, sem rolar, mantém os outros parâmetros e não cria entrada", async () => {
    const pushState = vi.spyOn(window.history, "pushState");
    const { usuario } = montar();

    await usuario.click(botaoDaLinha("Fixo B"));

    const [destino, opcoes] = navegar.mock.lastCall ?? [];
    /* Relativo: o caminho fica o mesmo. */
    expect(destino?.startsWith("?")).toBe(true);
    expect(new URLSearchParams(destino).get("fixo")).toBe("rec-b");
    expect(new URLSearchParams(destino).get("outro")).toBe("1");
    expect(opcoes).toEqual({ scroll: false });
    expect(empurrar).not.toHaveBeenCalled();
    expect(pushState).not.toHaveBeenCalled();
  });

  /* Trocar o `?fixo=` passa pelo roteador do Next, sem rolar: pelo
     `replaceState`, o Next guardava uma rolagem até o alto, que a próxima
     página relida executava, e a confirmação de salvar saía da janela
     (FIXCOL-05, AC 5; FIXCOL-06, AC 3). A rolagem se mede no e2e; aqui, a
     navegação que a evita. */
  it("abrir um fixo, que muda o `?fixo=`, troca o endereço pelo roteador do Next, sem rolar", async () => {
    const { usuario } = montar();

    await usuario.click(botaoDaLinha("Fixo B"));

    expect(navegar).toHaveBeenCalledTimes(1);
    expect(navegar).toHaveBeenCalledWith("?outro=1&fixo=rec-b", { scroll: false });
  });

  it("abrir o cadastro com o endereço já sem `?fixo=` não navega", async () => {
    const { usuario } = montar();

    await usuario.click(screen.getByRole("button", { name: "+ Novo fixo" }));

    expect(window.location.search).toBe("?outro=1");
    expect(navegar).not.toHaveBeenCalled();
  });

  it("`fixoInicial` da lista abre o painel com ele, sem roubar o foco", () => {
    montar({ fixoInicial: "rec-e" });

    expect(tituloDoPainel().textContent).toBe("Entrada A");
    expect(document.activeElement).toBe(document.body);
  });

  it("`fixoInicial` que não está na lista deixa o painel fechado, sem erro", () => {
    montar({ fixoInicial: "rec-de-outro-mes" });

    expect(nadaAberto()).toBe(true);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByRole("region", { name: "Saídas fixas" })).toBeTruthy();
  });
});

describe("o cadastro (FIXCOL-06, AC 2; FIXCOL-09, AC 4)", () => {
  it('"+ Novo fixo" fecha o fixo aberto, mostra o cadastro e tira `?fixo=`', async () => {
    const { usuario } = montar();
    await usuario.click(botaoDaLinha("Fixo B"));

    await usuario.click(botaoNovo());

    expect(tituloDoPainel().textContent).toBe("Novo gasto fixo ou entrada");
    expect(within(oPainel() as HTMLElement).getByRole("form")).toBeTruthy();
    expect(botaoDaLinha("Fixo B").getAttribute("aria-expanded")).toBe("false");
    expect(new URLSearchParams(window.location.search).has("fixo")).toBe(false);
    expect(new URLSearchParams(window.location.search).get("outro")).toBe("1");
    expect(document.activeElement).toBe(tituloDoPainel());
  });
});

describe("fechar e o foco de volta (FIXCOL-08, AC 4; FIXCOL-09, AC 4)", () => {
  it('"Fechar" tira `?fixo=` e devolve o foco ao botão da linha', async () => {
    const { usuario } = montar();
    await usuario.click(botaoDaLinha("Fixo B"));

    await usuario.click(screen.getByRole("button", { name: "Fechar" }));

    expect(nadaAberto()).toBe(true);
    expect(document.activeElement).toBe(botaoDaLinha("Fixo B"));
    expect(botaoDaLinha("Fixo B").getAttribute("aria-expanded")).toBe("false");
    expect(new URLSearchParams(window.location.search).has("fixo")).toBe(false);
    expect(new URLSearchParams(window.location.search).get("outro")).toBe("1");
  });

  it("`Escape` tira `?fixo=` e devolve o foco ao botão da linha", async () => {
    const { usuario } = montar();
    await usuario.click(botaoDaLinha("Fixo A"));

    await usuario.keyboard("{Escape}");

    expect(nadaAberto()).toBe(true);
    expect(document.activeElement).toBe(botaoDaLinha("Fixo A"));
    expect(new URLSearchParams(window.location.search).has("fixo")).toBe(false);
  });

  it('fechar o cadastro devolve o foco ao "+ Novo fixo"', async () => {
    const { usuario } = montar();
    await usuario.click(botaoNovo());

    await usuario.click(screen.getByRole("button", { name: "Fechar" }));

    expect(nadaAberto()).toBe(true);
    expect(document.activeElement).toBe(botaoNovo());
  });

  it('sem nenhum outro parâmetro, fechar deixa a URL sem "?"', async () => {
    window.history.replaceState(null, "", ENDERECO);
    const { usuario } = montar();
    await usuario.click(botaoDaLinha("Fixo B"));
    expect(window.location.search).toBe("?fixo=rec-b");

    await usuario.click(screen.getByRole("button", { name: "Fechar" }));

    expect(window.location.href.endsWith(ENDERECO)).toBe(true);
  });

  it('fechar um fixo que saiu da lista devolve o foco ao "+ Novo fixo"', async () => {
    const { usuario, mudar } = montar();
    await usuario.click(botaoDaLinha("Fixo B"));
    mudar({ saidas: [FIXO_A] });

    await usuario.click(screen.getByRole("button", { name: "Fechar" }));

    expect(nadaAberto()).toBe(true);
    expect(document.activeElement).toBe(botaoNovo());
  });
});

/**
 * Até a resposta do servidor, o `router.replace` do Next não muda a URL: a
 * barra ainda mostra o endereço de antes por uns 100 ms. Aqui o `replace` do
 * mock também não a muda. O que conta é o último endereço pedido, porque o
 * Next descarta a navegação pendente quando chega outra (FIXCOL-09, ACs 1 e 4;
 * L-058).
 */
describe("o endereço com a navegação pendente (FIXCOL-09, ACs 1 e 4)", () => {
  beforeEach(() => {
    navegar.mockImplementation(() => undefined);
  });

  it("abrir B e logo fechar pede o endereço sem `?fixo=`", async () => {
    const { usuario } = montar();
    await usuario.click(botaoDaLinha("Fixo B"));

    await usuario.click(screen.getByRole("button", { name: "Fechar" }));

    expect(navegar).toHaveBeenLastCalledWith("?outro=1", { scroll: false });
  });

  it("com B aberto e a URL com ele, fechar e logo reabrir B pede o endereço com `?fixo=rec-b`", async () => {
    window.history.replaceState(null, "", `${ENDERECO}?outro=1&fixo=rec-b`);
    const { usuario } = montar({ fixoInicial: "rec-b" });

    await usuario.click(screen.getByRole("button", { name: "Fechar" }));
    await usuario.click(botaoDaLinha("Fixo B"));

    expect(tituloDoPainel().textContent).toBe("Fixo B");
    expect(navegar).toHaveBeenLastCalledWith("?outro=1&fixo=rec-b", { scroll: false });
  });

  it('abrir B e logo "+ Novo fixo" pede o endereço sem `?fixo=`', async () => {
    const { usuario } = montar();
    await usuario.click(botaoDaLinha("Fixo B"));

    await usuario.click(botaoNovo());

    expect(tituloDoPainel().textContent).toBe("Novo gasto fixo ou entrada");
    expect(navegar).toHaveBeenLastCalledWith("?outro=1", { scroll: false });
  });

  /* O último pedido começa com o `?fixo=` da carga, mesmo fora da lista: é o
     que está na URL, e abrir o cadastro o tira (FIXCOL-09, ACs 3 e 4). */
  it("um `?fixo=` fora da lista, na carga, sai do endereço ao abrir o cadastro", async () => {
    window.history.replaceState(null, "", `${ENDERECO}?outro=1&fixo=rec-de-outro-mes`);
    const { usuario } = montar({ fixoInicial: "rec-de-outro-mes" });

    await usuario.click(botaoNovo());

    expect(navegar).toHaveBeenLastCalledWith("?outro=1", { scroll: false });
  });
});

describe("pagar e acertar o valor sem sair da tela (FTM-03, ACs 2 e 5; FTM-04, AC 2)", () => {
  function selo(descricao: string): HTMLElement {
    return screen.getByRole("button", { name: `Previsto, ${descricao}` });
  }

  it("o selo da linha grava o pagamento da ocorrência, não abre o painel e não mexe no endereço", async () => {
    const { usuario } = montar();

    await usuario.click(selo("Fixo B"));

    expect(alternar).toHaveBeenCalledTimes(1);
    expect(alternar).toHaveBeenCalledWith("mov-b", true);
    expect(nadaAberto()).toBe(true);
    expect(navegar).not.toHaveBeenCalled();
  });

  it("com um fixo aberto, pagar outro não troca o fixo aberto", async () => {
    const { usuario } = montar({ fixoInicial: "rec-a" });

    await usuario.click(selo("Fixo B"));

    expect(alternar).toHaveBeenCalledWith("mov-b", true);
    expect(tituloDoPainel().textContent).toBe("Fixo A");
  });

  it('cada seção diz quantas faltam: "2 · R$ 155,00 · 2 a pagar" e "1 · R$ 1.000,00 · 1 a receber"', () => {
    montar();

    expect(
      within(screen.getByRole("region", { name: "Saídas fixas" })).getByText(
        "2 · R$ 155,00 · 2 a pagar",
      ),
    ).toBeTruthy();
    expect(
      within(screen.getByRole("region", { name: "Entradas fixas" })).getByText(
        "1 · R$ 1.000,00 · 1 a receber",
      ),
    ).toBeTruthy();
  });

  it("quando a página relê com uma a menos, a seção passa a dizer 1 a pagar", () => {
    const { mudar } = montar();

    mudar({ saidas: [FIXO_A, { ...FIXO_B, pago: true }], saidasAPagar: 1 });

    expect(
      within(screen.getByRole("region", { name: "Saídas fixas" })).getByText(
        "2 · R$ 155,00 · 1 a pagar",
      ),
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: "Pago, Fixo B" }).getAttribute("aria-pressed")).toBe(
      "true",
    );
  });

  it("o acerto do valor, no painel do fixo aberto, grava na ocorrência dele", async () => {
    const { usuario } = montar();

    await usuario.click(botaoDaLinha("Fixo B"));
    await usuario.click(screen.getByRole("button", { name: "Acertar o valor de Março" }));
    await usuario.keyboard("61,50{Enter}");

    expect(confirmar).toHaveBeenCalledTimes(1);
    expect(confirmar).toHaveBeenCalledWith("mov-b", 6150);
    expect(tituloDoPainel().textContent).toBe("Fixo B");
  });
});
