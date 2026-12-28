"use client";

import { CaretDownIcon } from "@phosphor-icons/react";
import { type ReactNode, useRef } from "react";
import type { ChaveRecolhivel } from "@/lib/blocos-recolhidos";
import { type Quadro, useAbertura } from "./use-abertura";
import { useRecolhido } from "./use-recolhido";

/**
 * Um grupo do bloco do Cartão que recolhe pelo título (RGC-01).
 *
 * O título continua sendo o cabeçalho das linhas do grupo, no mesmo `tbody`
 * (CCG-02, AC 8). Por isso não há uma `div` para esconder, como no bloco: com
 * o grupo fechado, as linhas não são desenhadas, e o `tbody`, que é o alvo de
 * `aria-controls`, continua existindo com o título e o subtotal.
 *
 * **O alvo do toque é maior que o título.** O título mede até 32 px no
 * celular, para o primeiro lançamento caber na primeira tela (CCG-02, AC 10).
 * O `after` leva o toque aos 44 px sem empurrar as linhas, e o `z-1` o mantém
 * por cima da primeira linha. O do primeiro grupo cresce só para cima, onde
 * há texto e não controle: para baixo, com o grupo fechado, ele e o alvo do
 * grupo seguinte se cobririam.
 *
 * `items-baseline` alinha o título com o subtotal ao lado: sem ele, quem dá a
 * linha de base ao botão é a seta.
 */
export function GrupoRecolhivel({
  id,
  chave,
  titulo,
  resumo,
  recolhidoNoInicio,
  primeiro,
  children,
}: {
  readonly id: string;
  readonly chave: ChaveRecolhivel;
  readonly titulo: string;
  /** "52 · R$ 1.200,00", já formatado no servidor. */
  readonly resumo: string;
  readonly recolhidoNoInicio: boolean;
  /** O primeiro grupo fica rente ao que vem acima dele. */
  readonly primeiro: boolean;
  readonly children: ReactNode;
}) {
  const [recolhido, alternar] = useRecolhido(chave, recolhidoNoInicio);
  const corpo = useRef<HTMLTableSectionElement>(null);
  /* Linha de tabela não tem altura para animar. O corpo é recortado de baixo
     para cima, os grupos seguintes sobem pela mesma medida, e a caixa da
     tabela encolhe junto, para o bloco de baixo acompanhar. */
  const desenhado = useAbertura(!recolhido, () => {
    const elemento = corpo.current;
    const caixa = elemento?.closest("table")?.parentElement;
    const primeira = elemento?.rows[1];
    if (!elemento || !caixa || !primeira) {
      return null;
    }
    const altura = caixa.getBoundingClientRect().height;
    const linhas = elemento.getBoundingClientRect().bottom - primeira.getBoundingClientRect().top;
    const seguintes: Element[] = [];
    for (let irmao = elemento.nextElementSibling; irmao; irmao = irmao.nextElementSibling) {
      seguintes.push(irmao);
    }
    return (fracao) => {
      const escondido = linhas * (1 - fracao);
      return [
        [caixa, { height: `${altura - escondido}px`, overflowY: "clip" }],
        /* A folga dos lados é a do anel de foco e do realce do título; a de
           cima, a do alvo de toque, que passa do corpo. */
        [elemento, { clipPath: `inset(-24px -16px ${escondido}px -16px)` }],
        ...seguintes.map((irmao): Quadro => [irmao, { transform: `translateY(${-escondido}px)` }]),
      ];
    };
  });

  return (
    <tbody ref={corpo} id={`linhas-${id}`} className="block md:table-row-group">
      <tr className="block md:table-row">
        <th
          scope="rowgroup"
          colSpan={6}
          className={`block border-b border-line text-left text-[14px] font-medium max-md:pb-1 md:table-cell md:px-4 md:pb-2 ${primeiro ? "max-md:pt-0.5 md:pt-1" : "max-md:pt-3 md:pt-4"}`}
        >
          <button
            type="button"
            aria-expanded={!recolhido}
            aria-controls={`linhas-${id}`}
            onClick={alternar}
            className={`relative z-1 inline-flex items-baseline gap-1.5 rounded-pill leading-none transition-colors duration-200 after:absolute after:-inset-x-2 after:h-11 after:content-[''] hover:text-primary-texto ${primeiro ? "after:-bottom-1" : "after:top-1/2 after:-translate-y-1/2"}`}
          >
            <CaretDownIcon
              size={16}
              weight="bold"
              aria-hidden="true"
              className={`self-center text-ink-muted transition-transform duration-200 ${recolhido ? "-rotate-90" : ""}`}
            />
            {titulo}
          </button>{" "}
          <span className="ml-1.5 text-[13px] font-normal text-ink-muted">{resumo}</span>
        </th>
      </tr>
      {desenhado ? children : null}
    </tbody>
  );
}
