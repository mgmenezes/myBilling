"use client";

import {
  type ComponentProps,
  createContext,
  type ReactNode,
  use,
  useCallback,
  useMemo,
  useRef,
  useState,
} from "react";
import { flushSync } from "react-dom";
import type { editarLancamento as editarLancamentoAction } from "@/app/actions/lancamentos";
import type { editarRecorrencia as editarRecorrenciaAction } from "@/app/actions/recorrencias";
import { BASE } from "./botao-excluir";
import { Dialogo } from "./dialogo-de-cadastro";
import { FormLancamentoAvulso, type LancamentoEmEdicao } from "./form-lancamento-avulso";
import { type FixoEmEdicao, FormRecorrencia } from "./form-recorrencia";
import { idDoMenuDaLinha, useFecharMenu } from "./menu-da-linha";

/**
 * A janela de edição de Lançamentos (EDL-02, EDL-03).
 *
 * **Uma janela para a lista inteira**, e não uma por linha: cada uma levaria
 * seletores de cartão, categoria e pessoa para dentro da tabela. A linha diz só
 * o que editar, por contexto, porque quem monta a tabela é o servidor.
 *
 * O formulário é o do cadastro de cada tipo, aberto com o que está gravado. Ele
 * é montado a cada abertura e desmontado ao fechar: reabrir mostra o que o banco
 * tem, e não o que ficou digitado (EDL-02, AC 10). É o contrário do cadastro,
 * que guarda o rascunho; aqui um rascunho velho passaria por dado gravado.
 */

/** O que se edita a partir de uma linha: o lançamento, ou o fixo de que ele é a ocorrência. */
export type ItemEditavel =
  | { readonly tipo: "LANCAMENTO"; readonly lancamento: LancamentoEmEdicao }
  | { readonly tipo: "FIXO"; readonly fixo: FixoEmEdicao };

type PropsDoFormulario = ComponentProps<typeof FormLancamentoAvulso>;

export interface ContextoDaEdicao {
  /** O mês aberto, `'YYYY-MM'`. */
  readonly competencia: string;
  /** "Março de 2027". */
  readonly rotuloDaCompetencia: string;
  /** Por id do lançamento. O que não está aqui não oferece "Editar". */
  readonly itens: Readonly<Record<string, ItemEditavel>>;
  readonly meios: PropsDoFormulario["meios"];
  readonly categorias: PropsDoFormulario["categorias"];
  readonly usuarios: PropsDoFormulario["usuarios"];
  readonly editarLancamento: typeof editarLancamentoAction;
  readonly editarFixo: typeof editarRecorrenciaAction;
  readonly criarCategoria: PropsDoFormulario["criarCategoria"];
  readonly criarMeioDePagamento: PropsDoFormulario["criarMeioDePagamento"];
}

interface Abertura {
  readonly itens: ContextoDaEdicao["itens"];
  readonly abrir: (lancamentoId: string) => void;
}

const ContextoDeAbertura = createContext<Abertura | null>(null);

function tituloDe(item: ItemEditavel): string {
  if (item.tipo === "FIXO") {
    const { descricao, natureza } = item.fixo;
    return `${natureza === "RECEITA" ? "Editar entrada fixa" : "Editar gasto fixo"}: ${descricao}`;
  }
  const { descricao, natureza, parcela } = item.lancamento;
  if (parcela !== null) {
    return `Editar compra: ${descricao}, ${parcela.total} ${parcela.total === 1 ? "parcela" : "parcelas"}`;
  }
  return `${natureza === "RECEITA" ? "Editar entrada" : "Editar gasto"}: ${descricao}`;
}

/** Até onde a edição vai, dito antes de a pessoa salvar. O avulso é só ele mesmo. */
function alcanceDe(item: ItemEditavel): string | null {
  if (item.tipo === "FIXO") {
    return "As mudanças valem para todos os meses, inclusive os que já passaram. O valor muda a partir do mês que você escolher.";
  }
  const { parcela } = item.lancamento;
  return parcela === null
    ? null
    : `Nome, cartão, categoria, pessoa e data mudam na compra inteira, inclusive nas parcelas já pagas. O valor muda só na parcela ${parcela.numero}/${parcela.total}.`;
}

