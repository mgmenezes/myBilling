"use client";

import { CaretDownIcon } from "@phosphor-icons/react";
import { type ReactNode, useRef } from "react";
import type { ChaveDeBloco } from "@/lib/blocos-recolhidos";
import { useAbertura } from "./use-abertura";
import { useRecolhido } from "./use-recolhido";

/**
 * Um bloco da lista de Lançamentos que recolhe pelo cabeçalho (LST-02).
 *
 * **Só o disclosure é cliente.** As linhas chegam prontas do servidor como
 * `children`, e este componente decide apenas se elas aparecem. A tabela
 * continua sendo de servidor, pelo mesmo motivo do `BotaoPago`.
 *
 * **O título é o botão**, dentro do `h3`, como no padrão de acordeão: o nome
 * do cabeçalho e o da região continuam sendo só o do bloco, e o resumo fica
 * ao lado, fora do botão, sempre visível, inclusive com o bloco fechado.
 *
 * As linhas recolhidas ficam no DOM com `hidden`, e não saem dele: é o que
 * mantém o alvo de `aria-controls` existindo. O `hidden` entra quando a
 * animação de fechar termina (ANI-01).
 */

export function BlocoRecolhivel({
  id,
  chave,
  titulo,
  resumo,
  recolhidoNoInicio,
  children,
}: {
  /** Identificador sem espaço: `aria-labelledby` é uma lista de ids. */
  readonly id: string;
  readonly chave: ChaveDeBloco;
  readonly titulo: string;
  /** "12 · R$ 1.200,00 · 8 a pagar", já formatado no servidor. */
  readonly resumo: string;
  /** Do cookie, lido pela página: o bloco fechado já sai fechado no HTML. */
  readonly recolhidoNoInicio: boolean;
  readonly children: ReactNode;
}) {
  const [recolhido, alternar] = useRecolhido(chave, recolhidoNoInicio);
  const conteudo = useRef<HTMLDivElement>(null);
  const desenhado = useAbertura(!recolhido, () => {
    const elemento = conteudo.current;
    const secao = elemento?.parentElement;
    if (!elemento || !secao) {
      return null;
    }
    const altura = elemento.getBoundingClientRect().height;
    /* Fechado, o vão entre o título e as linhas também some. */
    const vao = Number.parseFloat(getComputedStyle(secao).rowGap) || 0;
    return (fracao) => [
      [
        elemento,
        {
          height: `${altura * fracao}px`,
          marginTop: `${vao * (fracao - 1)}px`,
          opacity: fracao,
          overflowY: "clip",
        },
      ],
    ];
  });

  return (
    <section aria-labelledby={`bloco-${id}`} className="flex flex-col gap-3 max-md:gap-1.5">
      {/* A partir de 1.536 px o título fica preso no alto enquanto as linhas do
          bloco passam (DENS-04). Abaixo disso a barra compacta ocupa o alto da
          tela. A `section` limita o quanto ele acompanha; a `div` das linhas
          não ganha nada, porque o HTML dela é lido como está (LST-02). */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 max-md:flex-col max-md:items-start max-md:gap-0 2xl:sticky 2xl:top-0 2xl:z-10 2xl:bg-canvas">
        <h3 id={`bloco-${id}`} className="text-[17px] font-medium tracking-[-0.01em]">
          <button
            type="button"
            aria-expanded={!recolhido}
            aria-controls={`linhas-${id}`}
            onClick={alternar}
            className="-ml-2 inline-flex min-h-11 items-center gap-1.5 rounded-pill px-2 transition-colors duration-200 hover:bg-surface-strong"
          >
            <CaretDownIcon
              size={16}
              weight="bold"
              aria-hidden="true"
              className={`text-ink-muted transition-transform duration-200 ${recolhido ? "-rotate-90" : ""}`}
            />
            {titulo}
          </button>
        </h3>
        {/* No celular, embaixo do título e alinhado com o texto dele: 22 px são
            a seta e o vão (CEL-03, AC 7). */}
        <span className="text-[14px] text-ink-muted max-md:-mt-2 max-md:pl-[22px]">{resumo}</span>
      </div>

      <div ref={conteudo} id={`linhas-${id}`} hidden={!desenhado}>
        {children}
      </div>
    </section>
  );
}
