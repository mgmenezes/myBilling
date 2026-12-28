import { cleanup, render as renderizar, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ComponentProps, ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { excluirCompraDestaParcela } from "@/app/actions/compras";
import type { cancelarLancamento, editarValor, trocarCategoria } from "@/app/actions/lancamentos";
import type {
  ExclusaoDaParcela,
  IdentificacaoDeParcela,
  LancamentoDoMes,
} from "@/application/mes/obter-visao-mensal/handler";
import type { BlocoDoMes, Cents, Competencia, Lancamento } from "@/domain";
import { type ChaveRecolhivel, lerBlocosRecolhidos } from "@/lib/blocos-recolhidos";
import { ProvedorDeAvisos } from "./avisos";
import { type ContextoDaEdicao, EdicaoNaLista } from "./edicao-na-lista";
import { TabelaLancamentos } from "./tabela-lancamentos";

/** Os nomes, inclusive o de uma arquivada; as opções do seletor são só as ativas. */
const CATEGORIAS = new Map([
  ["cat-1", "Categoria Um"],
  ["cat-arquivada", "Categoria Arquivada"],
]);
/** Os ids são os de `meioPagamentoId`; o segundo está arquivado no cadastro. */
const CARTOES = new Map([
  ["m1", "Cartão Roxo"],
  ["m2", "Cartão Preto"],
]);
const OPCOES = [{ id: "cat-1", nome: "Categoria Um", cor: "verde" }] as const;

/** A janela de edição tem testes próprios; aqui só importa quem oferece "Editar". */
const SEM_EDICAO = { itens: {} } as unknown as ContextoDaEdicao;

/**
 * O seletor de categoria da linha avisa pelo toast, e o provedor do toast mora
 * no layout. Aqui ele embrulha cada render, como o layout embrulha a página, e
 * a janela de edição embrulha a tabela, como na página.
 */
function render(ui: ReactElement, edicao: ContextoDaEdicao = SEM_EDICAO) {
  return renderizar(ui, {
    wrapper: ({ children }) => (
      <ProvedorDeAvisos>
        <EdicaoNaLista contexto={edicao}>{children}</EdicaoNaLista>
      </ProvedorDeAvisos>
    ),
  });
}

/** As linhas destes ids oferecem "Editar"; o que ele abre é prova de outro arquivo. */
function comEditar(...ids: ReadonlyArray<string>): ContextoDaEdicao {
  return {
    itens: Object.fromEntries(ids.map((id) => [id, { tipo: "LANCAMENTO" }])),
  } as unknown as ContextoDaEdicao;
}

/** O que o seletor de categoria da linha mostra selecionado. */
function categoriaSelecionada(escopo: HTMLElement, descricao: string): string | null | undefined {
  return within(escopo).getByRole<HTMLSelectElement>("combobox", {
    name: `Categoria de ${descricao}`,
  }).selectedOptions[0]?.textContent;
}

/**
 * A parcela na célula da descrição, **na mesma linha** dela (DENS-01, AC 2,
 * que substitui a segunda linha de LST-05, AC 1). Procurada dentro da célula
 * da descrição, e depois dela: achar o texto em qualquer lugar da linha da
 * tabela não provaria que ele está ao lado da descrição (lição L-018). A
 * altura da linha, que é o que "mesma linha" quer dizer na tela, é medida no
 * e2e; aqui se prova que o trecho não é um bloco próprio.
 */
function parcelaDaLinha(escopo: HTMLElement, descricao: string): HTMLElement {
  const celula = within(escopo).getByText(descricao).closest("td");
  if (celula === null) {
    throw new Error(`"${descricao}" não está numa célula`);
  }
  expect(celula.firstChild?.textContent).toBe(descricao);
  const trecho = celula.lastElementChild;
  if (!(trecho instanceof HTMLElement) || trecho === celula.firstChild) {
    throw new Error(`a célula de "${descricao}" não tem a parcela`);
  }
  /* Em linha, menor e apagado: nada de bloco próprio. */
  const classes = trecho.className.split(" ");
  expect(classes).toEqual(expect.arrayContaining(["text-[13px]", "text-ink-muted"]));
  expect(classes).not.toContain("block");
  return trecho;
}

/** O mês aberto nestes testes. Igual à competência corrente, salvo onde o
 *  caso diz o contrário: aí o não pago é vencido. */
const MARCO = "2026-03" as Competencia;

/** Dublê da action; os testes que precisam observar a chamada passam o seu. */
const alternarOk = vi.fn(async (lancamentoId: string, pago: boolean) => ({
  ok: true as const,
  data: { lancamentoId, pagoEm: pago ? "2026-03-15" : null },
}));

const editarOk = vi.fn(async (payload: unknown) => ({
  ok: true as const,
  data: payload,
})) as unknown as typeof editarValor;

const trocarOk = vi.fn(async () => ({
  ok: true as const,
  data: { lancamentoId: "1", alcance: "LANCAMENTO" as const, categoriaId: null },
})) as unknown as typeof trocarCategoria;

/**
 * Testes derivados do Done-when de T52 e dos ACs UI-01 (AC 5), UI-02 (AC 6) e
 * PARC-08 (AC 7). Os valores são arbitrários e redondos (AD-009).
 */

afterEach(cleanup);

const excluirOk = vi.fn(async () => ({
  ok: true as const,
  data: { id: "l-1", competencia: "2026-03", alterou: true },
})) as unknown as typeof cancelarLancamento;

const excluirCompraOk = vi.fn(async () => ({
  ok: true as const,
  data: { parcelasExcluidas: 2 },
})) as unknown as typeof excluirCompraDestaParcela;

function lancamento(campos: Partial<Lancamento> & { id: string }): Lancamento {
  return {
    natureza: "DESPESA",
    origem: "AVULSO",
    descricao: "Lançamento avulso A",
    competencia: MARCO,
    dataEvento: "2026-03-10",
    valor: 1000 as Cents,
    valorPrevisto: null,
    pagoEm: null,
    categoriaId: null,
    usuarioId: "u1",
    meioPagamentoId: "m1",
    compraId: null,
    numeroParcela: null,
    recorrenciaId: null,
    canceladoEm: null,
    ...campos,
  };
}

/**
 * O bloco é decidido por `obterVisaoMensal`, não pela tabela. Aqui ele é
 * derivado da origem para reproduzir o comportamento que estes testes já
 * afirmavam; o parâmetro permite escrever os casos em que meio e origem
 * discordam, que é o que a cascata trouxe.
 */
function blocoPadrao(origem: Lancamento["origem"]): BlocoDoMes {
  if (origem === "RECORRENCIA") {
    return "FIXOS";
  }
  return origem === "PARCELA" ? "CARTAO" : "AVULSOS";
}

function item(
  campos: Partial<Lancamento> & { id: string },
  parcela:
    | (Omit<IdentificacaoDeParcela, "exclusao"> & { readonly exclusao?: ExclusaoDaParcela })
    | null = null,
  bloco?: BlocoDoMes,
): LancamentoDoMes {
  const l = lancamento(campos);
  return {
    lancamento: l,
    // Quem não fala do aviso de exclusão (EXC-02) não precisa escolhê-lo.
    parcela: parcela && { ...parcela, exclusao: parcela.exclusao ?? { tipo: "NADA" } },
    bloco: bloco ?? blocoPadrao(l.origem),
  };
}

/** A tabela com o que nenhum destes testes precisa escolher. */
function Tabela(
  props: Pick<ComponentProps<typeof TabelaLancamentos>, "lancamentos"> &
    Partial<ComponentProps<typeof TabelaLancamentos>>,
) {
  return (
    <TabelaLancamentos
      competencia={MARCO}
      competenciaCorrente={MARCO}
      categorias={CATEGORIAS}
      cartoes={CARTOES}
      alternarPagamento={alternarOk}
      editarValor={editarOk}
      excluir={excluirOk}
      excluirCompra={excluirCompraOk}
      opcoesDeCategoria={OPCOES}
      trocarCategoria={trocarOk}
      {...props}
    />
  );
}

/** Os títulos dos blocos, na ordem da tela. As linhas de resumo não são blocos. */
function titulosDosBlocos(): ReadonlyArray<string | null> {
  return screen.queryAllByRole("heading", { level: 3 }).map((h) => h.textContent);
}

/** A linha de resumo de um grupo de Todo mês: um link, e não um bloco. */
function resumoDe(titulo: "Fixos" | "Entradas fixas"): HTMLAnchorElement {
  return screen.getByRole<HTMLAnchorElement>("link", { name: new RegExp(`^${titulo} `) });
}

const FIXO = item({ id: "f", origem: "RECORRENCIA", descricao: "Conta fixa A" });
const ENTRADA_FIXA = item({
  id: "s",
  origem: "RECORRENCIA",
  natureza: "RECEITA",
  descricao: "Entrada fixa A",
});
const PARCELA = item(
  { id: "p", origem: "PARCELA", descricao: "Compra parcelada A", compraId: "c1", numeroParcela: 1 },
  { numero: 1, total: 3, restantes: 2 },
);
const AVULSO = item({ id: "a", origem: "AVULSO", descricao: "Lançamento avulso A" });
const ENTRADA_AVULSA = item({ id: "x", natureza: "RECEITA", descricao: "Entrada avulsa A" });
const MES_INTEIRO = [FIXO, ENTRADA_FIXA, PARCELA, AVULSO, ENTRADA_AVULSA];

describe("o que a lista mostra linha por linha (FTM-01)", () => {
  it("a ocorrência de fixo e a de entrada fixa não têm linha; a parcela, o avulso e a entrada avulsa têm (AC 1)", () => {
    render(<Tabela lancamentos={MES_INTEIRO} />);

    expect(screen.queryByText("Conta fixa A")).toBeNull();
    expect(screen.queryByText("Entrada fixa A")).toBeNull();
    /* Três linhas de lançamento, e uma de cabeçalho em cada um dos três blocos. */
    expect(screen.getAllByRole("row")).toHaveLength(6);
    for (const descricao of ["Compra parcelada A", "Lançamento avulso A", "Entrada avulsa A"]) {
      expect(screen.getByText(descricao).closest("tr")).not.toBeNull();
    }
  });

  it('não há bloco "Fixos": os blocos são Entradas avulsas, Cartão de Crédito e Gastos do Mês, nessa ordem (ACs 2 e 3)', () => {
    render(<Tabela lancamentos={MES_INTEIRO} />);

    expect(titulosDosBlocos()).toEqual(["Entradas avulsas", "Cartão de Crédito", "Gastos do Mês"]);
    expect(screen.queryByRole("region", { name: "Fixos" })).toBeNull();
  });

  it("sem entrada avulsa o bloco dela não aparece, mesmo sem filtro e mesmo com entrada fixa no mês (AC 4)", () => {
    render(<Tabela lancamentos={[FIXO, ENTRADA_FIXA, PARCELA, AVULSO]} />);

    expect(titulosDosBlocos()).toEqual(["Cartão de Crédito", "Gastos do Mês"]);
    expect(screen.queryByRole("region", { name: /Entradas/ })).toBeNull();
  });

  it("sem filtro, Cartão de Crédito e Gastos do Mês aparecem mesmo vazios (AC 5)", () => {
    render(<Tabela lancamentos={[ENTRADA_AVULSA]} />);

    expect(titulosDosBlocos()).toEqual(["Entradas avulsas", "Cartão de Crédito", "Gastos do Mês"]);
    for (const nome of ["Cartão de Crédito", "Gastos do Mês"]) {
      const bloco = screen.getByRole("region", { name: nome });
      expect(within(bloco).getByText("Nenhum lançamento neste bloco.")).toBeDefined();
      expect(within(bloco).queryByRole("table")).toBeNull();
    }
  });

  it("com busca ou filtro, só aparecem os blocos com resultado (CEL-04, AC 1)", () => {
    const blocos = (lancamentos: ReadonlyArray<LancamentoDoMes>) => {
      render(<Tabela comFiltro lancamentos={lancamentos} />);
      const nomes = titulosDosBlocos();
      cleanup();
      return nomes;
    };

    expect(blocos([AVULSO])).toEqual(["Gastos do Mês"]);
    expect(blocos([ENTRADA_AVULSA])).toEqual(["Entradas avulsas"]);
    expect(blocos([PARCELA, FIXO])).toEqual(["Cartão de Crédito"]);
  });

  it("põe cada lançamento no bloco que a visão do mês carimbou, e não em outro", () => {
    render(<Tabela lancamentos={MES_INTEIRO} />);

    const cartao = screen.getByRole("region", { name: "Cartão de Crédito" });
    const avulsos = screen.getByRole("region", { name: "Gastos do Mês" });
    expect(within(cartao).getByText("Compra parcelada A")).toBeDefined();
    expect(within(avulsos).getByText("Lançamento avulso A")).toBeDefined();
    expect(within(cartao).queryByText("Lançamento avulso A")).toBeNull();
    expect(within(avulsos).queryByText("Compra parcelada A")).toBeNull();
  });

  it("põe a receita avulsa em Entradas avulsas, e não em bloco de despesa nenhum", () => {
    render(<Tabela lancamentos={MES_INTEIRO} />);

    const entradas = screen.getByRole("region", { name: "Entradas avulsas" });
    expect(within(entradas).getByText("Entrada avulsa A")).toBeDefined();
    expect(within(entradas).getAllByRole("row")).toHaveLength(2);
    for (const nome of ["Cartão de Crédito", "Gastos do Mês"]) {
      expect(
        within(screen.getByRole("region", { name: nome })).queryByText("Entrada avulsa A"),
      ).toBeNull();
    }
  });

  it("classifica pelo bloco recebido, e não pela origem: avulso no cartão vai para Cartão", () => {
    render(
      <Tabela
        lancamentos={[
          item({ id: "1", origem: "AVULSO", descricao: "Farmácia no cartão" }, null, "CARTAO"),
          item(
            {
              id: "2",
              origem: "PARCELA",
              descricao: "Parcela no carnê",
              compraId: "c1",
              numeroParcela: 1,
            },
            null,
            "AVULSOS",
          ),
        ]}
      />,
    );

    const cartao = screen.getByRole("region", { name: "Cartão de Crédito" });
    const gastos = screen.getByRole("region", { name: "Gastos do Mês" });
    expect(within(cartao).getByText("Farmácia no cartão")).toBeDefined();
    expect(within(gastos).getByText("Parcela no carnê")).toBeDefined();
  });

  it('o resumo de Entradas avulsas diz "a receber"; o dos blocos de gasto, "a pagar" (AC 6)', () => {
    render(
      <Tabela
        lancamentos={[
          item({
            id: "x1",
            natureza: "RECEITA",
            descricao: "Entrada avulsa A",
            valor: 100 as Cents,
          }),
          item({
            id: "x2",
            natureza: "RECEITA",
            descricao: "Entrada avulsa B",
            valor: 10 as Cents,
            pagoEm: "2026-03-05",
          }),
          item({ id: "a", descricao: "Lançamento avulso A", valor: 1 as Cents }),
        ]}
      />,
    );

    const entradas = screen.getByRole("region", { name: "Entradas avulsas" });
    expect(within(entradas).getByText("2 · R$ 1,10 · 1 a receber")).toBeDefined();
    expect(within(entradas).queryByText(/a pagar/)).toBeNull();
    const gastos = screen.getByRole("region", { name: "Gastos do Mês" });
    expect(within(gastos).getByText("1 · R$ 0,01 · 1 a pagar")).toBeDefined();
    const cartao = screen.getByRole("region", { name: "Cartão de Crédito" });
    expect(within(cartao).getByText("0 · R$ 0,00 · 0 a pagar")).toBeDefined();
  });

  it('o investimento avulso fica em "Entradas avulsas", com "a receber", e fora dos blocos de gasto (premissa "Investimento")', () => {
    render(
      <Tabela
        lancamentos={[
          item({
            id: "i1",
            natureza: "INVESTIMENTO",
            descricao: "Investimento avulso A",
            valor: 1000 as Cents,
          }),
          item({ id: "a", descricao: "Lançamento avulso A", valor: 1 as Cents }),
        ]}
      />,
    );

    const entradas = screen.getByRole("region", { name: "Entradas avulsas" });
    expect(within(entradas).getByText("Investimento avulso A")).toBeDefined();
    expect(within(entradas).getByText("1 · R$ 10,00 · 1 a receber")).toBeDefined();
    const gastos = screen.getByRole("region", { name: "Gastos do Mês" });
    expect(within(gastos).queryByText("Investimento avulso A")).toBeNull();
    expect(within(gastos).getByText("1 · R$ 0,01 · 1 a pagar")).toBeDefined();
    const cartao = screen.getByRole("region", { name: "Cartão de Crédito" });
    expect(within(cartao).queryByText("Investimento avulso A")).toBeNull();
  });

  it('a receita paga diz "Recebido"; o gasto e o investimento pagos, "Pago"; o não pago, "Previsto" (AC 7)', () => {
    render(
      <Tabela
        lancamentos={[
          item({ id: "r", natureza: "RECEITA", descricao: "Entrada paga", pagoEm: "2026-03-05" }),
          item({ id: "r2", natureza: "RECEITA", descricao: "Entrada prevista" }),
          item({ id: "d", descricao: "Gasto pago", pagoEm: "2026-03-05" }),
          item({
            id: "i",
            natureza: "INVESTIMENTO",
            descricao: "Aporte pago",
            pagoEm: "2026-03-05",
          }),
        ]}
      />,
    );

    const selo = (descricao: string) =>
      screen.getByRole("button", { name: new RegExp(`, ${descricao}$`), pressed: undefined });
    expect(selo("Entrada paga").textContent).toBe("Recebido, Entrada paga");
    expect(selo("Entrada prevista").textContent).toBe("Previsto, Entrada prevista");
    expect(selo("Gasto pago").textContent).toBe("Pago, Gasto pago");
    expect(selo("Aporte pago").textContent).toBe("Pago, Aporte pago");
  });
});

describe("o resumo do que mora em Todo mês (FTM-02)", () => {
  it('"Fixos" diz quantas são, quanto somam e quantas faltam pagar, e leva a "Saídas fixas" de Todo mês do mês aberto (ACs 1 e 3)', () => {
    render(
      <Tabela
        lancamentos={[
          item({ id: "f1", origem: "RECORRENCIA", descricao: "Conta fixa A", valor: 1 as Cents }),
          item({
            id: "f2",
            origem: "RECORRENCIA",
            descricao: "Conta fixa B",
            valor: 10 as Cents,
            pagoEm: "2026-03-05",
          }),
          item({ id: "f3", origem: "RECORRENCIA", descricao: "Conta fixa C", valor: 100 as Cents }),
          item({ id: "a", descricao: "Lançamento avulso A", valor: 1000 as Cents }),
        ]}
      />,
    );

    const fixos = resumoDe("Fixos");
    expect(within(fixos).getByText("3 · R$ 1,11 · 2 a pagar")).toBeDefined();
    expect(within(fixos).getByText("ver em Todo mês")).toBeDefined();
    expect(fixos.getAttribute("href")).toBe("/2026-03/fixos#secao-saidas");
  });

  it('"Entradas fixas" diz quantas faltam com "a receber", e leva a "Entradas fixas" de Todo mês (ACs 2 e 3)', () => {
    render(
      <Tabela
        competencia={"2027-01" as Competencia}
        lancamentos={[
          item({
            id: "s1",
            origem: "RECORRENCIA",
            natureza: "RECEITA",
            descricao: "Entrada fixa A",
            valor: 1000 as Cents,
            pagoEm: "2026-03-05",
          }),
          item({
            id: "s2",
            origem: "RECORRENCIA",
            natureza: "RECEITA",
            descricao: "Entrada fixa B",
            valor: 10000 as Cents,
          }),
          item({
            id: "x",
            natureza: "RECEITA",
            descricao: "Entrada avulsa A",
            valor: 100 as Cents,
          }),
        ]}
      />,
    );

    const entradas = resumoDe("Entradas fixas");
    expect(within(entradas).getByText("2 · R$ 110,00 · 1 a receber")).toBeDefined();
    expect(entradas.getAttribute("href")).toBe("/2027-01/fixos#secao-entradas");
    expect(screen.queryByRole("link", { name: /^Fixos / })).toBeNull();
  });

  it("cada linha de resumo traz os números do seu grupo, e não os do outro (ACs 1 e 2)", () => {
    render(
      <Tabela
        competencia={"2027-01" as Competencia}
        lancamentos={[
          item({
            id: "f1",
            origem: "RECORRENCIA",
            descricao: "Conta fixa A",
            valor: 1000 as Cents,
          }),
          item({
            id: "f2",
            origem: "RECORRENCIA",
            descricao: "Conta fixa B",
            valor: 2500 as Cents,
            pagoEm: "2027-01-10",
          }),
          item({ id: "f3", origem: "RECORRENCIA", descricao: "Conta fixa C", valor: 400 as Cents }),
          item({
            id: "s1",
            origem: "RECORRENCIA",
            natureza: "RECEITA",
            descricao: "Entrada fixa A",
            valor: 90000 as Cents,
          }),
        ]}
      />,
    );

    expect(within(resumoDe("Fixos")).getByText("3 · R$ 39,00 · 2 a pagar")).toBeDefined();
    expect(resumoDe("Fixos").getAttribute("href")).toBe("/2027-01/fixos#secao-saidas");
    expect(
      within(resumoDe("Entradas fixas")).getByText("1 · R$ 900,00 · 1 a receber"),
    ).toBeDefined();
  });

  it("os resumos vêm antes dos blocos, as entradas antes dos fixos, numa lista com nome", () => {
    render(<Tabela lancamentos={MES_INTEIRO} />);

    const lista = screen.getByRole("list", { name: "Em Todo mês" });
    expect(
      within(lista)
        .getAllByRole("link")
        .map((link) => link.getAttribute("href")),
    ).toEqual(["/2026-03/fixos#secao-entradas", "/2026-03/fixos#secao-saidas"]);
    const primeiroBloco = screen.getByRole("region", { name: "Entradas avulsas" });
    expect(
      lista.compareDocumentPosition(primeiroBloco) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).not.toBe(0);
  });

  it("conta só o que recebeu: com a lista já filtrada, o resumo é o do filtro (AC 4)", () => {
    render(
      <Tabela
        comFiltro
        lancamentos={[
          item({ id: "f2", origem: "RECORRENCIA", descricao: "Conta fixa B", valor: 10 as Cents }),
        ]}
      />,
    );

    expect(within(resumoDe("Fixos")).getByText("1 · R$ 0,10 · 1 a pagar")).toBeDefined();
  });

  it("o grupo sem ocorrência na lista recebida não tem linha (AC 5)", () => {
    render(<Tabela comFiltro lancamentos={[FIXO, AVULSO]} />);

    expect(resumoDe("Fixos")).toBeDefined();
    expect(screen.queryByRole("link", { name: /^Entradas fixas / })).toBeNull();
  });

  it("sem ocorrência de Todo mês, não há lista de resumos", () => {
    render(<Tabela lancamentos={[PARCELA, AVULSO, ENTRADA_AVULSA]} />);

    expect(screen.queryByRole("list", { name: "Em Todo mês" })).toBeNull();
    expect(screen.queryByText("ver em Todo mês")).toBeNull();
  });

  it("filtro que só acha ocorrências de Todo mês: os resumos, nenhum bloco e nenhum convite de mês vazio (Edge Case)", () => {
    render(<Tabela comFiltro lancamentos={[FIXO, ENTRADA_FIXA]} />);

    expect(screen.getAllByRole("link")).toHaveLength(2);
    expect(titulosDosBlocos()).toEqual([]);
    expect(screen.queryByText(/Nenhum lançamento neste mês ainda/)).toBeNull();
  });

  it("mês só com fixos, sem filtro: os resumos e os dois blocos de gasto vazios, sem o convite (Edge Case)", () => {
    render(<Tabela lancamentos={[FIXO]} />);

    expect(within(resumoDe("Fixos")).getByText("1 · R$ 10,00 · 1 a pagar")).toBeDefined();
    expect(titulosDosBlocos()).toEqual(["Cartão de Crédito", "Gastos do Mês"]);
    expect(screen.queryByText(/Nenhum lançamento neste mês ainda/)).toBeNull();
  });

  it("o resumo não é bloco que recolhe, e o cookie antigo com FIXOS não muda nada (Edge Case)", () => {
    render(<Tabela recolhidos={["FIXOS"]} lancamentos={MES_INTEIRO} />);

    const fixos = resumoDe("Fixos");
    expect(within(fixos).queryByRole("button")).toBeNull();
    expect(fixos.hasAttribute("aria-expanded")).toBe(false);
    for (const nome of ["Entradas avulsas", "Cartão de Crédito", "Gastos do Mês"]) {
      const botao = within(screen.getByRole("region", { name: nome })).getByRole("button", {
        name: nome,
      });
      expect(botao.getAttribute("aria-expanded")).toBe("true");
    }
  });

  it("o não pago de mês que já passou continua contando como a pagar", () => {
    render(
      <Tabela
        competenciaCorrente={"2026-04" as Competencia}
        lancamentos={[
          item({ id: "f1", origem: "RECORRENCIA", descricao: "Conta fixa A" }),
          item({
            id: "f2",
            origem: "RECORRENCIA",
            descricao: "Conta fixa B",
            pagoEm: "2026-04-02",
          }),
        ]}
      />,
    );

    expect(within(resumoDe("Fixos")).getByText("2 · R$ 20,00 · 1 a pagar")).toBeDefined();
  });
});

describe("identificação da parcela (PARC-08, AC 7)", () => {
  it("exibe 8/10 e quantas parcelas ainda faltam", () => {
    render(
      <TabelaLancamentos
        competenciaCorrente={MARCO}
        categorias={CATEGORIAS}
        cartoes={CARTOES}
        alternarPagamento={alternarOk}
        competencia={MARCO}
        editarValor={editarOk}
        excluir={excluirOk}
        excluirCompra={excluirCompraOk}
        opcoesDeCategoria={OPCOES}
        trocarCategoria={trocarOk}
        lancamentos={[
          item(
            {
              id: "1",
              origem: "PARCELA",
              descricao: "Compra parcelada B",
              compraId: "c1",
              numeroParcela: 8,
              recorrenciaId: null,
            },
            { numero: 8, total: 10, restantes: 2 },
          ),
        ]}
      />,
    );

    const cartao = screen.getByRole("region", { name: "Cartão de Crédito" });
    expect(within(cartao).getByText(/8\/10/)).toBeDefined();
    expect(parcelaDaLinha(cartao, "Compra parcelada B").textContent).toBe("8/10 · faltam 2");
  });

  it("na última parcela diz que é a última, em vez de faltam 0", () => {
    render(
      <TabelaLancamentos
        competenciaCorrente={MARCO}
        categorias={CATEGORIAS}
        cartoes={CARTOES}
        alternarPagamento={alternarOk}
        competencia={MARCO}
        editarValor={editarOk}
        excluir={excluirOk}
        excluirCompra={excluirCompraOk}
        opcoesDeCategoria={OPCOES}
        trocarCategoria={trocarOk}
        lancamentos={[
          item(
            {
              id: "1",
              origem: "PARCELA",
              descricao: "Compra parcelada B",
              compraId: "c1",
              numeroParcela: 10,
              recorrenciaId: null,
            },
            { numero: 10, total: 10, restantes: 0 },
          ),
        ]}
      />,
    );

    expect(
      parcelaDaLinha(
        screen.getByRole("region", { name: "Cartão de Crédito" }),
        "Compra parcelada B",
      ).textContent,
    ).toBe("10/10 · última");
  });
});

/**
 * Testes derivados de LST-05 (AC 2) e de DENS-01 (AC 2), que substitui o AC 1
 * de LST-05. A coluna Parcela apertava "(faltam 3 depois desta)" até quebrar
 * palavra por palavra; a parcela foi para baixo da descrição e, na lista
 * densa, para a mesma linha dela, curta.
 */
describe("parcela na linha da descrição (LST-05, DENS-01)", () => {
  function montar(itens: ReadonlyArray<LancamentoDoMes>) {
    return render(
      <TabelaLancamentos
        competenciaCorrente={MARCO}
        categorias={CATEGORIAS}
        cartoes={CARTOES}
        alternarPagamento={alternarOk}
        competencia={MARCO}
        editarValor={editarOk}
        excluir={excluirOk}
        excluirCompra={excluirCompraOk}
        opcoesDeCategoria={OPCOES}
        trocarCategoria={trocarOk}
        lancamentos={itens}
      />,
    );
  }

  function parcelaDaCompraB(numero: number, restantes: number): LancamentoDoMes {
    return item(
      {
        id: `p${numero}`,
        origem: "PARCELA",
        descricao: "Compra B",
        compraId: "c1",
        numeroParcela: numero,
      },
      { numero, total: 4, restantes },
    );
  }

  it("ao lado de Compra B, na mesma célula, 2/4 · faltam 2, com o número tabular (DENS-01, AC 2)", () => {
    montar([parcelaDaCompraB(2, 2)]);

    const cartao = screen.getByRole("region", { name: "Cartão de Crédito" });
    const trecho = parcelaDaLinha(cartao, "Compra B");
    expect(trecho.textContent).toBe("2/4 · faltam 2");
    expect(within(trecho).getByText("2/4").className).toContain("tabular");
  });

  it("na última, 4/4 · última (DENS-01, AC 2)", () => {
    montar([parcelaDaCompraB(4, 0)]);

    const cartao = screen.getByRole("region", { name: "Cartão de Crédito" });
    expect(parcelaDaLinha(cartao, "Compra B").textContent).toBe("4/4 · última");
  });

  it("na penúltima, ainda 3/4 · faltam 1, e não última (DENS-01, AC 2)", () => {
    montar([parcelaDaCompraB(3, 1)]);

    const cartao = screen.getByRole("region", { name: "Cartão de Crédito" });
    expect(parcelaDaLinha(cartao, "Compra B").textContent).toBe("3/4 · faltam 1");
  });

  it("nenhum bloco tem a coluna Parcela, nem o do Cartão (AC 2)", () => {
    montar([
      item({ id: "e", natureza: "RECEITA", descricao: "Entrada A" }),
      item({ id: "f", origem: "RECORRENCIA", descricao: "Conta fixa A" }),
      parcelaDaCompraB(2, 2),
      item({ id: "a", origem: "AVULSO", descricao: "Lançamento avulso A" }),
    ]);

    /* Três tabelas: o fixo não tem linha, só o resumo (FTM-01). */
    expect(screen.getAllByRole("table")).toHaveLength(3);
    expect(screen.getAllByRole("columnheader", { name: "Descrição" })).toHaveLength(3);
    expect(screen.queryByRole("columnheader", { name: "Parcela" })).toBeNull();
  });
});

describe("valores e situação", () => {
  it("formata o valor em reais e distingue previsto de pago", () => {
    render(
      <TabelaLancamentos
        competenciaCorrente={MARCO}
        categorias={CATEGORIAS}
        cartoes={CARTOES}
        alternarPagamento={alternarOk}
        competencia={MARCO}
        editarValor={editarOk}
        excluir={excluirOk}
        excluirCompra={excluirCompraOk}
        opcoesDeCategoria={OPCOES}
        trocarCategoria={trocarOk}
        lancamentos={[
          item({ id: "1", origem: "AVULSO", descricao: "Previsto A", valor: 33334 as Cents }),
          item({
            id: "2",
            origem: "AVULSO",
            descricao: "Pago A",
            valor: 33333 as Cents,
            pagoEm: "2026-03-12",
          }),
        ]}
      />,
    );

    expect(screen.getByText("R$ 333,34")).toBeDefined();
    expect(screen.getByText("R$ 333,33")).toBeDefined();
    expect(screen.getByText("Previsto")).toBeDefined();
    expect(screen.getByText("Pago")).toBeDefined();
  });
});

describe("estado vazio (UI-02, AC 6)", () => {
  it("explica o que fazer em vez de mostrar tabela em branco", () => {
    render(
      <TabelaLancamentos
        competenciaCorrente={MARCO}
        lancamentos={[]}
        categorias={CATEGORIAS}
        cartoes={CARTOES}
        alternarPagamento={alternarOk}
        competencia={MARCO}
        editarValor={editarOk}
        excluir={excluirOk}
        excluirCompra={excluirCompraOk}
        opcoesDeCategoria={OPCOES}
        trocarCategoria={trocarOk}
      />,
    );

    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.getByText(/Nenhum lançamento neste mês ainda/)).toBeDefined();
  });
});

