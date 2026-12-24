"use client";

import { useState, useTransition } from "react";
import { type Cents, parseBRL } from "@/domain";
import type { ResultadoAction } from "@/lib/erros";

/**
 * O campo que abre no lugar do valor: em Lançamentos, o da correção de avulso
 * e parcela (EDV-02); no painel de Todo mês, o do valor real do fixo no mês
 * (FIXO-04, FTM-04).
 *
 * Enter grava e Escape desiste. A recusa, daqui ou do servidor, aparece embaixo
 * e o campo continua aberto com o que foi digitado. Quem o monta decide o que
 * o sucesso e a desistência fazem: os dois chamam `fechar`.
 *
 * Enquanto grava, nada mais vale: um segundo Enter gravaria de novo, e desistir
 * no meio diria que não gravou o que o servidor já recebeu.
 */
export function CampoDeValor({
  id,
  rotulo,
  inicial = "",
  marcador,
  acao,
  apoio,
  aEsquerda = false,
  gravar,
  fechar,
}: {
  readonly id: string;
  readonly rotulo: string;
  /** O texto com que o campo abre, no formato que `parseBRL` lê. */
  readonly inicial?: string;
  readonly marcador?: string;
  /** O texto do botão que grava. */
  readonly acao: string;
  /** Uma linha embaixo do campo, ligada a ele por `aria-describedby`. */
  readonly apoio?: string;
  /** Fora da célula de valor, que alinha à direita: no painel do fixo (FTM-04). */
  readonly aEsquerda?: boolean;
  readonly gravar: (valor: Cents) => Promise<ResultadoAction<unknown>>;
  readonly fechar: () => void;
}) {
  const [valor, setValor] = useState(inicial);
  const [erro, setErro] = useState("");
  const [pendente, iniciar] = useTransition();

  function submeter() {
    if (pendente) {
      return;
    }
    const centavos = parseBRL(valor);
    if (!centavos.ok) {
      setErro("Informe um valor maior que zero.");
      return;
    }
    setErro("");
    iniciar(async () => {
      const resposta = await gravar(centavos.value);
      if (!resposta.ok) {
        setErro(resposta.erro.mensagem);
        return;
      }
      fechar();
    });
  }

  return (
    /* No celular, campo e botões numa linha, na altura do dedo; a explicação e
       o erro ficam embaixo (CEL-03, AC 6). */
    <span
      className={`flex flex-col items-start gap-1 max-md:flex-row max-md:flex-wrap max-md:items-center max-md:gap-x-4 ${
        aEsquerda ? "" : "md:items-end"
      }`}
    >
      <label className="sr-only" htmlFor={id}>
        {rotulo}
      </label>
      <input
        id={id}
        className="w-32 rounded-md border border-line bg-surface px-2 py-1 text-[15px] text-ink max-md:min-h-11"
        inputMode="decimal"
        value={valor}
        aria-describedby={apoio === undefined ? undefined : `${id}-apoio`}
        onChange={(e) => setValor(e.target.value)}
        onFocus={(e) => e.target.select()}
        placeholder={marcador}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            submeter();
          }
          if (e.key === "Escape" && !pendente) {
            fechar();
          }
        }}
        // biome-ignore lint/a11y/noAutofocus: o campo nasce de um clique explícito no valor, e não na carga da página — não mover o foco obrigaria a procurar com o mouse o campo que se acabou de abrir.
        autoFocus
      />
      {apoio === undefined ? null : (
        <span
          id={`${id}-apoio`}
          className="text-[12px] text-ink-muted max-md:order-last max-md:basis-full"
        >
          {apoio}
        </span>
      )}
      <span className="flex gap-2 max-md:gap-4">
        <button
          type="button"
          onClick={submeter}
          disabled={pendente}
          className="text-[13px] font-semibold text-primary-texto hover:underline disabled:opacity-60 max-md:min-h-11"
        >
          {pendente ? "Gravando…" : acao}
        </button>
        <button
          type="button"
          onClick={fechar}
          disabled={pendente}
          className="text-[13px] font-semibold text-ink-muted hover:text-ink disabled:opacity-60 max-md:min-h-11"
        >
          Cancelar
        </button>
      </span>
      {erro === "" ? null : (
        <span
          role="alert"
          className="text-[12px] font-medium text-negativo max-md:order-last max-md:basis-full max-md:whitespace-normal"
        >
          {erro}
        </span>
      )}
    </span>
  );
}
