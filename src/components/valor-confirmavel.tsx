"use client";

import { useState } from "react";
import type { confirmarValorDaOcorrencia } from "@/app/actions/pagamentos";
import { CampoDeValor } from "./campo-de-valor";

/* No celular a nota fica à direita da data, e não embaixo do valor: ali ela
   abriria uma linha a mais, ou espremeria o nome comprido (CEL-03, AC 6). Presa
   à linha da tabela, logo acima da linha da categoria, que mede 48 px. Com um
   erro escrito embaixo da categoria essa medida não vale, e a nota volta para
   baixo do valor. Não recebe o toque: ele é do valor, cuja área passa por trás
   dela (CEL-03, AC 5). */
const NOTA =
  "text-[12px] max-md:pointer-events-none max-md:absolute max-md:right-0 max-md:bottom-12 " +
  "max-md:[tr:has([role=alert])_&]:static";

/**
 * O valor de uma ocorrência de gasto fixo, que pode ser confirmado.
 *
 * A previsão fica visível ao lado do valor confirmado — **os dois convivem**, e
 * é a diferença entre eles que dá sentido ao mês: "previa 180, veio 192,40".
 * Esconder a previsão depois de confirmar transformaria a comparação numa
 * lembrança.
 *
 * A confirmação é anunciada por **texto**, não por cor (FIXO-04, AC 3). A cor
 * do valor já significa outra coisa nesta tabela — despesa e receita — e
 * empilhar dois significados no mesmo canal deixaria os dois ilegíveis.
 */

export function ValorConfirmavel({
  lancamentoId,
  descricao,
  sinal,
  valorFormatado,
  previstoFormatado,
  confirmado,
  confirmar,
}: {
  readonly lancamentoId: string;
  /** Só para o nome acessível: distingue esta linha das outras da tabela. */
  readonly descricao: string;
  /** `+` ou `−`, o mesmo das demais linhas da tabela. */
  readonly sinal: string;
  readonly valorFormatado: string;
  readonly previstoFormatado: string;
  readonly confirmado: boolean;
  readonly confirmar: typeof confirmarValorDaOcorrencia;
}) {
  const [aberto, setAberto] = useState(false);

  if (!aberto) {
    return (
      /* Na mesma linha do valor, à esquerda dele, a partir de 1.280 px, o
         limiar da linha baixa: a previsão continua à vista sem dobrar a altura
         da linha (DENS-01, AC 5). O DOM segue valor e depois texto; a ordem na
         tela é invertida. De 768 a 1.279 px, fica embaixo do valor, alinhada à
         direita, como antes: na mesma linha, ela alargava a tabela para fora
         da coluna em 1.024 px (LST-05, AC 3). */
      <span className="flex flex-col items-end gap-0.5 xl:flex-row-reverse xl:items-baseline xl:justify-start xl:gap-2">
        <button
          type="button"
          onClick={() => setAberto(true)}
          className="rounded-xs underline decoration-line underline-offset-4 transition-colors duration-200 hover:decoration-ink max-md:relative max-md:after:absolute max-md:after:-inset-3 max-md:after:content-['']"
        >
          <span aria-hidden="true">{sinal}</span>
          {valorFormatado}
          <span className="sr-only">, confirmar o valor de {descricao}</span>
        </button>
        {confirmado ? (
          <span className={`${NOTA} text-ink-muted`}>confirmado · previa {previstoFormatado}</span>
        ) : (
          <span className={`${NOTA} text-ink-soft`}>previsto</span>
        )}
      </span>
    );
  }

  return (
    <CampoDeValor
      id={`confirmar-${lancamentoId}`}
      rotulo={`Valor real de ${descricao}`}
      marcador={previstoFormatado}
      acao="Confirmar"
      gravar={(centavos) => confirmar(lancamentoId, centavos)}
      fechar={() => setAberto(false)}
    />
  );
}