/**
 * A coluna de categoria substituiu a de parcela onde esta era sempre vazia.
 * No Cartão a parcela continua informando, na célula da descrição, logo depois
 * dela (DENS-01, AC 2), e a coluna Parcela não existe em bloco nenhum (LST-05,
 * AC 2, que substitui o BLOCO-01 AC 7).
 */
describe("categoria na lista", () => {
  it("o bloco de cartão mostra categoria e a parcela na célula da descrição, sem coluna Parcela (LST-05, ACs 1 e 2; DENS-01, AC 2)", () => {
    render(
      <TabelaLancamentos
        competenciaCorrente={MARCO}
        categorias={CATEGORIAS}
        cartoes={CARTOES}
        alternarPagamento={alternarOk}
        competencia={MARCO}
        editarValor={editarOk}
        excluir={excluirOk}
        excluirCompra={excluirCompraOk}
        opcoesDeCategoria={OPCOES}
        trocarCategoria={trocarOk}
        lancamentos={[
          item(
            { id: "1", origem: "PARCELA", categoriaId: "cat-1" },
            { numero: 1, total: 3, restantes: 2 },
          ),
        ]}
      />,
    );

    const bloco = screen.getByRole("region", { name: "Cartão de Crédito" });
    expect(within(bloco).getByRole("columnheader", { name: "Categoria" })).toBeTruthy();
    expect(within(bloco).queryByRole("columnheader", { name: "Parcela" })).toBeNull();
    expect(parcelaDaLinha(bloco, "Lançamento avulso A").textContent).toBe("1/3 · faltam 2");
    expect(categoriaSelecionada(bloco, "Lançamento avulso A")).toBe("Categoria Um");
  });

  it("o bloco de gastos do mês mostra categoria e **não** mostra parcela", () => {
    render(
      <TabelaLancamentos
        competenciaCorrente={MARCO}
        categorias={CATEGORIAS}
        cartoes={CARTOES}
        alternarPagamento={alternarOk}
        competencia={MARCO}
        editarValor={editarOk}
        excluir={excluirOk}
        excluirCompra={excluirCompraOk}
        opcoesDeCategoria={OPCOES}
        trocarCategoria={trocarOk}
        lancamentos={[item({ id: "2", origem: "AVULSO", categoriaId: "cat-1" })]}
      />,
    );

    const bloco = screen.getByRole("region", { name: "Gastos do Mês" });
    expect(within(bloco).getByRole("columnheader", { name: "Categoria" })).toBeTruthy();
    expect(within(bloco).queryByRole("columnheader", { name: "Parcela" })).toBeNull();
    expect(categoriaSelecionada(bloco, "Lançamento avulso A")).toBe("Categoria Um");
  });

  it("lançamento sem categoria diz isso, em vez de deixar a célula muda", () => {
    render(
      <TabelaLancamentos
        competenciaCorrente={MARCO}
        categorias={CATEGORIAS}
        cartoes={CARTOES}
        alternarPagamento={alternarOk}
        competencia={MARCO}
        editarValor={editarOk}
        excluir={excluirOk}
        excluirCompra={excluirCompraOk}
        opcoesDeCategoria={OPCOES}
        trocarCategoria={trocarOk}
        lancamentos={[item({ id: "3", origem: "AVULSO", categoriaId: null })]}
      />,
    );

    expect(categoriaSelecionada(document.body, "Lançamento avulso A")).toBe("Sem categoria");
  });

  it("categoria que saiu do cadastro não apaga a linha nem quebra a tabela", () => {
    render(
      <TabelaLancamentos
        competenciaCorrente={MARCO}
        categorias={CATEGORIAS}
        cartoes={CARTOES}
        alternarPagamento={alternarOk}
        competencia={MARCO}
        editarValor={editarOk}
        excluir={excluirOk}
        excluirCompra={excluirCompraOk}
        opcoesDeCategoria={OPCOES}
        trocarCategoria={trocarOk}
        lancamentos={[item({ id: "4", origem: "AVULSO", categoriaId: "cat-sumida" })]}
      />,
    );

    expect(categoriaSelecionada(document.body, "Lançamento avulso A")).toBe("Categoria removida");
  });
});

