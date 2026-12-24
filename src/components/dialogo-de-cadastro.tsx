"use client";

import { XIcon } from "@phosphor-icons/react";
import { useEffect, useId, useRef, useState } from "react";

/**
 * O cadastro num diálogo modal, aberto por um botão no topo da área.
 *
 * **O elemento é o `<dialog>` nativo, e isso é a decisão.** Um painel feito à
 * mão precisaria de armadilha de foco, `Escape`, devolução do foco à origem,
 * inércia do resto da página e `aria-modal` — cinco comportamentos, cada um com
 * seu jeito de dar errado. `showModal()` entrega os cinco. A alternativa não
 * seria mais simples, seria a mesma coisa pior implementada.
 *
 * **Em tela estreita ele ocupa tudo.** Os formulários são longos, e o de compra
 * tem a prévia de parcelas. Um painel centralizado num celular com o teclado
 * aberto deixaria pouco mais de 200px úteis.
 *
 * **O conteúdo nunca é desmontado.** `<dialog>` fechado já não renderiza nada
 * na tela, e manter os filhos montados preserva o que foi digitado quando a
 * pessoa fecha sem querer e reabre. Desmontar apagaria o formulário inteiro.
 *
 * **Gravar não fecha o diálogo.** A primeira versão fechava, e a consequência
 * apareceu no e2e: a confirmação do que foi gravado vive dentro do formulário,
 * então ela ia embora junto e a pessoa não ficava sabendo que deu certo — nem
 * que a compra virou três parcelas. Mantê-lo aberto preserva a confirmação e
 * serve o padrão real de lançar várias coisas seguidas quando se senta para
 * atualizar o mês; o formulário já limpa descrição e valor sozinho. O custo é
 * um clique para fechar, que o `Escape` também resolve.
 *
 * **Duas variantes de botão.** A primária é o azul de ação, para o cadastro
 * que é a tarefa da área. A discreta, sem preenchimento, é a do rodapé do menu
 * lateral: importar é ferramenta de largada, e o azul é escasso (TRES-01).
 *
 * **Com `rotuloCurto`, o botão mostra só ele abaixo de 640 px,** para caber na
 * linha do título. O nome acessível continua sendo o texto inteiro, que o
 * contém (CEL-03, AC 8).
 *
 * **Com `icone`, o botão mostra só ele abaixo de 640 px.** O texto continua no
 * botão, para leitor de tela, e o nome acessível é o mesmo em toda largura.
 */

const CLASSE_DO_BOTAO = {
  primario:
    "inline-flex min-h-11 w-fit items-center justify-center rounded-pill bg-primary px-6 text-[15px] font-semibold text-on-primary transition-[transform,background-color] duration-200 hover:bg-primary-ativo active:scale-[0.97]",
  discreto:
    "inline-flex min-h-11 w-fit items-center rounded-pill px-3 text-[15px] text-ink-muted transition-colors duration-200 hover:bg-surface-strong hover:text-ink",
} as const;

export function DialogoDeCadastro({
  rotuloDoBotao,
  titulo,
  variante = "primario",
  icone,
  rotuloCurto,
  children,
}: {
  readonly rotuloDoBotao: string;
  readonly titulo: string;
  readonly variante?: keyof typeof CLASSE_DO_BOTAO;
  /** Toma o lugar do texto no celular. Decorativo: o nome é o `rotuloDoBotao`. */
  readonly icone?: React.ReactNode;
  /** Toma o lugar do texto no celular. Precisa ser um trecho do `rotuloDoBotao`. */
  readonly rotuloCurto?: string;
  readonly children: React.ReactNode;
}) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const [aberto, setAberto] = useState(false);

  function abrir(): void {
    dialogo.current?.showModal();
    setAberto(true);
  }

  return (
    <>
      <button
        type="button"
        onClick={abrir}
        aria-haspopup="dialog"
        aria-expanded={aberto}
        className={`${CLASSE_DO_BOTAO[variante]} ${icone === undefined ? "" : "shrink-0 max-sm:relative max-sm:size-11 max-sm:justify-center max-sm:px-0"} ${rotuloCurto === undefined ? "" : "shrink-0 max-sm:relative max-sm:px-5"}`}
      >
        {icone === undefined && rotuloCurto === undefined ? (
          rotuloDoBotao
        ) : (
          <>
            <span aria-hidden="true" className="sm:hidden">
              {icone ?? rotuloCurto}
            </span>
            <span className="max-sm:sr-only">{rotuloDoBotao}</span>
          </>
        )}
      </button>

      <Dialogo ref={dialogo} titulo={titulo} aoFechar={() => setAberto(false)}>
        {children}
      </Dialogo>
    </>
  );
}

