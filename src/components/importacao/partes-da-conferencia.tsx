"use client";

import { CaretDownIcon, CheckIcon, WarningCircleIcon } from "@phosphor-icons/react";
import { useId } from "react";
import {
  type Bloco,
  type Cents,
  type Conferencia,
  type ConferenciaDeBloco,
  type LinhaNaoLida,
  type MotivoNaoLida,
  TITULOS,
} from "@/domain";
import { formatarBRL } from "@/lib/formatar";

/**
 * O que a conferência de um mês novo e a de um reenvio têm em comum: os blocos
 * contra os totais da planilha, as linhas não lidas, a confirmação de
 * divergência e a recusa do servidor (IMP-05; REEN-07 AC 1).
 */

const BLOCOS: ReadonlyArray<Bloco> = ["FIXOS", "CARTAO", "GASTOS", "ENTRADAS"];

const MOTIVO: Readonly<Record<MotivoNaoLida, string>> = {
  VALOR_VAZIO: "sem valor",
  VALOR_ZERO: "valor zero",
  VALOR_INVALIDO: "valor não é dinheiro",
  PARCELA_INVALIDA: "parcela fora do formato n/t",
  NOME_VAZIO: "sem nome",
};

export const BOTAO_PRIMARIO =
  "inline-flex min-h-11 w-fit items-center justify-center rounded-pill bg-primary px-6 text-[15px] font-semibold text-on-primary transition-[transform,background-color] duration-200 hover:bg-primary-ativo active:scale-[0.97] disabled:pointer-events-none disabled:bg-primary-inativo";

export function quantas(n: number, singular: string, plural: string): string {
  return `${n} ${n === 1 ? singular : plural}`;
}

/** Os números de um bloco na linha de resumo: linhas, lido, planilha e a marcação. */
function Numeros({ conferencia }: { readonly conferencia: ConferenciaDeBloco }) {
  return (
    <>
      <span className="text-[14px] text-ink-muted">
        {quantas(conferencia.linhas, "linha", "linhas")}
      </span>
      <span className="text-[14px]">
        <span className="text-ink-muted">Lido </span>
        <span className="font-mono">{formatarBRL(conferencia.somaLida)}</span>
      </span>
      <span className="text-[14px]">
        <span className="text-ink-muted">Planilha </span>
        <span className="font-mono">
          {conferencia.totalDaPlanilha === null ? "—" : formatarBRL(conferencia.totalDaPlanilha)}
        </span>
      </span>
      <Marcacao conferencia={conferencia} />
    </>
  );
}

/**
 * Conferido ou divergente, sempre com texto e ícone. O vermelho é só cor de
 * texto e nunca anda sozinho (docs/design.md, "Semântica de valor").
 */
function Marcacao({ conferencia }: { readonly conferencia: ConferenciaDeBloco }) {
  if (conferencia.confere) {
    return (
      <span className="flex items-center gap-1 text-[14px] font-semibold text-ink sm:ml-auto">
        <CheckIcon size={16} weight="bold" aria-hidden="true" />
        Confere
      </span>
    );
  }
  return (
    <span className="flex items-center gap-1 text-[14px] font-semibold text-negativo sm:ml-auto">
      <WarningCircleIcon size={16} weight="fill" aria-hidden="true" />
      {conferencia.diferenca === null
        ? "Sem total na planilha"
        : `Diverge em ${formatarBRL(Math.abs(conferencia.diferenca))}`}
    </span>
  );
}

interface LinhaConferida {
  readonly bloco: Bloco;
  readonly posicao: number;
  readonly nome: string;
  readonly valor: Cents;
}

