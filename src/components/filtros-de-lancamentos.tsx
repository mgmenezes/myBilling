"use client";

import { FunnelSimpleIcon, MagnifyingGlassIcon, XIcon } from "@phosphor-icons/react";
import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import type { OrdemDosLancamentos } from "@/application/mes/ordenar-lancamentos";
import { ChipsDeCategoria, type TotalDeCategoria } from "./chips-de-categoria";
import { Dialogo } from "./dialogo-de-cadastro";
import { useFiltrosNaUrl } from "./filtros-na-url";
import type { OpcaoDeCadastro } from "./form-compra";
import { SeletorDeOrdem } from "./seletor-de-ordem";

/**
 * Busca e filtros da lista de lançamentos.
 *
 * **O estado vive na URL, não em `useState`.** É isso que torna o filtro
 * compartilhável por link, faz ele sobreviver ao recarregar, e permite que um
 * indicador do painel abra a lista já filtrada. O `useState` aqui existe só
 * para o campo de busca não perder caractere enquanto o debounce roda.
 *
 * A busca espera 250ms antes de navegar: sem isso, cada tecla vira uma
 * navegação e o campo perde o foco no meio da digitação. A espera e a gravação
 * moram em `useFiltrosNaUrl`, que a barra compacta usa também.
 *
 * **A categoria é escolhida por chip, e não por select** (LST-01). O chip diz
 * quanto foi para cada categoria no mês, e o total vem pronto da página, o
 * mesmo de "Gastos por categoria" na Visão geral. Ele grava o mesmo
 * `categoriaId` que o select gravava, então os links que já levam à lista
 * filtrada continuam valendo. A cor de cada chip também vem pronta no total
 * (COR-03, AC 4).
 *
 * **A contagem fica numa região `role="status"`**, e só nela: é ela que diz a
 * quem não vê a lista que o filtro mudou o que está na tela (LST-01, AC 8).
 *
 * **Abaixo de 768 px os seletores moram num painel** (CEL-02). Ali eles
 * empurravam a lista para fora da primeira tela. "Filtros" os abre embaixo da
 * tela, e o número no botão diz quantos dos escondidos estão ligados. Existe
 * uma cópia só deles na página: abertos no painel, saem do cartão.
 */

/** Os filtros que, no celular, só se veem abrindo o painel. */
const DO_PAINEL = ["meioPagamentoId", "usuarioId", "situacao"] as const;

const CAMPO =
  "min-h-11 rounded-md border border-line bg-surface px-3.5 py-2 text-[15px] text-ink " +
  "transition-colors duration-200 hover:border-line-strong";

const SITUACOES = [
  { id: "PENDENTE", nome: "Pendente" },
  { id: "PAGO", nome: "Pago" },
  { id: "VENCIDO", nome: "Vencido" },
];

