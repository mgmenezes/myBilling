import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useOptimistic, useRef, useState, useTransition } from "react";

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
 *
 * **O filtro escolhido vale na hora, antes de o servidor responder** (CEL-02,
 * AC 6). A URL só muda quando a lista nova chega. Sem o valor otimista, o
 * seletor voltaria ao anterior nesse intervalo, e um segundo filtro escolhido
 * logo em seguida partiria da URL antiga e apagaria o primeiro.
 */
export function useFiltrosNaUrl() {
  const router = useRouter();
  const naUrl = useSearchParams();
  const [navegando, iniciar] = useTransition();
  const [consulta, definirConsulta] = useOptimistic(naUrl.toString());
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

  const irPara = useCallback(
    (query: string) => {
      iniciar(() => {
        definirConsulta(query);
        router.replace(query === "" ? "?" : `?${query}`, { scroll: false });
      });
    },
    [definirConsulta, router],
  );

  function navegarCom(mudancas: Record<string, string>) {
    const proximos = new URLSearchParams(parametros.toString());
    for (const [chave, valor] of Object.entries(mudancas)) {
      if (valor === "") {
        proximos.delete(chave);
      } else {
        proximos.set(chave, valor);
      }
    }
    irPara(proximos.toString());
  }

  // Debounce: navegar a cada tecla tiraria o foco do campo no meio da palavra.
  useEffect(() => {
    if (busca === buscaNaUrl) {
      return;
    }
    const temporizador = setTimeout(() => {
      escrita.current = busca;
      const proximos = new URLSearchParams(consulta);
      if (busca === "") {
        proximos.delete("busca");
      } else {
        proximos.set("busca", busca);
      }
      irPara(proximos.toString());
    }, 250);
    return () => clearTimeout(temporizador);
  }, [busca, buscaNaUrl, consulta, irPara]);

  function limparTudo() {
    setBusca("");
    irPara("");
  }

  return { parametros, naUrl, busca, setBusca, navegarCom, limparTudo, navegando };
}
