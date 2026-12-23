"use client";

import { useId, useState } from "react";
import type { PreviaDeReenvioParaATela } from "@/app/actions/importacao";
import {
  addMeses,
  type Cents,
  type Competencia,
  type ItemQueFica,
  type ItemQueSai,
  type LinhaDoReenvio,
} from "@/domain";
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
 * Passo 3 de um reenvio: o que entra, muda, sai e fica no mês (REEN-07).
 *
 * O mês já tem dados, e aqui a planilha pode tirar coisas dele. Por isso o que
 * sai tem seção própria, com o alcance nos meses seguintes quando é compra, e o
 * que ficou de fora da planilha e mesmo assim permanece aparece com o motivo.
 */

export interface PassoConferenciaReenvioProps {
  readonly previa: PreviaDeReenvioParaATela;
  readonly gravando: boolean;
  /** A mensagem de uma recusa do servidor, exibida dentro do passo. */
  readonly erro: string | null;
  readonly aoAtualizar: (confirmouDivergencia: boolean) => void;
}

const MOTIVO_DE_FICAR: Readonly<Record<ItemQueFica["motivo"], string>> = {
  JA_PAGO: "já pago",
  FEITO_A_MAO: "feito à mão",
  LINHA_NAO_LIDA: "linha não lida na planilha",
};

function destinoDaLinha(linha: LinhaDoReenvio, competencia: Competencia): string {
  const mes = formatarCompetencia(competencia);
  const deAte =
    linha.valorAnterior === null
      ? ""
      : `: ${formatarBRL(linha.valorAnterior)} → ${formatarBRL(linha.valor)}`;
  switch (linha.destino) {
    case "NOVO":
      return "novo";
    case "NOVO_SO_NO_MES":
      return `novo, só em ${mes}`;
    case "SEM_MUDANCA":
      return "sem mudança";
    case "VALOR_NOVO":
      return `valor novo${deAte}`;
    case "VALOR_NOVO_EM_DIANTE":
      return `valor novo a partir de ${mes}${deAte}`;
    case "COMPRA_NOVA":
      return "compra nova";
    case "JUNTA_SE_A_COMPRA":
      return `junta-se à compra que já está em ${formatarCompetencia(addMeses(competencia, 1))}`;
    case "JA_LANCADO_A_MAO":
      return "já lançado à mão";
  }
}

function alcance(parcelas: ItemQueSai["parcelas"]): string | null {
  return parcelas === null
    ? null
    : `${quantas(parcelas.quantidade, "parcela", "parcelas")}, até ${formatarCompetencia(parcelas.ultima)}`;
}

/** Uma lista de itens fora da planilha: nome, valor e o que dizer de cada um. */
function ItensForaDaPlanilha({
  titulo,
  explicacao,
  itens,
}: {
  readonly titulo: string;
  readonly explicacao: string;
  readonly itens: ReadonlyArray<{
    readonly id: string;
    readonly descricao: string;
    readonly valor: Cents;
    readonly nota: string | null;
  }>;
}) {
  const id = useId();
  if (itens.length === 0) {
    return null;
  }
  return (
    <section className="flex flex-col gap-2">
      <h3 id={id} className="text-[15px] font-semibold">
        {titulo}
      </h3>
      <p className="text-[14px] text-ink-muted">{explicacao}</p>
      <ul
        aria-labelledby={id}
        className="flex flex-col rounded-xl border border-line bg-surface text-[14px]"
      >
        {itens.map((item) => (
          <li
            key={item.id}
            className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 px-4 py-2 [&+&]:border-t [&+&]:border-line"
          >
            <span className="font-medium text-ink">{item.descricao}</span>
            <span className="font-mono text-ink">{formatarBRL(item.valor)}</span>
            {item.nota === null ? null : <span className="text-ink-muted">{item.nota}</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function PassoConferenciaReenvio({
  previa,
  gravando,
  erro,
  aoAtualizar,
}: PassoConferenciaReenvioProps) {
  const id = useId();
  const [confirmou, setConfirmou] = useState(false);
  const { conferencia, competencia } = previa;
  const mes = formatarCompetencia(competencia);
  const nadaMudou = previa.mudancas === 0;
  const bloqueado = gravando || nadaMudou || (conferencia.temDivergencia && !confirmou);

  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby={`${id}-conferencia`} className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <h3 id={`${id}-conferencia`} className="text-[17px] font-semibold">
            {`Atualização de ${mes}`}
          </h3>
          <p className="text-[14px] text-ink-muted">
            A planilha nova contra os totais dela e contra o que o mês já tem. Abra um bloco para
            ver o que acontece com cada linha.
          </p>
        </div>

        <BlocosDaConferencia
          conferencia={conferencia}
          linhas={previa.linhas}
          destinoDaLinha={(linha) => destinoDaLinha(linha, competencia)}
        />
      </section>

      <ItensForaDaPlanilha
        titulo={`Sai de ${mes}`}
        explicacao="Veio da planilha anterior e não está na nova."
        itens={previa.saem.map((item) => ({ ...item, nota: alcance(item.parcelas) }))}
      />

      <ItensForaDaPlanilha
        titulo="Fica, mesmo fora da planilha"
        explicacao="O reenvio não tira o que já foi pago, o que você lançou no Jano nem a linha que não deu para ler."
        itens={previa.ficam.map((item) => ({ ...item, nota: MOTIVO_DE_FICAR[item.motivo] }))}
      />

      <LinhasNaoLidas naoLidas={previa.naoLidas} />

      {conferencia.temDivergencia && !nadaMudou ? (
        <ConfirmacaoDeDivergencia confirmou={confirmou} aoMudar={setConfirmou} />
      ) : null}

      <RecusaDoServidor erro={erro} />

      {nadaMudou ? (
        <p role="status" className="text-[15px] text-ink-muted">{`Nada mudou em ${mes}.`}</p>
      ) : null}

      <button
        type="button"
        disabled={bloqueado}
        aria-busy={gravando}
        onClick={() => aoAtualizar(confirmou)}
        className={BOTAO_PRIMARIO}
      >
        {gravando ? "Atualizando…" : `Atualizar ${mes}`}
      </button>
    </div>
  );
}