/**
 * Testes derivados de TRC-01 (ACs 1 e 2), TRC-02 (ACs 1 e 3) e do Done-when de
 * T8. A entrada é sempre receita e não troca de categoria; tudo o que não é
 * entrada, investimento inclusive, troca na linha.
 */
describe("Receita na entrada e seletor no gasto (TRC-01, TRC-02)", () => {
  function montar(itens: ReadonlyArray<LancamentoDoMes>) {
    return render(
      <TabelaLancamentos
        competenciaCorrente={MARCO}
        categorias={CATEGORIAS}
        cartoes={CARTOES}
        alternarPagamento={alternarOk}
        competencia={MARCO}
        editarValor={editarOk}
        excluir={excluirOk}
        excluirCompra={excluirCompraOk}
        opcoesDeCategoria={OPCOES}
        trocarCategoria={trocarOk}
        lancamentos={itens}
      />,
    );
  }

  it("entrada sem categoria e entrada com categoria dizem Receita, sem seletor (TRC-01, ACs 1 e 2)", () => {
    montar([
      item({ id: "e1", natureza: "RECEITA", descricao: "Entrada A", categoriaId: null }),
      item({
        id: "e2",
        natureza: "RECEITA",
        valor: 500000 as Cents,
        descricao: "Entrada B",
        categoriaId: "cat-1",
      }),
    ]);

    const entradas = screen.getByRole("region", { name: "Entradas avulsas" });
    /* "Na coluna Categoria": a célula sob aquele cabeçalho, e não a linha. */
    const colunaCategoria = within(entradas)
      .getAllByRole("columnheader")
      .indexOf(within(entradas).getByRole("columnheader", { name: "Categoria" }));
    for (const descricao of ["Entrada A", "Entrada B"]) {
      const linha = within(entradas).getByRole("row", { name: new RegExp(descricao) });
      const celulas = within(linha).getAllByRole("cell");
      expect(celulas[colunaCategoria]?.textContent).toBe("Receita");
      expect(within(linha).queryByRole("combobox")).toBeNull();
    }
    expect(within(entradas).queryByText("Categoria Um")).toBeNull();
    expect(within(entradas).queryByText("Sem categoria")).toBeNull();
  });

  it("despesa tem o seletor com a categoria gravada selecionada e as ativas como opções (TRC-02, AC 1)", () => {
    montar([item({ id: "d1", descricao: "Gasto A", categoriaId: "cat-1" })]);

    const seletor = screen.getByRole<HTMLSelectElement>("combobox", {
      name: "Categoria de Gasto A",
    });
    expect(categoriaSelecionada(document.body, "Gasto A")).toBe("Categoria Um");
    expect([...seletor.options].map((opcao) => opcao.textContent)).toEqual([
      "Sem categoria",
      "Categoria Um",
    ]);
    expect(screen.queryByText("Receita")).toBeNull();
  });

  /* A cor vem das opções que a página monta: a tabela as entrega ao seletor
     da linha, e não as perde no caminho (COR-03, AC 2). */
  it("o seletor da linha tem a cor da categoria gravada, vinda das opções (COR-03, AC 2)", () => {
    montar([item({ id: "d1", descricao: "Conta fixa A", categoriaId: "cat-1" })]);

    const seletor = screen.getByRole<HTMLSelectElement>("combobox", {
      name: "Categoria de Conta fixa A",
    });
    expect(seletor.className.split(/\s+/)).toEqual(
      expect.arrayContaining(["bg-cat-verde-fundo", "text-cat-verde-texto"]),
    );
  });

  it("investimento também tem o seletor, como despesa (TRC-02, AC 1)", () => {
    montar([
      item({ id: "i1", natureza: "INVESTIMENTO", descricao: "Investimento A", categoriaId: null }),
    ]);

    expect(categoriaSelecionada(document.body, "Investimento A")).toBe("Sem categoria");
    expect(screen.queryByText("Receita")).toBeNull();
  });

  it("gasto com categoria arquivada mostra o nome dela selecionado, como opção a mais (TRC-02, AC 3)", () => {
    montar([item({ id: "d2", descricao: "Gasto A", categoriaId: "cat-arquivada" })]);

    const seletor = screen.getByRole<HTMLSelectElement>("combobox", {
      name: "Categoria de Gasto A",
    });
    expect(categoriaSelecionada(document.body, "Gasto A")).toBe("Categoria Arquivada");
    expect([...seletor.options].map((opcao) => opcao.textContent)).toEqual([
      "Sem categoria",
      "Categoria Um",
      "Categoria Arquivada",
    ]);
  });
});

