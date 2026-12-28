"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import type { CorDeCategoria } from "@/domain";
import { formatarBRL } from "@/lib/formatar";
import { CLASSES_DA_COR } from "./cor-de-categoria";
import { animarAlturaDesde } from "./use-abertura";

/**
 * O filtro de categoria da lista, em chips com o gasto do mês (LST-01).
 *
 * **Um toque filtra, e tocar de novo tira o filtro.** Cada chip é um toggle,
 * com `aria-pressed`, e só um fica pressionado por vez: a URL guarda uma
 * categoria só, e os links que já existem continuam valendo.
 *
 * **O total é o da Visão geral.** O componente não calcula nada: recebe o
 * gasto de cada categoria, já em ordem decrescente, da página que o tirou de
 * `resumoPorCategoria`. Ordenar aqui de novo criaria uma segunda opinião sobre
 * qual categoria pesa mais.
 *
 * **"+N categorias" revela, não corta.** Seis chips cabem em uma linha e meia
 * no computador. O resto entra na mesma coleção quando a pessoa pede, e a
 * coleção quebra linha: nenhum chip encolhe até perder o valor.
 *
 * **No celular a coleção é uma faixa que desliza** (CEL-02, ACs 2 e 3), em vez
 * de quatro linhas de chips na frente da lista. Ela vai de borda a borda da
 * tela, e o chip cortado na borda é o que diz que há mais. O chip ativo é
 * trazido à vista, senão o filtro estaria aplicado sem nada que o mostrasse.
 *
 * **O chip inativo tem a cor da categoria** (COR-03, AC 4), a mesma da pill e
 * da barra, com o nome sempre escrito nele. O ativo continua invertido: o
 * estado pressionado é a inversão, e tingi-lo faria "escolhido" e "da cor
 * verde" disputarem o mesmo sinal. "Sem categoria" chega com cor nula e fica
 * na neutra.
 */

export interface TotalDeCategoria {
  readonly id: string;
  readonly nome: string;
  /** Centavos (AD-001). */
  readonly gasto: number;
  /** A cor em uso; `null` em "Sem categoria", "Categoria removida" e na arquivada. */
  readonly cor: CorDeCategoria | null;
}

function pinturaDoChip(categoria: TotalDeCategoria, pressionado: boolean): string {
  if (pressionado) {
    return "border-inverso bg-inverso text-on-inverso";
  }
  if (categoria.cor === null) {
    return "border-line bg-surface text-ink hover:border-line-strong";
  }
  return `border-transparent ${CLASSES_DA_COR[categoria.cor].pill} hover:border-line-strong`;
}

/** O respiro entre o chip ativo e a borda da tela, o mesmo da página. */
const MARGEM_DA_FAIXA = 16;

/** Quantos chips aparecem antes do "+N". */
const VISIVEIS = 6;

const CHIP =
  "inline-flex min-h-11 items-center rounded-pill border px-3.5 py-1.5 text-left text-[14px] max-md:whitespace-nowrap " +
  "transition-colors duration-200";

export function ChipsDeCategoria({
  categorias,
  ativa,
  aoEscolher,
}: {
  /** Já em ordem decrescente de gasto. */
  readonly categorias: ReadonlyArray<TotalDeCategoria>;
  readonly ativa: string | null;
  readonly aoEscolher: (id: string | null) => void;
}) {
  const id = useId();
  /* A ativa escondida atrás do "+N" seria um filtro aplicado sem o chip que o
     mostra: quem chega pelo link da Visão geral com uma categoria pequena
     encontra a coleção já aberta. */
  const [abertas, setAbertas] = useState(
    () => categorias.findIndex((categoria) => categoria.id === ativa) >= VISIVEIS,
  );

  const faixa = useRef<HTMLUListElement>(null);
  /* A altura da coleção antes do toque no "+N"; `null` até o primeiro. É ela
     que separa a coleção aberta pela pessoa da que já chegou aberta. */
  const alturaAntes = useRef<number | null>(null);
  const [mexeu, setMexeu] = useState(false);
  function alternar(): void {
    alturaAntes.current = faixa.current?.getBoundingClientRect().height ?? null;
    setMexeu(true);
    setAbertas(!abertas);
  }
  // biome-ignore lint/correctness/useExhaustiveDependencies: `abertas` é o gatilho: a altura nova só existe depois de a coleção mudar.
  useLayoutEffect(() => {
    if (faixa.current !== null && alturaAntes.current !== null) {
      animarAlturaDesde(faixa.current, alturaAntes.current);
      alturaAntes.current = null;
    }
  }, [abertas]);

  useEffect(() => {
    const lista = faixa.current;
    const chip = lista?.querySelector<HTMLElement>("[aria-pressed='true']")?.parentElement;
    if (ativa === null || lista === null || !chip) {
      return;
    }
    const daLista = lista.getBoundingClientRect();
    const doChip = chip.getBoundingClientRect();
    if (doChip.left < daLista.left + MARGEM_DA_FAIXA) {
      lista.scrollLeft += doChip.left - daLista.left - MARGEM_DA_FAIXA;
    } else if (doChip.right > daLista.right - MARGEM_DA_FAIXA) {
      lista.scrollLeft += doChip.right - daLista.right + MARGEM_DA_FAIXA;
    }
  }, [ativa]);

  if (categorias.length === 0) {
    return null;
  }

  const escondidas = categorias.length - VISIVEIS;
  const mostradas = abertas || escondidas <= 0 ? categorias : categorias.slice(0, VISIVEIS);

  return (
    <div className="flex flex-col gap-1">
      <span id={`${id}-rotulo`} className="text-[13px] text-ink-muted max-md:sr-only">
        Categoria
      </span>
      {/* O `py-1.5` devolvido em margem dá lugar ao anel de foco, que a faixa
          deslizante cortaria. */}
      <ul
        ref={faixa}
        id={`${id}-lista`}
        aria-labelledby={`${id}-rotulo`}
        className="flex flex-wrap gap-2 max-md:-mx-4 max-md:-my-1.5 max-md:flex-nowrap max-md:overflow-x-auto max-md:overscroll-x-contain max-md:px-4 max-md:py-1.5 max-md:[scrollbar-width:none] max-md:sm:-mx-6 max-md:sm:px-6"
      >
        {mostradas.map((categoria, posicao) => {
          const pressionado = categoria.id === ativa;
          return (
            <li
              key={categoria.id}
              className={`max-md:shrink-0 ${mexeu && posicao >= VISIVEIS ? "animate-surgir" : ""}`}
            >
              <button
                type="button"
                aria-pressed={pressionado}
                onClick={() => aoEscolher(pressionado ? null : categoria.id)}
                className={`${CHIP} ${pinturaDoChip(categoria, pressionado)}`}
              >
                {/* Um item só no flex do chip: soltos, o nome e o " · " viram
                    um item anônimo, o espaço do fim dele é aparado e o total
                    cola no "·" (LST-01, AC 1). */}
                <span>
                  {categoria.nome}
                  {" · "}
                  <span className="tabular">{formatarBRL(categoria.gasto)}</span>
                </span>
              </button>
            </li>
          );
        })}
        {escondidas > 0 ? (
          <li className="max-md:shrink-0">
            <button
              type="button"
              aria-expanded={abertas}
              aria-controls={`${id}-lista`}
              onClick={alternar}
              className={`${CHIP} border-dashed border-line-strong text-ink-muted hover:text-ink`}
            >
              {abertas
                ? "Mostrar menos"
                : `+${escondidas} ${escondidas === 1 ? "categoria" : "categorias"}`}
            </button>
          </li>
        ) : null}
      </ul>
    </div>
  );
}