export function BlocosDaConferencia<L extends LinhaConferida>({
  conferencia,
  linhas: linhasDaPrevia,
  destinoDaLinha,
}: {
  readonly conferencia: Conferencia;
  readonly linhas: ReadonlyArray<L>;
  readonly destinoDaLinha: (linha: L) => string;
}) {
  return (
    <ul className="flex flex-col gap-2">
      {BLOCOS.map((bloco) => {
        const linhas = linhasDaPrevia.filter((linha) => linha.bloco === bloco);
        return (
          <li key={bloco} className="rounded-xl border border-line bg-surface">
            <details className="group">
              <summary className="flex min-h-11 cursor-pointer list-none flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3">
                <span className="flex min-w-[10rem] items-center gap-1.5 font-semibold text-ink">
                  <CaretDownIcon
                    size={14}
                    weight="bold"
                    aria-hidden="true"
                    className="shrink-0 transition-transform duration-200 group-open:rotate-180"
                  />
                  <span>{TITULOS[bloco]}</span>
                </span>
                <Numeros conferencia={conferencia.blocos[bloco]} />
              </summary>
              {linhas.length === 0 ? (
                <p className="border-t border-line px-4 py-3 text-[14px] text-ink-muted">
                  Nenhuma linha lida neste bloco.
                </p>
              ) : (
                <ul className="flex flex-col border-t border-line">
                  {linhas.map((linha) => (
                    <li
                      key={linha.posicao}
                      className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 px-4 py-2 text-[14px] [&+&]:border-t [&+&]:border-line"
                    >
                      <span className="font-medium text-ink">{linha.nome}</span>
                      <span className="font-mono text-ink">{formatarBRL(linha.valor)}</span>
                      <span className="text-ink-muted">{destinoDaLinha(linha)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </details>
          </li>
        );
      })}

      <li className="flex flex-col gap-1 rounded-xl border border-line bg-surface-soft px-4 py-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="min-w-[10rem] pl-5 font-semibold text-ink">Saídas</span>
          <Numeros conferencia={conferencia.saidas} />
        </div>
        <p className="pl-5 text-[13px] text-ink-muted">
          Fixos, Cartão de Crédito e Gastos do Mês somados, contra o total de Saídas da planilha.
        </p>
      </li>
    </ul>
  );
}

export function LinhasNaoLidas({ naoLidas }: { readonly naoLidas: ReadonlyArray<LinhaNaoLida> }) {
  const id = useId();
  if (naoLidas.length === 0) {
    return null;
  }
  return (
    <section className="flex flex-col gap-2">
      <h3 id={`${id}-nao-lidas`} className="text-[15px] font-semibold">
        Linhas não lidas
      </h3>
      <p className="text-[14px] text-ink-muted">
        Ficam de fora da importação. A correção é na planilha.
      </p>
      <ul aria-labelledby={`${id}-nao-lidas`} className="flex flex-col gap-1 text-[14px]">
        {naoLidas.map((linha) => (
          <li key={`${linha.bloco}-${linha.posicao}`}>
            {[TITULOS[linha.bloco], linha.nome, MOTIVO[linha.motivo]]
              .filter((parte) => parte !== "")
              .join(" · ")}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function ConfirmacaoDeDivergencia({
  confirmou,
  aoMudar,
}: {
  readonly confirmou: boolean;
  readonly aoMudar: (confirmou: boolean) => void;
}) {
  return (
    <label className="flex items-start gap-2.5 text-[15px] text-ink">
      <input
        type="checkbox"
        className="mt-1"
        checked={confirmou}
        onChange={(evento) => aoMudar(evento.target.checked)}
      />
      Entendi a diferença, importar mesmo assim
    </label>
  );
}

export function RecusaDoServidor({ erro }: { readonly erro: string | null }) {
  if (erro === null || erro === "") {
    return null;
  }
  return (
    <p
      role="alert"
      className="flex items-start gap-2 rounded-lg border border-negativo px-4 py-3 text-[14px] font-medium text-negativo"
    >
      <WarningCircleIcon size={18} weight="fill" aria-hidden="true" className="mt-px shrink-0" />
      {erro}
    </p>
  );
}