/*
 * Com a lista densa, "Excluir" mora no menu "⋯" da linha (DENS-02): a linha
 * do avulso tem o "⋯", e o "Excluir" só aparece com o menu aberto.
 */
describe("excluir aparece só onde é permitido (AVUL-03, AC 6; DENS-02)", () => {
  it('oferece o controle na linha de lançamento avulso, dentro do menu "⋯" (DENS-02, ACs 1, 3 e 6)', async () => {
    render(
      <TabelaLancamentos
        competenciaCorrente={MARCO}
        categorias={CATEGORIAS}
        cartoes={CARTOES}
        alternarPagamento={alternarOk}
        competencia={MARCO}
        editarValor={editarOk}
        excluir={excluirOk}
        excluirCompra={excluirCompraOk}
        opcoesDeCategoria={OPCOES}
        trocarCategoria={trocarOk}
        lancamentos={[item({ id: "1", origem: "AVULSO", descricao: "Almoço" })]}
      />,
    );

    expect(screen.queryByRole("button", { name: /^Excluir/ })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Mais ações para Almoço" }));
    expect(screen.getByRole("button", { name: "Excluir, Almoço" })).toBeDefined();
  });

  /*
   * Antes de EXC-01 a parcela não tinha "⋯": removê-la quebrava a soma da
   * compra. Agora ela sai desta em diante, com a soma conservada (AD-027).
   */
  it('oferece o "⋯" na linha de parcela, e aberto ele mostra "Excluir" (EXC-01, ACs 1 e 2)', async () => {
    render(
      <TabelaLancamentos
        competenciaCorrente={MARCO}
        categorias={CATEGORIAS}
        cartoes={CARTOES}
        alternarPagamento={alternarOk}
        competencia={MARCO}
        editarValor={editarOk}
        excluir={excluirOk}
        excluirCompra={excluirCompraOk}
        opcoesDeCategoria={OPCOES}
        trocarCategoria={trocarOk}
        lancamentos={[
          item(
            {
              id: "1",
              origem: "PARCELA",
              descricao: "Compra parcelada A",
              compraId: "c1",
              numeroParcela: 1,
            },
            { numero: 1, total: 3, restantes: 2 },
          ),
        ]}
      />,
    );

    expect(screen.queryByRole("button", { name: /^Excluir/ })).toBeNull();
    await userEvent.click(
      screen.getByRole("button", { name: "Mais ações para Compra parcelada A" }),
    );
    expect(screen.getByRole("button", { name: "Excluir, Compra parcelada A" })).toBeDefined();
  });

  it('a ocorrência de fixo e a de entrada fixa não têm "⋯", "Editar" nem "Excluir" aqui: o fixo se administra em Todo mês (FTM-01, AC 1)', () => {
    render(<Tabela lancamentos={[FIXO, ENTRADA_FIXA, AVULSO]} />, comEditar("f", "s", "a"));

    for (const descricao of ["Conta fixa A", "Entrada fixa A"]) {
      expect(screen.queryByRole("button", { name: `Mais ações para ${descricao}` })).toBeNull();
      expect(screen.queryByRole("button", { name: `Editar, ${descricao}` })).toBeNull();
      expect(screen.queryByRole("button", { name: `Excluir, ${descricao}` })).toBeNull();
    }
    /* O avulso, na mesma lista, continua com o menu dele. */
    expect(
      screen.getByRole("button", { name: "Mais ações para Lançamento avulso A" }),
    ).toBeDefined();
  });

  it("oferece na receita avulsa, que também é cancelável", async () => {
    render(
      <TabelaLancamentos
        competenciaCorrente={MARCO}
        categorias={CATEGORIAS}
        cartoes={CARTOES}
        alternarPagamento={alternarOk}
        competencia={MARCO}
        editarValor={editarOk}
        excluir={excluirOk}
        excluirCompra={excluirCompraOk}
        opcoesDeCategoria={OPCOES}
        trocarCategoria={trocarOk}
        lancamentos={[
          item({ id: "1", origem: "AVULSO", natureza: "RECEITA", descricao: "Pix recebido" }),
        ]}
      />,
    );

    await userEvent.click(screen.getByRole("button", { name: "Mais ações para Pix recebido" }));
    expect(screen.getByRole("button", { name: "Excluir, Pix recebido" })).toBeDefined();
  });
});

/**
 * Testes derivados de EXC-01 (ACs 1, 2 e 4) e EXC-02 (ACs 1, 8 e 9): o "⋯" da
 * parcela monta o aviso com o que a visão do mês calculou, e chama a action
 * que a página passou. Compra em 4x de R$ 10,00, de dezembro de 2026 a março
 * de 2027, vista na 2/4.
 */
describe('o "⋯" da parcela exclui desta em diante (EXC-01, EXC-02)', () => {
  const PLANO: ExclusaoDaParcela = {
    tipo: "PLANO",
    parcelas: 3,
    primeira: "2027-01",
    ultima: "2027-03",
    totalCentavos: 3000,
    pagasQueFicam: 0,
    inteira: false,
  };

  function montar(excluirCompra: typeof excluirCompraDestaParcela = excluirCompraOk) {
    render(
      <TabelaLancamentos
        competenciaCorrente={MARCO}
        categorias={CATEGORIAS}
        cartoes={CARTOES}
        alternarPagamento={alternarOk}
        competencia={MARCO}
        editarValor={editarOk}
        excluir={excluirOk}
        excluirCompra={excluirCompra}
        opcoesDeCategoria={OPCOES}
        trocarCategoria={trocarOk}
        lancamentos={[
          item(
            {
              id: "parcela-2",
              origem: "PARCELA",
              descricao: "Compra A",
              compraId: "c1",
              numeroParcela: 2,
            },
            { numero: 2, total: 4, restantes: 2, exclusao: PLANO },
          ),
          item({ id: "avulso-1", origem: "AVULSO", descricao: "Almoço" }),
        ]}
      />,
    );
    return screen.getByRole("button", { name: "Mais ações para Compra A" });
  }

  const AVISO =
    "Excluir Compra A desta parcela em diante? Saem 3 parcelas, de Janeiro de 2027 a Março de 2027, somando R$ 30,00. As anteriores ficam.";

  it('"Excluir" mostra, dentro do menu aberto, o aviso que a visão do mês calculou (EXC-02, AC 1)', async () => {
    const menu = montar();
    await userEvent.click(menu);

    await userEvent.click(screen.getByRole("button", { name: "Excluir, Compra A" }));

    const painel = document.getElementById(menu.getAttribute("aria-controls") ?? "");
    expect(painel).not.toBeNull();
    expect(within(painel as HTMLElement).getByText(AVISO)).toBeDefined();
  });

  it('"Excluir desta em diante" chama a action que a página passou, com o id da parcela (EXC-02, AC 8)', async () => {
    const excluirCompra = vi.fn(async () => ({
      ok: true as const,
      data: { parcelasExcluidas: 3 },
    }));
    const menu = montar(excluirCompra as unknown as typeof excluirCompraDestaParcela);
    await userEvent.click(menu);
    await userEvent.click(screen.getByRole("button", { name: "Excluir, Compra A" }));

    await userEvent.click(screen.getByRole("button", { name: "Excluir desta em diante" }));

    expect(excluirCompra).toHaveBeenCalledWith({ lancamentoId: "parcela-2" });
    expect(excluirOk).not.toHaveBeenCalledWith("parcela-2");
  });

  it('"Cancelar" fecha o menu sem excluir, com o foco no "⋯" (EXC-02, AC 9)', async () => {
    const excluirCompra = vi.fn();
    const menu = montar(excluirCompra as unknown as typeof excluirCompraDestaParcela);
    await userEvent.click(menu);
    await userEvent.click(screen.getByRole("button", { name: "Excluir, Compra A" }));

    await userEvent.click(screen.getByRole("button", { name: "Cancelar" }));

    expect(menu.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByText(AVISO)).toBeNull();
    expect(document.activeElement).toBe(menu);
    expect(excluirCompra).not.toHaveBeenCalled();
  });

  it('Escape fecha o aviso com o foco no "⋯", e reabrir mostra "Excluir" de novo, sem o aviso (EXC-02, AC 9)', async () => {
    const menu = montar();
    await userEvent.click(menu);
    await userEvent.click(screen.getByRole("button", { name: "Excluir, Compra A" }));

    await userEvent.keyboard("{Escape}");
    expect(menu.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(menu);
    await userEvent.click(menu);

    expect(screen.getByRole("button", { name: "Excluir, Compra A" })).toBeDefined();
    expect(screen.queryByText(AVISO)).toBeNull();
  });

  it("clicar fora fecha o aviso sem excluir (EXC-02, AC 9)", async () => {
    const excluirCompra = vi.fn();
    const menu = montar(excluirCompra as unknown as typeof excluirCompraDestaParcela);
    await userEvent.click(menu);
    await userEvent.click(screen.getByRole("button", { name: "Excluir, Compra A" }));

    await userEvent.click(document.body);

    expect(menu.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByText(AVISO)).toBeNull();
    expect(excluirCompra).not.toHaveBeenCalled();
  });

  it('o avulso continua em dois toques, "Excluir" e "Confirmar?", sem o aviso da parcela (EXC-01, AC 4)', async () => {
    montar();
    await userEvent.click(screen.getByRole("button", { name: "Mais ações para Almoço" }));

    await userEvent.click(screen.getByRole("button", { name: "Excluir, Almoço" }));

    expect(screen.getByRole("button", { name: "Confirmar?, excluir Almoço" })).toBeDefined();
    expect(screen.queryByRole("button", { name: "Excluir desta em diante" })).toBeNull();
    expect(screen.queryByText(/desta parcela em diante/)).toBeNull();
  });
});

/**
 * Testes derivados de VENC-01 (AC 6). O terceiro estado existia na regra e não
 * existia na tela: `situacaoDe` sabia devolver vencido, e nada na lista dizia.
 *
 * A competência corrente é **parâmetro**, e é o que estes casos variam: a
 * mesma linha é pendente ou vencida conforme o mês de hoje, e não conforme o
 * mês aberto.
 */
describe("a situação vencida aparece na linha (VENC-01, AC 6)", () => {
  const SETEMBRO = "2026-09" as Competencia;
  const ABRIL = "2026-04" as Competencia;

  function montar(corrente: Competencia, campos: Partial<Lancamento> & { id: string }) {
    return render(
      <TabelaLancamentos
        competenciaCorrente={corrente}
        categorias={CATEGORIAS}
        cartoes={CARTOES}
        alternarPagamento={alternarOk}
        competencia={MARCO}
        editarValor={editarOk}
        excluir={excluirOk}
        excluirCompra={excluirCompraOk}
        opcoesDeCategoria={OPCOES}
        trocarCategoria={trocarOk}
        lancamentos={[item(campos)]}
      />,
    );
  }

  it("distingue o não pago de mês anterior pela palavra, e não só pela cor", () => {
    montar(SETEMBRO, { id: "1", descricao: "Atrasada A" });

    const linha = screen.getByRole("row", { name: /Atrasada A/ });
    expect(within(linha).getByText("Vencido")).toBeDefined();
  });

  it("no mês corrente o mesmo não pago segue previsto, e não vencido", () => {
    montar(MARCO, { id: "1", descricao: "Atrasada A" });

    const linha = screen.getByRole("row", { name: /Atrasada A/ });
    expect(within(linha).queryByText("Vencido")).toBeNull();
    expect(within(linha).getByText("Previsto")).toBeDefined();
  });

  it("competência futura não é vencida", () => {
    montar(MARCO, { id: "1", descricao: "Futura A", competencia: ABRIL });

    expect(screen.queryByText("Vencido")).toBeNull();
  });

  it("pago de mês anterior continua pago, e nunca vencido", () => {
    montar(SETEMBRO, { id: "1", descricao: "Quitada A", pagoEm: "2026-03-12" });

    const linha = screen.getByRole("row", { name: /Quitada A/ });
    expect(within(linha).queryByText("Vencido")).toBeNull();
    expect(within(linha).getByText("Pago")).toBeDefined();
  });

  /* O selo não vira um toggle de três posições: ele continua ligando e
     desligando o pagamento, e o vencido entra ao lado. */
  it("o selo continua sendo o botão que alterna o pagamento", () => {
    montar(SETEMBRO, { id: "1", descricao: "Atrasada A" });

    const selo = screen.getByRole("button", { name: "Previsto, Atrasada A" });
    expect(selo.getAttribute("aria-pressed")).toBe("false");
    expect(screen.queryByRole("button", { name: /^Vencido/ })).toBeNull();
  });
});

describe("os dois controles da linha continuam separados (TOQUE-01)", () => {
  /*
   * Com o alvo a 44 × 44 os dois controles ficam encostados se nada os
   * separar, e no celular a pessoa precisa **ver** onde um acaba. O tamanho é
   * medido no e2e; o que se trava aqui é o espaçamento entre eles.
   */
  /* Com a lista densa, o controle ao lado do selo é o "⋯" do menu (DENS-02). */
  it('o selo e o "⋯" ficam no mesmo contêiner, com espaçamento entre si', () => {
    render(
      <TabelaLancamentos
        competenciaCorrente={MARCO}
        categorias={CATEGORIAS}
        cartoes={CARTOES}
        alternarPagamento={alternarOk}
        competencia={MARCO}
        editarValor={editarOk}
        excluir={excluirOk}
        excluirCompra={excluirCompraOk}
        opcoesDeCategoria={OPCOES}
        trocarCategoria={trocarOk}
        lancamentos={[item({ id: "1", origem: "AVULSO", descricao: "Almoço" })]}
      />,
    );

    const selo = screen.getByRole("button", { name: /Previsto/ });
    const menu = screen.getByRole("button", { name: "Mais ações para Almoço" });
    const contêiner = selo.parentElement;

    expect(contêiner).not.toBeNull();
    expect(contêiner?.contains(menu)).toBe(true);
    expect(contêiner?.className).toContain("gap-2");
  });
});

describe("o vazio do mês oferece a saída (VAZIO-01, ACs 1 e 4)", () => {
  /* O gatilho do cadastro vive no topo da página, montado uma vez só
     (AD-014). Aqui ele entra como dublê, com o mesmo contrato ARIA que o
     `DialogoDeCadastro` declara, para provar que o controle do estado vazio
     abre o cadastro que já existe em vez de montar um segundo. */
  function montarVazio(aoAbrirCadastro: () => void) {
    render(
      <>
        <button type="button" aria-haspopup="dialog" onClick={aoAbrirCadastro}>
          + Novo lançamento
        </button>
        <TabelaLancamentos
          competenciaCorrente={MARCO}
          lancamentos={[]}
          categorias={CATEGORIAS}
          cartoes={CARTOES}
          alternarPagamento={alternarOk}
          competencia={MARCO}
          editarValor={editarOk}
          excluir={excluirOk}
          excluirCompra={excluirCompraOk}
          opcoesDeCategoria={OPCOES}
          trocarCategoria={trocarOk}
        />
      </>,
    );
  }

  it("oferece o controle que abre o cadastro", async () => {
    const abrirCadastro = vi.fn();
    montarVazio(abrirCadastro);

    await userEvent.click(
      screen.getByRole("button", { name: "+ Cadastrar o primeiro lançamento" }),
    );

    expect(abrirCadastro).toHaveBeenCalledTimes(1);
  });

  it("não manda procurar o cadastro em posição que ele não ocupa", () => {
    montarVazio(vi.fn());

    const aviso = screen.getByText(/Nenhum lançamento neste mês ainda/);

    expect(aviso.textContent).not.toContain("abaixo");
  });
});

/**
 * Testes derivados de LST-02 (ACs 1 a 5) e dos dois Edge Cases do bloco: o
 * filtro que esvazia um bloco e o cookie com bloco que não existe.
 *
 * Os totais são escolhidos pela aritmética, e não copiados do exemplo da
 * spec (AD-009): 25 fixos de R$ 100,00 e um de R$ 100,26 somam R$ 2.600,26.
 */
describe("blocos que recolhem, com resumo e cookie (LST-02)", () => {
  const ABRIL = "2026-04" as Competencia;
  const PAGO_EM = "2026-03-05";

  /** 26 compras no cartão, 6 pagas: "26 · R$ 2.600,26 · 20 a pagar". */
  const VINTE_E_SEIS_COMPRAS = Array.from({ length: 26 }, (_, posicao) =>
    item({
      id: `c-${posicao + 1}`,
      origem: "PARCELA",
      descricao: `Compra ${posicao + 1}`,
      valor: (posicao === 25 ? 10026 : 10000) as Cents,
      pagoEm: posicao < 6 ? PAGO_EM : null,
    }),
  );

  const MES = [
    item({
      id: "r",
      natureza: "RECEITA",
      descricao: "Entrada A",
      valor: 500000 as Cents,
      pagoEm: PAGO_EM,
    }),
    item({ id: "f", origem: "RECORRENCIA", descricao: "Conta fixa A", valor: 12345 as Cents }),
    item(
      { id: "c1", origem: "PARCELA", descricao: "Compra A", valor: 25000 as Cents, compraId: "c" },
      { numero: 1, total: 2, restantes: 1 },
    ),
    item(
      {
        id: "c2",
        origem: "PARCELA",
        descricao: "Compra B",
        valor: 25001 as Cents,
        compraId: "d",
        pagoEm: PAGO_EM,
      },
      { numero: 2, total: 2, restantes: 0 },
    ),
    item({ id: "a", origem: "AVULSO", descricao: "Gasto A", valor: 99 as Cents }),
  ];

  function tabela(
    lancamentos: ReadonlyArray<LancamentoDoMes>,
    opcoes: { recolhidos?: ReadonlyArray<ChaveRecolhivel>; corrente?: Competencia } = {},
  ) {
    return (
      <TabelaLancamentos
        competenciaCorrente={opcoes.corrente ?? MARCO}
        categorias={CATEGORIAS}
        cartoes={CARTOES}
        alternarPagamento={alternarOk}
        competencia={MARCO}
        editarValor={editarOk}
        excluir={excluirOk}
        excluirCompra={excluirCompraOk}
        opcoesDeCategoria={OPCOES}
        trocarCategoria={trocarOk}
        recolhidos={opcoes.recolhidos}
        lancamentos={lancamentos}
      />
    );
  }

  const bloco = (nome: string) => screen.getByRole("region", { name: nome });
  const botaoDo = (nome: string) => within(bloco(nome)).getByRole("button", { name: nome });

  /** O valor do cookie como o navegador o guarda, sem os atributos. */
  function cookieDosBlocos(): string | undefined {
    return document.cookie
      .split("; ")
      .find((par) => par.startsWith("blocos-recolhidos="))
      ?.slice("blocos-recolhidos=".length);
  }

  beforeEach(() => {
    // biome-ignore lint/suspicious/noDocumentCookie: o jsdom guarda o cookie entre os testes do arquivo; apagá-lo é o que isola cada caso.
    document.cookie = "blocos-recolhidos=; path=/; max-age=0";
  });

  describe("o resumo no cabeçalho (AC 1)", () => {
    it('Cartão de Crédito diz "26 · R$ 2.600,26 · 20 a pagar" a partir das linhas recebidas', () => {
      render(tabela(VINTE_E_SEIS_COMPRAS));

      expect(
        within(bloco("Cartão de Crédito")).getByText("26 · R$ 2.600,26 · 20 a pagar"),
      ).toBeDefined();
    });

    it("cada um dos três blocos traz o próprio resumo, e o fixo vai no resumo de Todo mês", () => {
      render(tabela(MES));

      expect(
        within(bloco("Entradas avulsas")).getByText("1 · R$ 5.000,00 · 0 a receber"),
      ).toBeDefined();
      expect(within(resumoDe("Fixos")).getByText("1 · R$ 123,45 · 1 a pagar")).toBeDefined();
      expect(
        within(bloco("Cartão de Crédito")).getByText("2 · R$ 500,01 · 1 a pagar"),
      ).toBeDefined();
      expect(within(bloco("Gastos do Mês")).getByText("1 · R$ 0,99 · 1 a pagar")).toBeDefined();
    });

    /* Vencido é não pago lido pelo calendário: continua a pagar. */
    it("o vencido conta como a pagar", () => {
      render(tabela(MES, { corrente: ABRIL }));

      expect(within(bloco("Gastos do Mês")).getByText("1 · R$ 0,99 · 1 a pagar")).toBeDefined();
      expect(
        within(bloco("Cartão de Crédito")).getByText("2 · R$ 500,01 · 1 a pagar"),
      ).toBeDefined();
    });

    it("bloco que o filtro esvaziou mostra 0 e a frase de bloco vazio (Edge Case)", () => {
      render(tabela([item({ id: "a", origem: "AVULSO", descricao: "Gasto A" })]));

      const cartao = bloco("Cartão de Crédito");
      expect(within(cartao).getByText("0 · R$ 0,00 · 0 a pagar")).toBeDefined();
      expect(within(cartao).getByText("Nenhum lançamento neste bloco.")).toBeDefined();
    });
  });

  describe("recolher e expandir pelo cabeçalho (AC 2)", () => {
    it("o botão do cabeçalho expõe aria-expanded e aria-controls apontando para as linhas", () => {
      render(tabela(MES));

      const botao = botaoDo("Gastos do Mês");
      const controlado = document.getElementById(botao.getAttribute("aria-controls") ?? "");
      expect(botao.getAttribute("aria-expanded")).toBe("true");
      expect(controlado?.contains(within(bloco("Gastos do Mês")).getByRole("table"))).toBe(true);
    });

    it("acionado, as linhas do bloco somem; acionado de novo, voltam", async () => {
      render(tabela(MES));
      const botao = botaoDo("Gastos do Mês");

      await userEvent.click(botao);

      expect(botao.getAttribute("aria-expanded")).toBe("false");
      expect(within(bloco("Gastos do Mês")).queryByRole("row")).toBeNull();
      expect(within(bloco("Gastos do Mês")).getByText("1 · R$ 0,99 · 1 a pagar")).toBeDefined();
      expect(within(bloco("Cartão de Crédito")).getAllByRole("row")).toHaveLength(3);

      await userEvent.click(botao);

      expect(botao.getAttribute("aria-expanded")).toBe("true");
      expect(within(bloco("Gastos do Mês")).getByText("Gasto A")).toBeDefined();
      expect(within(bloco("Gastos do Mês")).getAllByRole("row")).toHaveLength(2);
    });
  });

  describe("o estado vai para o cookie blocos-recolhidos (AC 3)", () => {
    it("cada clique grava as chaves dos blocos recolhidos naquele momento", async () => {
      render(tabela(MES));

      await userEvent.click(botaoDo("Gastos do Mês"));
      expect(cookieDosBlocos()).toBe("AVULSOS");

      await userEvent.click(botaoDo("Cartão de Crédito"));
      expect(cookieDosBlocos()).toBe("AVULSOS,CARTAO");

      await userEvent.click(botaoDo("Gastos do Mês"));
      expect(cookieDosBlocos()).toBe("CARTAO");
    });

    it("Entradas avulsas e Gastos do Mês gravam as próprias chaves", async () => {
      render(tabela(MES));

      await userEvent.click(botaoDo("Entradas avulsas"));
      await userEvent.click(botaoDo("Gastos do Mês"));

      expect(cookieDosBlocos()).toBe("ENTRADAS,AVULSOS");
    });

    it("o cookie vale para o app inteiro e dura um ano", async () => {
      const escrita = vi.spyOn(Document.prototype, "cookie", "set");
      render(tabela(MES));

      await userEvent.click(botaoDo("Cartão de Crédito"));

      const gravado = String(escrita.mock.lastCall?.[0]);
      escrita.mockRestore();
      expect(gravado).toMatch(/^blocos-recolhidos=CARTAO;/);
      expect(gravado).toMatch(/; path=\/(;|$)/);
      expect(gravado).toMatch(/; max-age=31536000(;|$)/);
    });
  });

  describe("o estado inicial vem do servidor (ACs 4 e 5)", () => {
    it('recebendo recolhidos={["CARTAO"]}, Cartão de Crédito vem fechado já no HTML do servidor', () => {
      const html = renderToStaticMarkup(
        <ProvedorDeAvisos>{tabela(MES, { recolhidos: ["CARTAO"] })}</ProvedorDeAvisos>,
      );
      const pagina = new DOMParser().parseFromString(html, "text/html");

      const cartao = pagina.querySelector("#bloco-cartao button");
      const gastos = pagina.querySelector("#bloco-avulsos button");
      expect(cartao?.getAttribute("aria-expanded")).toBe("false");
      expect(
        pagina.getElementById(cartao?.getAttribute("aria-controls") ?? "")?.hasAttribute("hidden"),
      ).toBe(true);
      expect(gastos?.getAttribute("aria-expanded")).toBe("true");
      expect(
        pagina.getElementById(gastos?.getAttribute("aria-controls") ?? "")?.hasAttribute("hidden"),
      ).toBe(false);
    });

    it('recebendo recolhidos={["CARTAO"]}, Cartão de Crédito está fechado desde o primeiro render', () => {
      render(tabela(MES, { recolhidos: ["CARTAO"] }));

      expect(botaoDo("Cartão de Crédito").getAttribute("aria-expanded")).toBe("false");
      expect(within(bloco("Cartão de Crédito")).queryByRole("row")).toBeNull();
      expect(within(bloco("Gastos do Mês")).getAllByRole("row")).toHaveLength(2);
    });

    it("sem cookie, os três blocos abrem", () => {
      render(tabela(MES));

      for (const nome of ["Entradas avulsas", "Cartão de Crédito", "Gastos do Mês"]) {
        expect(botaoDo(nome).getAttribute("aria-expanded")).toBe("true");
      }
    });

    it("chave desconhecida no cookie é ignorada, e o resto vale (Edge Case)", () => {
      render(tabela(MES, { recolhidos: lerBlocosRecolhidos("CARTAO,QUALQUER") }));

      expect(botaoDo("Cartão de Crédito").getAttribute("aria-expanded")).toBe("false");
      for (const nome of ["Entradas avulsas", "Gastos do Mês"]) {
        expect(botaoDo(nome).getAttribute("aria-expanded")).toBe("true");
      }
    });
  });
});

describe("o valor de cada linha se corrige nela mesma (EDV-02)", () => {
  function montar() {
    render(
      <TabelaLancamentos
        competenciaCorrente={MARCO}
        categorias={CATEGORIAS}
        cartoes={CARTOES}
        alternarPagamento={alternarOk}
        competencia={MARCO}
        editarValor={editarOk}
        excluir={excluirOk}
        excluirCompra={excluirCompraOk}
        opcoesDeCategoria={OPCOES}
        trocarCategoria={trocarOk}
        lancamentos={[
          item(
            {
              id: "p-2",
              origem: "PARCELA",
              descricao: "Compra A",
              compraId: "c1",
              numeroParcela: 2,
            },
            { numero: 2, total: 4, restantes: 2 },
          ),
          item({ id: "a-1", descricao: "Avulso no cartão" }, null, "CARTAO"),
          item({ id: "a-2", descricao: "Gasto do mês" }),
          item({ id: "a-3", descricao: "Entrada avulsa", natureza: "RECEITA" }),
          item({
            id: "f-1",
            origem: "RECORRENCIA",
            recorrenciaId: "r1",
            valorPrevisto: 1000 as Cents,
            descricao: "Conta fixa",
          }),
        ]}
      />,
      comEditar("p-2", "a-1", "a-2", "a-3", "f-1"),
    );
  }

  const linha = (descricao: string) =>
    within(screen.getByText(descricao).closest("tr") as HTMLElement);

  it.each([
    ["Compra A", "p-2"],
    ["Avulso no cartão", "a-1"],
    ["Gasto do mês", "a-2"],
    ["Entrada avulsa", "a-3"],
  ])(
    '%s: o valor é editável, e o "⋯" tem "Editar" antes de "Excluir" (AC 1; EDL-02, AC 1)',
    async (descricao, id) => {
      montar();
      expect(
        linha(descricao).getByRole("button", {
          name: new RegExp(`editar o valor de ${descricao}$`),
        }),
      ).toBeDefined();

      const gatilho = linha(descricao).getByRole("button", {
        name: `Mais ações para ${descricao}`,
      });
      /* É por este id que a janela de edição devolve o foco (EDL-02, AC 9). */
      expect(gatilho.id).toBe(`menu-${id}`);
      await userEvent.click(gatilho);

      const menu = document.getElementById(gatilho.getAttribute("aria-controls") ?? "");
      expect(
        within(menu as HTMLElement)
          .getAllByRole("button")
          .map((acao) => acao.textContent),
      ).toEqual([`Editar, ${descricao}`, `Excluir, ${descricao}`]);
    },
  );

  it("a parcela grava pela action que a página passou, com o id dela (ACs 3 e 4)", async () => {
    montar();

    await userEvent.click(linha("Compra A").getByRole("button", { name: /editar o valor/ }));
    expect(linha("Compra A").getByText("Muda só a parcela 2/4")).toBeDefined();
    await userEvent.keyboard("12,34{Enter}");

    expect(editarOk).toHaveBeenCalledExactlyOnceWith({ lancamentoId: "p-2", valorCentavos: 1234 });
  });

  it("o fixo não tem valor para corrigir nem para confirmar aqui: ele não tem linha, com ou sem previsto gravado (FTM-01, AC 1; FTM-04)", () => {
    montar();

    expect(screen.queryByText("Conta fixa")).toBeNull();
    expect(screen.queryByRole("button", { name: /o valor de Conta fixa/ })).toBeNull();
    cleanup();

    render(
      <Tabela
        lancamentos={[
          item({ id: "f-2", origem: "RECORRENCIA", recorrenciaId: "r2", descricao: "Conta fixa" }),
        ]}
      />,
    );

    expect(screen.queryByRole("button", { name: /o valor de Conta fixa/ })).toBeNull();
    expect(screen.queryByRole("textbox")).toBeNull();
  });
});

describe("em qual cartão está cada compra (ORD-02)", () => {
  function montar() {
    render(
      <TabelaLancamentos
        competenciaCorrente={MARCO}
        categorias={CATEGORIAS}
        cartoes={CARTOES}
        alternarPagamento={alternarOk}
        competencia={MARCO}
        editarValor={editarOk}
        excluir={excluirOk}
        excluirCompra={excluirCompraOk}
        opcoesDeCategoria={OPCOES}
        trocarCategoria={trocarOk}
        lancamentos={[
          item(
            {
              id: "p-1",
              origem: "PARCELA",
              descricao: "Compra A",
              compraId: "c1",
              numeroParcela: 2,
            },
            { numero: 2, total: 4, restantes: 2 },
          ),
          item({ id: "a-1", descricao: "Compra B", meioPagamentoId: "m2" }, null, "CARTAO"),
          item({ id: "a-2", descricao: "Gasto do mês" }),
          item({ id: "a-3", descricao: "Entrada avulsa", natureza: "RECEITA" }),
          item({ id: "f-1", origem: "RECORRENCIA", recorrenciaId: "r1", descricao: "Conta fixa" }),
        ]}
      />,
    );
  }

  const bloco = (nome: string) => within(screen.getByRole("region", { name: nome }));

  it("o bloco do cartão ganha a coluna Cartão, entre Categoria e Data (AC 1)", () => {
    montar();

    expect(
      bloco("Cartão de Crédito")
        .getAllByRole("columnheader")
        .map((coluna) => coluna.textContent),
    ).toEqual(["Descrição", "Categoria", "Cartão", "Data", "Situação", "Valor"]);
  });

  it.each([
    ["Compra A", "Cartão Roxo"],
    ["Compra B", "Cartão Preto"],
  ])("%s diz %s na célula do cartão e embaixo da categoria (ACs 1 e 3)", (compra, cartao) => {
    montar();
    const celulas = within(screen.getByText(compra).closest("tr") as HTMLElement).getAllByRole(
      "cell",
    );

    expect(celulas[2]?.textContent).toBe(cartao);
    /* O nome inteiro, para quando a coluna o corta (Edge Case). */
    expect(within(celulas[2] as HTMLElement).getByTitle(cartao)).toBeDefined();
    expect(within(celulas[1] as HTMLElement).getByText(cartao)).toBeDefined();
  });

  it.each(["Entradas avulsas", "Gastos do Mês"])("%s não mostra cartão (AC 4)", (nome) => {
    montar();

    expect(bloco(nome).getAllByRole("columnheader")).toHaveLength(5);
    expect(bloco(nome).queryByText(/^Cartão (Roxo|Preto)$/)).toBeNull();
  });

  it("o resumo de Fixos não diz cartão nenhum, mesmo com o fixo pago no cartão (AC 4)", () => {
    montar();

    expect(resumoDe("Fixos").textContent).not.toMatch(/Cartão (Roxo|Preto)/);
  });
});

/**
 * CCG-02: no bloco do Cartão, parcela e compra avulsa em dois grupos, cada um
 * com o subtotal dele. Cada valor é uma potência de dez diferente (AD-009):
 * uma linha no grupo errado muda um dígito do subtotal.
 */
describe("o Cartão em dois grupos (CCG-02)", () => {
  const parcela = (id: string, descricao: string, valor: number) =>
    item(
      {
        id,
        origem: "PARCELA",
        descricao,
        valor: valor as Cents,
        compraId: `c-${id}`,
        numeroParcela: 1,
      },
      { numero: 1, total: 3, restantes: 2 },
      "CARTAO",
    );
  const avulsa = (id: string, descricao: string, valor: number, pagoEm: string | null = null) =>
    item({ id, origem: "AVULSO", descricao, valor: valor as Cents, pagoEm }, null, "CARTAO");

  /* A compra avulsa vem primeiro de propósito: quem põe "Parcelados" antes é a tela. */
  const FATURA = [
    avulsa("a1", "Compra avulsa A", 1),
    parcela("p1", "Compra parcelada A", 10),
    avulsa("a2", "Compra avulsa B", 100, "2026-03-09"),
    parcela("p2", "Compra parcelada B", 1000),
  ];

  const cartao = () => screen.getByRole("region", { name: "Cartão de Crédito" });

  /** O grupo é o `tbody` do título: as linhas dele e mais nenhuma. */
  function grupo(titulo: "Parcelados" | "Avulsos"): HTMLElement {
    const cabecalho = within(cartao()).getByRole("rowheader", { name: new RegExp(`^${titulo} `) });
    const corpo = cabecalho.closest("tbody");
    if (corpo === null) {
      throw new Error(`o título ${titulo} não está num grupo de linhas`);
    }
    return corpo;
  }

  const descricoes = (corpo: HTMLElement) =>
    [...corpo.querySelectorAll("tr > td:first-child")].map((td) => td.firstChild?.textContent);

  it('"Parcelados" vem antes de "Avulsos" (AC 1)', () => {
    render(<Tabela lancamentos={FATURA} />);

    expect(
      within(cartao())
        .getAllByRole("rowheader")
        .map((th) => th.firstChild?.textContent),
    ).toEqual(["Parcelados", "Avulsos"]);
  });

  it("a parcela fica em Parcelados e a compra avulsa em Avulsos, na ordem recebida (ACs 2 e 5)", () => {
    render(<Tabela lancamentos={FATURA} />);

    expect(descricoes(grupo("Parcelados"))).toEqual(["Compra parcelada A", "Compra parcelada B"]);
    expect(descricoes(grupo("Avulsos"))).toEqual(["Compra avulsa A", "Compra avulsa B"]);
  });

  it("cada título traz a quantidade e a soma das linhas do grupo (AC 3)", () => {
    render(<Tabela lancamentos={FATURA} />);

    expect(
      within(cartao()).getByRole("rowheader", { name: "Parcelados 2 · R$ 10,10" }),
    ).toBeDefined();
    expect(within(cartao()).getByRole("rowheader", { name: "Avulsos 2 · R$ 1,01" })).toBeDefined();
  });

  it("o título do bloco continua com o resumo do bloco inteiro (AC 4)", () => {
    render(<Tabela lancamentos={FATURA} />);

    expect(within(cartao()).getByText("4 · R$ 11,11 · 3 a pagar")).toBeDefined();
  });

  it("com um tipo só, o bloco lista numa sequência, sem título de grupo (AC 6)", () => {
    render(
      <Tabela
        lancamentos={[avulsa("a1", "Compra avulsa A", 1), avulsa("a2", "Compra avulsa B", 100)]}
      />,
    );
    expect(within(cartao()).queryByRole("rowheader")).toBeNull();
    expect(cartao().querySelectorAll("tbody")).toHaveLength(1);
    expect(within(cartao()).getByText("Compra avulsa A")).toBeDefined();
    expect(within(cartao()).getByText("2 · R$ 1,01 · 2 a pagar")).toBeDefined();
    cleanup();

    render(
      <Tabela
        lancamentos={[
          parcela("p1", "Compra parcelada A", 10),
          parcela("p2", "Compra parcelada B", 1000),
        ]}
      />,
    );
    expect(within(cartao()).queryByRole("rowheader")).toBeNull();
    expect(cartao().querySelectorAll("tbody")).toHaveLength(1);
    expect(within(cartao()).getByText("Compra parcelada B")).toBeDefined();
  });

  it('"Gastos do Mês" e "Entradas avulsas" continuam numa lista só, mesmo com parcela (AC 7)', () => {
    render(
      <Tabela
        lancamentos={[
          item(
            {
              id: "c",
              origem: "PARCELA",
              descricao: "Parcela no carnê",
              compraId: "c9",
              numeroParcela: 1,
            },
            { numero: 1, total: 3, restantes: 2 },
            "AVULSOS",
          ),
          item({ id: "g", origem: "AVULSO", descricao: "Lançamento avulso A" }),
          item({ id: "x", natureza: "RECEITA", descricao: "Entrada avulsa A" }),
        ]}
      />,
    );

    for (const nome of ["Gastos do Mês", "Entradas avulsas"]) {
      const bloco = screen.getByRole("region", { name: nome });
      expect(within(bloco).queryByRole("rowheader")).toBeNull();
      expect(bloco.querySelectorAll("tbody")).toHaveLength(1);
    }
  });

  it("o título é o cabeçalho do grupo de linhas dele, e as colunas têm um cabeçalho só (AC 8)", () => {
    render(<Tabela lancamentos={FATURA} />);

    const tabela = within(cartao()).getByRole("table");
    expect(tabela.querySelectorAll("thead")).toHaveLength(1);
    expect(tabela.querySelectorAll("tbody")).toHaveLength(2);
    for (const th of within(cartao()).getAllByRole("rowheader")) {
      expect(th.getAttribute("scope")).toBe("rowgroup");
      /* O título atravessa a tabela: as seis colunas do bloco do Cartão. */
      expect(th.getAttribute("colspan")).toBe(
        String(within(cartao()).getAllByRole("columnheader").length),
      );
    }
    expect(within(cartao()).getAllByRole("columnheader", { name: "Descrição" })).toHaveLength(1);
  });

  it("o bloco do Cartão sem linha não tem grupo (Edge Case)", () => {
    render(
      <Tabela
        lancamentos={[item({ id: "g", origem: "AVULSO", descricao: "Lançamento avulso A" })]}
      />,
    );

    expect(within(cartao()).queryByRole("rowheader")).toBeNull();
    expect(within(cartao()).getByText("Nenhum lançamento neste bloco.")).toBeDefined();
  });

  describe("cada grupo recolhe pelo título (RGC-01)", () => {
    const botaoDo = (nome: string) => within(cartao()).getByRole("button", { name: nome });
    const cookie = () =>
      document.cookie
        .split("; ")
        .find((par) => par.startsWith("blocos-recolhidos="))
        ?.slice("blocos-recolhidos=".length);

    beforeEach(() => {
      // biome-ignore lint/suspicious/noDocumentCookie: o jsdom guarda o cookie entre os testes do arquivo; apagá-lo é o que isola cada caso.
      document.cookie = "blocos-recolhidos=; path=/; max-age=0";
    });

    it("sem cookie os dois abrem, e o botão aponta para as linhas dele (ACs 1 e 5)", () => {
      render(<Tabela lancamentos={FATURA} />);

      for (const titulo of ["Parcelados", "Avulsos"] as const) {
        expect(botaoDo(titulo).getAttribute("aria-expanded")).toBe("true");
        expect(document.getElementById(botaoDo(titulo).getAttribute("aria-controls") ?? "")).toBe(
          grupo(titulo),
        );
      }
    });

    it("fechado, somem só as linhas dele; o subtotal e o total do bloco ficam (ACs 2 e 3)", async () => {
      render(<Tabela lancamentos={FATURA} />);

      await userEvent.click(botaoDo("Parcelados"));

      expect(botaoDo("Parcelados").getAttribute("aria-expanded")).toBe("false");
      expect(descricoes(grupo("Parcelados"))).toEqual([]);
      expect(descricoes(grupo("Avulsos"))).toEqual(["Compra avulsa A", "Compra avulsa B"]);
      expect(
        within(cartao()).getByRole("rowheader", { name: "Parcelados 2 · R$ 10,10" }),
      ).toBeDefined();
      expect(within(cartao()).getByText("4 · R$ 11,11 · 3 a pagar")).toBeDefined();

      await userEvent.click(botaoDo("Parcelados"));

      expect(botaoDo("Parcelados").getAttribute("aria-expanded")).toBe("true");
      expect(descricoes(grupo("Parcelados"))).toEqual(["Compra parcelada A", "Compra parcelada B"]);
    });

    it("a escolha vai para o cookie dos blocos, sem apagar a dos outros (AC 4)", async () => {
      render(<Tabela lancamentos={FATURA} />);

      await userEvent.click(botaoDo("Parcelados"));
      expect(cookie()).toBe("CARTAO_PARCELADOS");

      await userEvent.click(screen.getByRole("button", { name: "Gastos do Mês" }));
      await userEvent.click(botaoDo("Avulsos"));
      expect(cookie()).toBe("CARTAO_PARCELADOS,AVULSOS,CARTAO_AVULSOS");

      await userEvent.click(botaoDo("Parcelados"));
      expect(cookie()).toBe("AVULSOS,CARTAO_AVULSOS");
    });

    it("com o cookie, o grupo já sai fechado do servidor, e só ele (AC 4)", () => {
      const html = renderToStaticMarkup(
        <ProvedorDeAvisos>
          <Tabela lancamentos={FATURA} recolhidos={["CARTAO_AVULSOS"]} />
        </ProvedorDeAvisos>,
      );

      expect(html).toContain("Compra parcelada A");
      expect(html).not.toContain("Compra avulsa A");
      expect(html).toContain("Avulsos");
    });

    it("fechar e reabrir o bloco mantém cada grupo como estava (Edge Case)", async () => {
      render(<Tabela lancamentos={FATURA} />);
      await userEvent.click(botaoDo("Parcelados"));

      await userEvent.click(botaoDo("Cartão de Crédito"));
      await userEvent.click(botaoDo("Cartão de Crédito"));

      expect(botaoDo("Parcelados").getAttribute("aria-expanded")).toBe("false");
      expect(botaoDo("Avulsos").getAttribute("aria-expanded")).toBe("true");
    });

    it("com um tipo só no bloco, o grupo fechado não esconde nada (AC 6)", () => {
      render(
        <Tabela
          recolhidos={["CARTAO_AVULSOS"]}
          lancamentos={[avulsa("a1", "Compra avulsa A", 1), avulsa("a2", "Compra avulsa B", 100)]}
        />,
      );

      expect(within(cartao()).getByText("Compra avulsa A")).toBeDefined();
      expect(within(cartao()).getByText("Compra avulsa B")).toBeDefined();
    });
  });
});
