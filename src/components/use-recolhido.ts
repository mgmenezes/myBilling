"use client";

import { useState } from "react";
import {
  type ChaveRecolhivel,
  COOKIE_BLOCOS_RECOLHIDOS,
  lerBlocosRecolhidos,
} from "@/lib/blocos-recolhidos";

/** Um ano, em segundos. */
const UM_ANO = 60 * 60 * 24 * 365;

function valorDoCookie(): string | undefined {
  const prefixo = `${COOKIE_BLOCOS_RECOLHIDOS}=`;
  return document.cookie
    .split("; ")
    .find((par) => par.startsWith(prefixo))
    ?.slice(prefixo.length);
}

/**
 * Relê o cookie a cada clique, em vez de confiar no estado da página: cada
 * bloco é um componente próprio, e só o cookie sabe quais os outros fecharam.
 */
function gravar(chave: ChaveRecolhivel, recolhido: boolean): void {
  const outros = lerBlocosRecolhidos(valorDoCookie()).filter((c) => c !== chave);
  const recolhidos = recolhido ? [...outros, chave] : outros;
  // biome-ignore lint/suspicious/noDocumentCookie: o cookie é lido pelo servidor antes de renderizar (LST-02, AC 4); a Cookie Store API não existe em todo navegador que o app atende.
  document.cookie = `${COOKIE_BLOCOS_RECOLHIDOS}=${recolhidos.join(",")}; path=/; max-age=${UM_ANO}; samesite=lax`;
}

/**
 * O abrir e fechar de um bloco (LST-02) ou de um grupo do Cartão (RGC-01), com
 * a escolha guardada no cookie que o servidor lê.
 */
export function useRecolhido(
  chave: ChaveRecolhivel,
  recolhidoNoInicio: boolean,
): readonly [boolean, () => void] {
  const [recolhido, setRecolhido] = useState(recolhidoNoInicio);

  function alternar() {
    const proximo = !recolhido;
    setRecolhido(proximo);
    gravar(chave, proximo);
  }

  return [recolhido, alternar];
}