export function FiltrosDeLancamentos({
  categorias,
  meios,
  usuarios,
  ordem,
  totais,
  quantidadeVisivel,
}: {
  /** O gasto do mês por categoria, em ordem decrescente: os chips. */
  readonly categorias: ReadonlyArray<TotalDeCategoria>;
  readonly meios: ReadonlyArray<OpcaoDeCadastro>;
  readonly usuarios: ReadonlyArray<OpcaoDeCadastro>;
  /** A ordem em uso. Não é filtro: não conta em "com N filtros" (ORD-01). */
  readonly ordem: OrdemDosLancamentos;
  /**
   * Um total, chamado "Total", ou um por natureza quando a lista mistura
   * entradas, gastos e investimentos: eles não se somam (FTM-02, ACs 7 e 8).
   * Os valores já vêm formatados.
   */
  readonly totais: ReadonlyArray<{ readonly rotulo: string; readonly valor: string }>;
  readonly quantidadeVisivel: number;
}) {
  const { parametros, naUrl, busca, setBusca, navegarCom, limparTudo, navegando } =
    useFiltrosNaUrl();
  const id = useId();
  const [painelAberto, setPainelAberto] = useState(false);
  const botaoDoPainel = useRef<HTMLButtonElement>(null);
  const campoDaBusca = useRef<HTMLInputElement>(null);

  /**
   * O `<dialog>` devolve o foco a quem o abriu. Se esse botão saiu da tela
   * enquanto o painel estava aberto, o foco se perderia: a barra compacta some
   * quando o filtro encurta a lista, e "Filtros" some quando o celular deita
   * (CEL-02, AC 7). Vai para "Filtros" ou, sem ele, para a busca.
   */
  function aoFecharPainel() {
    setPainelAberto(false);
    const comFoco = document.activeElement;
    if (comFoco !== null && comFoco !== document.body && comFoco.closest("dialog") === null) {
      return;
    }
    botaoDoPainel.current?.focus({ preventScroll: true });
    if (document.activeElement !== botaoDoPainel.current) {
      campoDaBusca.current?.focus({ preventScroll: true });
    }
  }

  /* Os da URL, e não os recém-escolhidos: a frase da contagem fala da lista que
     está na tela, e é lida em voz alta quando muda. */
  const ativos = ["busca", "categoriaId", "meioPagamentoId", "usuarioId", "situacao", "natureza"]
    .map((chave) => naUrl.get(chave))
    .filter((valor) => valor !== null && valor !== "").length;

  const noPainel = DO_PAINEL.filter((chave) => (parametros.get(chave) ?? "") !== "").length;

  function seletor(
    chave: string,
    rotulo: string,
    todos: string,
    opcoes: ReadonlyArray<{ readonly id: string; readonly nome: string }>,
  ) {
    return (
      <div className="flex flex-col gap-1">
        <label className="text-[13px] text-ink-muted" htmlFor={`${id}-${chave}`}>
          {rotulo}
        </label>
        <select
          id={`${id}-${chave}`}
          className={CAMPO}
          value={parametros.get(chave) ?? ""}
          onChange={(evento) => navegarCom({ [chave]: evento.target.value })}
        >
          <option value="">{todos}</option>
          {opcoes.map((opcao) => (
            <option key={opcao.id} value={opcao.id}>
              {opcao.nome}
            </option>
          ))}
        </select>
      </div>
    );
  }

  const seletores = (
    <>
      {seletor("meioPagamentoId", "Meio de pagamento", "Todos", meios)}
      {seletor("usuarioId", "Pessoa", "Todas", usuarios)}
      {seletor("situacao", "Situação", "Todas", SITUACOES)}
      <SeletorDeOrdem ordem={ordem} className={CAMPO} />
    </>
  );

  return (
    /* A partir de 1.536 px o cartão é a coluna da direita da lista
       (DENS-03): sem moldura, os seletores empilhados e a contagem no alto. */
    <search className="flex flex-col gap-3 md:gap-4 md:rounded-xl md:border md:border-line md:bg-surface md:p-5 2xl:rounded-none 2xl:border-0 2xl:bg-transparent 2xl:p-6">
      <div className="flex flex-col gap-1">
        <label className="text-[13px] text-ink-muted max-md:sr-only" htmlFor={`${id}-busca`}>
          Buscar por descrição
        </label>
        <div className="flex gap-2">
          <div className="relative min-w-0 flex-1">
            <MagnifyingGlassIcon
              size={17}
              weight="bold"
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-ink-muted"
            />
            <input
              ref={campoDaBusca}
              id={`${id}-busca`}
              type="search"
              value={busca}
              onChange={(evento) => setBusca(evento.target.value)}
              placeholder="Ex.: mercado"
              className={`${CAMPO} w-full pl-10`}
            />
          </div>
          <button
            ref={botaoDoPainel}
            type="button"
            data-abre-filtros=""
            aria-haspopup="dialog"
            aria-expanded={painelAberto}
            onClick={() => setPainelAberto(true)}
            className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-md border border-line bg-surface px-3.5 text-[15px] text-ink transition-colors duration-200 hover:border-line-strong md:hidden"
          >
            <FunnelSimpleIcon size={17} weight="bold" aria-hidden="true" />
            Filtros
            {noPainel === 0 ? null : (
              <span className="tabular inline-flex size-6 items-center justify-center rounded-pill bg-inverso text-[13px] text-on-inverso">
                {noPainel}
                <span className="sr-only">{noPainel === 1 ? " ativo" : " ativos"}</span>
              </span>
            )}
          </button>
        </div>
      </div>

      <ChipsDeCategoria
        categorias={categorias}
        ativa={parametros.get("categoriaId")}
        aoEscolher={(categoriaId) => navegarCom({ categoriaId: categoriaId ?? "" })}
      />

      {painelAberto ? null : (
        <div className="hidden gap-3 md:grid md:grid-cols-2 lg:grid-cols-4 2xl:grid-cols-1">
          {seletores}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 md:border-t md:border-line md:pt-3 2xl:order-first 2xl:border-t-0 2xl:border-b 2xl:pt-0 2xl:pb-3">
        <p
          role="status"
          className="text-[14px] text-ink-muted max-md:flex max-md:flex-1 max-md:items-baseline max-md:justify-between max-md:gap-3"
        >
          <span>
            {quantidadeVisivel === 1 ? "1 lançamento" : `${quantidadeVisivel} lançamentos`}
            <span className="max-md:sr-only">
              {ativos === 0 ? "" : ` com ${ativos === 1 ? "1 filtro" : `${ativos} filtros`}`}
              {". "}
            </span>
          </span>
          {/* Com um total só, o celular mostra o número sem a palavra "Total",
              como antes. Com mais de um, cada um leva o nome, e no celular
              eles ficam um embaixo do outro, à direita. */}
          <span className="max-md:flex max-md:flex-col max-md:items-end">
            {totais.map((total, indice) => (
              <span key={total.rotulo}>
                {indice === 0 ? null : <span className="max-md:hidden"> · </span>}
                <span className={totais.length === 1 ? "max-md:sr-only" : undefined}>
                  {total.rotulo}{" "}
                </span>
                <span className="tabular text-ink">{total.valor}</span>
              </span>
            ))}
          </span>
        </p>

        {ativos === 0 ? null : (
          <button
            type="button"
            onClick={limparTudo}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-pill border border-line px-4 text-[14px] text-ink transition-colors duration-200 hover:border-line-strong hover:bg-canvas max-md:-my-3 max-md:border-0 max-md:px-0 max-md:text-primary-texto"
          >
            <XIcon size={15} weight="bold" aria-hidden="true" className="max-md:hidden" />
            Limpar filtros
          </button>
        )}
      </div>

      {painelAberto ? (
        <PainelDeFiltros
          aoFechar={aoFecharPainel}
          limpar={() => navegarCom({ meioPagamentoId: "", usuarioId: "", situacao: "" })}
          resultado={
            navegando
              ? "Ver lançamentos"
              : `Ver ${quantidadeVisivel === 1 ? "1 lançamento" : `${quantidadeVisivel} lançamentos`}`
          }
        >
          {seletores}
        </PainelDeFiltros>
      ) : null}
    </search>
  );
}

/**
 * Os seletores embaixo da tela (CEL-02, ACs 4 a 9). Cada escolha já filtra a
 * lista: "Ver N lançamentos" só fecha, e o número é o do que está filtrado.
 *
 * Montado só enquanto aberto: fechado, os seletores voltam ao cartão.
 */
function PainelDeFiltros({
  aoFechar,
  limpar,
  resultado,
  children,
}: {
  readonly aoFechar: () => void;
  readonly limpar: () => void;
  readonly resultado: string;
  readonly children: ReactNode;
}) {
  const dialogo = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (dialogo.current?.open === false) {
      dialogo.current.showModal();
    }
  }, []);

  return (
    <Dialogo ref={dialogo} titulo="Filtros" formato="folha" aoFechar={aoFechar}>
      <div className="flex flex-col gap-4">{children}</div>
      <div className="flex gap-3 pt-2">
        <button
          type="button"
          onClick={limpar}
          className="inline-flex min-h-11 items-center justify-center rounded-pill border border-line px-6 text-[15px] text-ink transition-colors duration-200 hover:border-line-strong"
        >
          Limpar
        </button>
        <button
          type="button"
          onClick={() => dialogo.current?.close()}
          className="inline-flex min-h-11 flex-1 items-center justify-center rounded-pill bg-primary px-6 text-[15px] font-semibold text-on-primary transition-colors duration-200 hover:bg-primary-ativo"
        >
          {resultado}
        </button>
      </div>
    </Dialogo>
  );
}
