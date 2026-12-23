"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { ORDENS, type OrdemDosLancamentos } from "@/application/mes/ordenar-lancamentos";
import { COOKIE_ORDEM } from "@/lib/ordem-dos-lancamentos";

const ROTULOS: Record<OrdemDosLancamentos, string> = {
  DATA: "Data",
  PARCELAS: "Parcelas acabando",
  NOME: "Nome (A a Z)",
};

/** Um ano, em segundos. */
const UM_ANO = 60 * 60 * 24 * 365;

/**
 * "Ordenar por", junto dos filtros de Lançamentos (ORD-01, AC 7).
 *
 * Mora fora da URL, ao contrário dos filtros: um link filtrado diz o que
 * mostrar a quem abre, e a ordem é gosto de quem olha. A escolha vai para o
 * cookie e `refresh` pede a lista de novo ao servidor, que é quem ordena.
 */
export function SeletorDeOrdem({
  ordem,
  className,
}: {
  /** A do cookie, lida pela página. */
  readonly ordem: OrdemDosLancamentos;
  /** O visual dos outros seletores do cartão de filtros. */
  readonly className: string;
}) {
  const router = useRouter();
  const id = useId();
  const [escolhida, setEscolhida] = useState(ordem);
  const [recebida, setRecebida] = useState(ordem);

  /* A lista veio em outra ordem, escolhida em outra aba: o seletor acompanha,
     senão diria "Data" sobre uma lista por nome. */
  if (ordem !== recebida) {
    setRecebida(ordem);
    setEscolhida(ordem);
  }

  function escolher(valor: string) {
    const nova = ORDENS.find((opcao) => opcao === valor);
    if (nova === undefined) {
      return;
    }
    setEscolhida(nova);
    // biome-ignore lint/suspicious/noDocumentCookie: o cookie é lido pelo servidor antes de renderizar (ORD-01, AC 9); a Cookie Store API não existe em todo navegador que o app atende.
    document.cookie = `${COOKIE_ORDEM}=${nova}; path=/; max-age=${UM_ANO}; samesite=lax`;
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-1">
      <label className="text-[13px] text-ink-muted" htmlFor={id}>
        Ordenar por
      </label>
      <select
        id={id}
        className={className}
        value={escolhida}
        onChange={(evento) => escolher(evento.target.value)}
      >
        {ORDENS.map((opcao) => (
          <option key={opcao} value={opcao}>
            {ROTULOS[opcao]}
          </option>
        ))}
      </select>
    </div>
  );
}