/**
 * O `<dialog>` em si, sem o botão que o abre. Quem o usa abre pela `ref`, com
 * `showModal()`, e fica sabendo do fechamento por `aoFechar`, que cobre o
 * botão de fechar, o backdrop e o `Escape`. Nasceu separado para a lista de
 * "Todo mês", que abria um diálogo só a partir do botão de cada cartão; desde
 * o AD-021 a edição do fixo abre no painel, e o único que o usa é o
 * `DialogoDeCadastro`.
 *
 * `folha` é o painel preso embaixo da tela, da altura do conteúdo: escolha
 * curta que se faz olhando a lista (CEL-02). Sobe ao abrir, e a regra global de
 * movimento reduzido tira a animação.
 */
const FORMATO = {
  janela:
    "m-auto max-w-[42rem] rounded-none border sm:rounded-xl max-sm:h-dvh max-sm:max-h-none max-sm:max-w-none",
  folha:
    "mx-auto mt-auto mb-0 max-w-[42rem] rounded-t-xl border border-b-0 transition-transform duration-200 ease-out starting:translate-y-full max-sm:max-w-none max-sm:border-x-0",
} as const;

export function Dialogo({
  ref,
  titulo,
  aoFechar,
  formato = "janela",
  children,
}: {
  readonly ref: React.RefObject<HTMLDialogElement | null>;
  readonly titulo: string;
  readonly aoFechar: () => void;
  readonly formato?: keyof typeof FORMATO;
  readonly children: React.ReactNode;
}) {
  const id = useId();

  function fechar(): void {
    ref.current?.close();
  }

  /*
   * O estado acompanha o elemento, e não o contrário. `Escape` fecha o
   * `<dialog>` sem passar pelo nosso código; sem ouvir `close`, o React
   * continuaria achando que está aberto.
   */
  useEffect(() => {
    const elemento = ref.current;
    if (!elemento) {
      return;
    }
    elemento.addEventListener("close", aoFechar);
    return () => elemento.removeEventListener("close", aoFechar);
  }, [ref, aoFechar]);

  return (
    <>
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: o alvo do clique é o
          backdrop, que não é foco de teclado; `Escape` já fecha pelo nativo. */}
      <dialog
        ref={ref}
        aria-labelledby={`${id}-titulo`}
        /* Clique no backdrop fecha. O evento chega no próprio `<dialog>`
         quando cai fora do conteúdo, que é o que distingue um do outro. */
        onClick={(evento) => {
          if (evento.target === ref.current) {
            fechar();
          }
        }}
        className={`w-full border-line bg-canvas p-0 text-ink backdrop:bg-[color-mix(in_oklab,var(--color-ink)_45%,transparent)] ${FORMATO[formato]}`}
      >
        <div className="flex max-h-[85dvh] flex-col gap-4 overflow-y-auto p-5 max-sm:max-h-dvh sm:p-6">
          <div className="flex items-start justify-between gap-4">
            <h2 id={`${id}-titulo`} className="text-[22px]">
              {titulo}
            </h2>
            <button
              type="button"
              onClick={fechar}
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-pill text-ink-muted transition-colors duration-200 hover:bg-surface-strong hover:text-ink"
            >
              <XIcon size={20} aria-hidden="true" />
              <span className="sr-only">Fechar</span>
            </button>
          </div>

          {children}
        </div>
      </dialog>
    </>
  );
}
