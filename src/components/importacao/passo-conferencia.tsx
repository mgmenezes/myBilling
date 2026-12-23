"use client";

import { useId, useState } from "react";
import type { PreviaDeMesNovoParaATela } from "@/app/actions/importacao";
import { addMeses, type Competencia, type LinhaDaPrevia } from "@/domain";
import { formatarBRL, formatarCompetencia } from "@/lib/formatar";
import {
  BlocosDaConferencia,
  BOTAO_PRIMARIO,
  ConfirmacaoDeDivergencia,
  LinhasNaoLidas,
  quantas,
  RecusaDoServidor,
} from "./partes-da-conferencia";

/**
 * Passo 3 da importação: conferir antes de gravar (IMP-05).
 *
 * É a única defesa antes de uma gravação que só se desfaz recomeçando. Duas
 * perguntas são respondidas aqui, nesta ordem:
 *
 * 1. **O que o app leu bate com os totais da própria planilha?** Por bloco e,
 *    depois, a soma das despesas contra o `Total:` de Saídas. A segunda é o que
 *    distingue "a planilha somou errado" de "o importador leu errado": se só o
 *    bloco diverge e Saídas confere, quem errou foi o total do bloco.
 * 2. **O que vai acontecer com cada linha?** Cada bloco abre para mostrar o
 *    destino de cada uma, com os valores de antes e de depois.
 *
 * Os meses das frases não vêm nas linhas: "continua de" é o mês anterior à
 * competência, e "reajuste a partir de" e "deixa de valer a partir de" são a
 * própria competência.
 */

export interface PassoConferenciaProps {
  readonly previa: PreviaDeMesNovoParaATela;
  readonly gravando: boolean;
  /** A mensagem de uma recusa do servidor, exibida dentro do passo (IMP-08, AC 8). */
  readonly erro: string | null;
  readonly aoImportar: (confirmouDivergencia: boolean) => void;
}

function destinoDaLinha(linha: LinhaDaPrevia, competencia: Competencia): string {
  const anterior = formatarCompetencia(addMeses(competencia, -1));
  const deAte =
    linha.valorAnterior === null
      ? ""
      : `: ${formatarBRL(linha.valorAnterior)} → ${formatarBRL(linha.valor)}`;
  switch (linha.destino) {
    case "NOVO":
      return "novo";
    case "JA_EXISTE":
      return "já existe";
    case "REAJUSTE":
      return `reajuste a partir de ${formatarCompetencia(competencia)}${deAte}`;
    case "CONTINUA":
      return `continua de ${anterior}`;
    case "CONTINUA_COM_NOVO_VALOR":
      return `continua de ${anterior}, com valor novo${deAte}`;
    case "COMPRA_NOVA":
      return "compra nova";
  }
}

export function PassoConferencia({ previa, gravando, erro, aoImportar }: PassoConferenciaProps) {
  const id = useId();
  const [confirmou, setConfirmou] = useState(false);
  const { conferencia, competencia } = previa;
  const bloqueado = gravando || (conferencia.temDivergencia && !confirmou);

  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby={`${id}-conferencia`} className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <h3 id={`${id}-conferencia`} className="text-[17px] font-semibold">
            {`Conferência de ${formatarCompetencia(competencia)}`}
          </h3>
          <p className="text-[14px] text-ink-muted">
            O que foi lido, bloco a bloco, contra os totais da própria planilha. Abra um bloco para
            ver o que acontece com cada linha.
          </p>
        </div>

        <BlocosDaConferencia
          conferencia={conferencia}
          linhas={previa.linhas}
          destinoDaLinha={(linha) => destinoDaLinha(linha, competencia)}
        />
      </section>

      {previa.deixamDeValer.length === 0 ? null : (
        <section className="flex flex-col gap-2">
          <h3 id={`${id}-deixam`} className="text-[15px] font-semibold">
            {`Deixa de valer a partir de ${formatarCompetencia(competencia)}`}
          </h3>
          <ul aria-labelledby={`${id}-deixam`} className="flex flex-col gap-1 text-[14px]">
            {previa.deixamDeValer.map((item) => (
              <li key={item.recorrenciaId}>{item.descricao}</li>
            ))}
          </ul>
        </section>
      )}

      {previa.naoAparecem.length === 0 ? null : (
        <section className="flex flex-col gap-2">
          <h3 id={`${id}-nao-aparecem`} className="text-[15px] font-semibold">
            Não aparece nesta aba
          </h3>
          <p className="text-[14px] text-ink-muted">
            Compras de importações anteriores que continuam como estão.
          </p>
          <ul aria-labelledby={`${id}-nao-aparecem`} className="flex flex-col gap-1 text-[14px]">
            {previa.naoAparecem.map((item) => (
              <li key={item.compraId}>{item.descricao}</li>
            ))}
          </ul>
        </section>
      )}

      <LinhasNaoLidas naoLidas={previa.naoLidas} />

      {conferencia.temDivergencia ? (
        <ConfirmacaoDeDivergencia confirmou={confirmou} aoMudar={setConfirmou} />
      ) : null}

      <RecusaDoServidor erro={erro} />

      <button
        type="button"
        disabled={bloqueado}
        aria-busy={gravando}
        onClick={() => aoImportar(confirmou)}
        className={BOTAO_PRIMARIO}
      >
        {gravando
          ? "Importando…"
          : `Importar ${quantas(previa.quantidadeAImportar, "lançamento", "lançamentos")}`}
      </button>
    </div>
  );
}
