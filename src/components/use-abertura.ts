"use client";

import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";

/**
 * O movimento de tudo que abre e fecha na tela (ANI-01): o conteúdo se revela
 * de cima para baixo e o que vem depois acompanha, em vez de pular.
 *
 * **Web Animations, e não CSS.** A altura final é a do conteúdo, e o CSS só
 * sabe animar até `auto` em parte dos navegadores; o Safari do iPhone, que é
 * onde o app mais se usa, não é um deles. As linhas de uma tabela também não
 * aceitam altura animada. Aqui cada quadro é medido na hora, e nada fica no
 * estilo do elemento depois: sem recorte permanente, o menu "⋯" da última
 * linha continua podendo passar da borda do bloco.
 *
 * **O estado muda no toque; só o desenho espera.** `aria-expanded`, a seta e o
 * cookie não aguardam a animação. Ao fechar, o conteúdo sai no fim dela.
 *
 * Um segundo toque no meio do caminho volta de onde está, sem recomeçar.
 */

const DURACAO_MS = 260;
/** A mesma curva da troca de mês (`TransicaoMes`). */
const CURVA = "cubic-bezier(0.16, 1, 0.3, 1)";

/** Um elemento e como ele está com a fração `aberta` à mostra, de 0 a 1. */
export type Quadro = readonly [Element, Keyframe];

/** `false` também onde não há Web Animations, como no jsdom dos testes. */
export function podeAnimar(elemento: Element): boolean {
  return (
    typeof elemento.animate === "function" &&
    !window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/**
 * Anima a altura de um elemento que já mudou, de `antes` até a de agora. Serve
 * quando não dá para saber a altura final antes de redesenhar.
 */
export function animarAlturaDesde(elemento: HTMLElement, antes: number): void {
  const agora = elemento.getBoundingClientRect().height;
  if (Math.abs(agora - antes) < 1 || !podeAnimar(elemento)) {
    return;
  }
  elemento.animate(
    [
      { height: `${antes}px`, overflowY: "clip" },
      { height: `${agora}px`, overflowY: "clip" },
    ],
    { duration: DURACAO_MS, easing: CURVA },
  );
}

interface Movimento {
  readonly animacoes: ReadonlyArray<Animation>;
  readonly de: number;
  readonly ate: number;
}

function fracaoAtual({ animacoes, de, ate }: Movimento): number {
  const andado = animacoes[0]?.effect?.getComputedTiming().progress ?? 1;
  return de + (ate - de) * andado;
}

/**
 * Diz se o conteúdo deve estar na página: `true` enquanto está aberto e até a
 * animação de fechar terminar.
 *
 * `medir` roda com o conteúdo inteiro na página e devolve os quadros para cada
 * fração aberta. `null` quando não há o que animar.
 */
export function useAbertura(
  aberta: boolean,
  medir: () => ((fracao: number) => ReadonlyArray<Quadro>) | null,
): boolean {
  const [desenhada, setDesenhada] = useState(aberta);
  if (aberta && !desenhada) {
    setDesenhada(true);
  }

  const anterior = useRef(aberta);
  const emCurso = useRef<Movimento | null>(null);

  function parar(): void {
    for (const animacao of emCurso.current?.animacoes ?? []) {
      animacao.cancel();
    }
    emCurso.current = null;
  }

  const mover = useEffectEvent(() => {
    const ate = aberta ? 1 : 0;
    const de = emCurso.current === null ? 1 - ate : fracaoAtual(emCurso.current);
    parar();

    const quadros = medir();
    const inicio = quadros?.(de) ?? [];
    const primeiro = inicio[0]?.[0];
    if (quadros === null || primeiro === undefined || !podeAnimar(primeiro)) {
      setDesenhada(aberta);
      return;
    }

    const fim = quadros(ate);
    const animacoes = inicio.flatMap(([elemento, quadro], posicao) => {
      const ultimo = fim[posicao]?.[1];
      return ultimo === undefined
        ? []
        : [
            /* `both` segura o último quadro até o React tirar o conteúdo. */
            elemento.animate([quadro, ultimo], {
              duration: DURACAO_MS,
              easing: CURVA,
              fill: "both",
            }),
          ];
    });
    emCurso.current = { animacoes, de, ate };

    const [principal] = animacoes;
    if (principal !== undefined) {
      principal.onfinish = () => {
        flushSync(() => setDesenhada(ate === 1));
        parar();
      };
    }
  });

  useLayoutEffect(() => {
    if (anterior.current !== aberta) {
      anterior.current = aberta;
      mover();
    }
  }, [aberta]);

  useEffect(
    () => () => {
      for (const animacao of emCurso.current?.animacoes ?? []) {
        animacao.cancel();
      }
      emCurso.current = null;
    },
    [],
  );

  return desenhada;
}
