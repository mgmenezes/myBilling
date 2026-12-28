"use client";

import { CaretDownIcon } from "@phosphor-icons/react";
import { type ReactNode, useRef, useState } from "react";
import { useAbertura } from "./use-abertura";

/**
 * O "Ver as outras" de "Gastos por categoria", no celular (CCG-01).
 *
 * **Só o botão é cliente.** A faixa e a lista chegam prontas do servidor como
 * `children`, e este componente só diz se o resto da lista aparece. As linhas
 * além das maiores leem o estado pelo `data-aberta` do grupo e somem por
 * classe, abaixo de 768 px; a partir daí o botão não existe e todas aparecem.
 *
 * O botão é uma linha da lista: à esquerda o que ele faz, à direita quanto as
 * categorias de fora somam, no mesmo lugar do valor das linhas de cima. A
 * placa neutra é a do último segmento da faixa.
 *
 * O botão responde no toque; a lista e a faixa voltam a ficar curtas quando a
 * animação de fechar termina (ANI-01).
 *
 * Abre curto a cada mês: a Visão geral remonta a seção na troca de mês.
 */
export function CategoriasQueAbrem({
  idDaLista,
  quantasMaiores,
  outras,
  children,
}: {
  /** O `id` da lista que o botão abre, para o `aria-controls`. */
  readonly idDaLista: string;
  readonly quantasMaiores: number;
  /** Já formatado no servidor. `null` quando todas cabem entre as maiores. */
  readonly outras: {
    readonly quantidade: number;
    readonly valor: string;
    readonly percentual: string;
  } | null;
  readonly children: ReactNode;
}) {
  const [aberta, setAberta] = useState(false);
  const grupo = useRef<HTMLDivElement>(null);
  const desenhada = useAbertura(aberta, () => {
    const lista = grupo.current?.querySelector("ol");
    const primeiraDeFora = lista?.children[quantasMaiores];
    if (!lista || !primeiraDeFora) {
      return null;
    }
    const { height: altura, bottom } = lista.getBoundingClientRect();
    const deFora = bottom - primeiraDeFora.getBoundingClientRect().top;
    return (fracao) => [
      [lista, { height: `${altura - deFora * (1 - fracao)}px`, overflowY: "clip" }],
    ];
  });

  return (
    <div ref={grupo} data-aberta={desenhada} className="group/categorias">
      {children}
      {outras === null ? null : (
        <button
          type="button"
          aria-expanded={aberta}
          aria-controls={idDaLista}
          onClick={() => setAberta(!aberta)}
          className="-mx-2 flex min-h-11 w-[calc(100%+1rem)] flex-wrap items-center justify-between gap-x-3 rounded-lg px-2 text-left text-[15px] transition-colors duration-200 hover:bg-surface-soft md:hidden"
        >
          <span className="flex items-center gap-1.5 text-primary-texto">
            {aberta ? null : (
              <span
                aria-hidden="true"
                className="size-2.5 shrink-0 rounded-xs bg-grafico-passo-3"
              />
            )}
            {aberta ? `Ver só as ${quantasMaiores} maiores` : `Ver as outras ${outras.quantidade}`}
            <CaretDownIcon
              size={14}
              weight="bold"
              aria-hidden="true"
              className={`transition-transform duration-200 ${aberta ? "rotate-180" : ""}`}
            />
          </span>
          {aberta ? null : (
            <>
              {" "}
              <span className="flex items-baseline gap-2">
                <span className="tabular">{outras.valor}</span>{" "}
                <span className="tabular text-[13px] text-ink-muted">{outras.percentual}</span>
              </span>
            </>
          )}
        </button>
      )}
    </div>
  );
}
