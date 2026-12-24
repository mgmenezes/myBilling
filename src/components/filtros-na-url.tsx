"use client";

import { useRouter, useSearchParams } from "next/navigation";
import {
  createContext,
  type ReactNode,
  use,
  useEffect,
  useEffectEvent,
  useOptimistic,
  useRef,
  useState,
  useTransition,
} from "react";

interface Navegacao {
  /** Os filtros da lista que está na tela. */
  readonly naUrl: string;
  /** Os já escolhidos, que a lista pode ainda não ter aplicado. */
  readonly consulta: string;
  readonly navegando: boolean;
  readonly irPara: (query: string) => void;
}

const ContextoDaNavegacao = createContext<Navegacao | null>(null);

/**
 * A navegação dos filtros, uma só para o cartão e a barra compacta.
 *
 * **O filtro escolhido vale na hora, antes de o servidor responder** (CEL-02,
 * AC 6). A URL só muda quando a lista nova chega. Sem o valor otimista, o
 * seletor voltaria ao anterior nesse intervalo, e um segundo filtro escolhido
 * logo em seguida partiria da URL antiga e apagaria o primeiro. É por isso que
 * ele é compartilhado: o segundo pode vir da outra parte da tela.
 */
export function NavegacaoDosFiltros({ children }: { readonly children: ReactNode }) {
  const router = useRouter();
  const naUrl = useSearchParams().toString();
  const [navegando, iniciar] = useTransition();
  const [consulta, definirConsulta] = useOptimistic(naUrl);

  function irPara(query: string) {
    iniciar(() => {
      definirConsulta(query);
      router.replace(query === "" ? "?" : `?${query}`, { scroll: false });
    });
  }

  return (
    <ContextoDaNavegacao value={{ naUrl, consulta, navegando, irPara }}>
      {children}
    </ContextoDaNavegacao>
  );
}

/**
 * Os filtros da lista vivem na URL. Este hook é o acesso a ela que o cartão
 * de filtros e a barra compacta compartilham (LST-03): os dois leem e gravam
 * os mesmos parâmetros, e não existe um segundo estado de filtro.
 *
 * **A busca espera 250ms antes de navegar**: sem isso, cada tecla vira uma
 * navegação e o campo perde o foco no meio da digitação. O `useState` existe
 * só para o campo não perder caractere enquanto a espera corre.
 *
 * **O campo segue a URL quando ela muda por fora.** Com dois campos de busca
 * na página, o que não foi digitado ficaria com o termo antigo e o regravaria
 * 250ms depois, desfazendo a busca do outro. A escrita do próprio campo, ao
 * chegar, não conta como mudança de fora: a pessoa pode já ter digitado mais.
 */
export function useFiltrosNaUrl() {
  const navegacao = use(ContextoDaNavegacao);
  if (navegacao === null) {
    throw new Error("useFiltrosNaUrl precisa de um NavegacaoDosFiltros acima dele.");
  }
  const { consulta, navegando, irPara } = navegacao;
  const naUrl = new URLSearchParams(navegacao.naUrl);
  const parametros = new URLSearchParams(consulta);

  const buscaNaUrl = naUrl.get("busca") ?? "";
  const [busca, setBusca] = useState(buscaNaUrl);
  /** O último termo que esta busca gravou, ou que ela já acompanhou. */
  const escrita = useRef(buscaNaUrl);

  useEffect(() => {
    if (buscaNaUrl !== escrita.current) {
      escrita.current = buscaNaUrl;
      setBusca(buscaNaUrl);
    }
  }, [buscaNaUrl]);

  function navegarCom(mudancas: Record<string, string>) {
    const proximos = new URLSearchParams(consulta);
    for (const [chave, valor] of Object.entries(mudancas)) {
      if (valor === "") {
        proximos.delete(chave);
      } else {
        proximos.set(chave, valor);
      }
    }
    irPara(proximos.toString());
  }

  /* Fora das dependências do efeito: os filtros mudam enquanto a busca navega,
     e reagendá-la a cada mudança mandaria o mesmo termo duas vezes. */
  const gravarBusca = useEffectEvent(() => {
    escrita.current = busca;
    navegarCom({ busca });
  });

  // Debounce: navegar a cada tecla tiraria o foco do campo no meio da palavra.
  // biome-ignore lint/correctness/useExhaustiveDependencies: cada tecla reinicia a espera, e quem lê `busca` é o evento.
  useEffect(() => {
    if (busca === escrita.current) {
      return;
    }
    const temporizador = setTimeout(() => gravarBusca(), 250);
    return () => clearTimeout(temporizador);
  }, [busca, buscaNaUrl]);

  function limparTudo() {
    escrita.current = "";
    setBusca("");
    irPara("");
  }

  return { parametros, naUrl, busca, setBusca, navegarCom, limparTudo, navegando };
}