export function EdicaoNaLista({
  contexto,
  children,
}: {
  readonly contexto: ContextoDaEdicao;
  readonly children: ReactNode;
}) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const [aberto, setAberto] = useState<{
    readonly lancamentoId: string;
    readonly aoAbrir: ItemEditavel;
  } | null>(null);
  const { itens } = contexto;

  /* Depois de salvar, a página manda o item novo, e o título e o "Vale a partir
     de" do fixo passam a falar dele. Se ele saiu do mês, vale o da abertura. */
  const item = aberto === null ? null : (itens[aberto.lancamentoId] ?? aberto.aoAbrir);

  const abertura = useMemo<Abertura>(
    () => ({
      itens,
      abrir(lancamentoId) {
        const aoAbrir = itens[lancamentoId];
        if (aoAbrir === undefined) {
          return;
        }
        /* O conteúdo entra antes de `showModal`, que escolhe o foco pelo que
           existe na janela naquele instante. */
        flushSync(() => setAberto({ lancamentoId, aoAbrir }));
        dialogo.current?.showModal();
      },
    }),
    [itens],
  );

  const lancamentoAberto = aberto?.lancamentoId;
  const aoFechar = useCallback(() => {
    setAberto(null);
    /* O navegador devolve o foco ao "⋯" que abriu a janela, mas a edição pode ter
       mudado a linha de bloco, e aí aquele "⋯" não existe mais. Pelo id, o foco
       vai ao que está na tela (AC 9). */
    if (lancamentoAberto !== undefined) {
      document.getElementById(idDoMenuDaLinha(lancamentoAberto))?.focus();
    }
  }, [lancamentoAberto]);

  const alcance = item === null ? null : alcanceDe(item);
  const listas = useMemo(
    () => ({
      meios: contexto.meios,
      categorias: contexto.categorias,
      usuarios: contexto.usuarios,
      criarCategoria: contexto.criarCategoria,
      criarMeioDePagamento: contexto.criarMeioDePagamento,
    }),
    [contexto],
  );

  return (
    <ContextoDeAbertura value={abertura}>
      {children}
      <Dialogo ref={dialogo} titulo={item === null ? "" : tituloDe(item)} aoFechar={aoFechar}>
        {alcance === null ? null : (
          <p className="rounded-lg bg-surface-soft px-4 py-3 text-[14px] text-ink">{alcance}</p>
        )}
        {item === null ? null : item.tipo === "FIXO" ? (
          <FormRecorrencia
            {...listas}
            competencia={contexto.competencia}
            edicao={{ fixo: item.fixo, editar: contexto.editarFixo }}
          />
        ) : (
          <FormLancamentoAvulso
            {...listas}
            edicao={{
              lancamento: item.lancamento,
              rotuloDaCompetencia: contexto.rotuloDaCompetencia,
              editar: contexto.editarLancamento,
            }}
          />
        )}
      </Dialogo>
    </ContextoDeAbertura>
  );
}

/** "Editar", dentro do "⋯" da linha (EDL-02, ACs 1 e 2; EDL-03, AC 1). */
export function BotaoEditar({
  lancamentoId,
  descricao,
}: {
  readonly lancamentoId: string;
  /** Só para o nome acessível: distingue esta linha das outras da tabela. */
  readonly descricao: string;
}) {
  const fecharMenu = useFecharMenu();
  const abertura = use(ContextoDeAbertura);
  if (abertura === null) {
    throw new Error("BotaoEditar precisa de um EdicaoNaLista acima dele.");
  }
  if (abertura.itens[lancamentoId] === undefined) {
    return null;
  }
  return (
    <button
      type="button"
      onClick={() => {
        /* O menu fecha antes e leva o foco ao "⋯": é para lá que a janela o devolve. */
        fecharMenu();
        abertura.abrir(lancamentoId);
      }}
      className={`${BASE} border border-line text-ink-muted hover:border-line-strong hover:text-ink`}
    >
      Editar
      <span className="sr-only">, {descricao}</span>
    </button>
  );
}
