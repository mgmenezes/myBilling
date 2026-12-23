"use client";

import { useState } from "react";
import type { editarValor as editarAction } from "@/app/actions/lancamentos";
import type { Cents, Natureza } from "@/domain";
import { formatarValorParaCampo } from "@/lib/formatar";
import { BASE } from "./botao-excluir";
import { CampoDeValor } from "./campo-de-valor";
import { useFecharMenu } from "./menu-da-linha";
import { ValorDaNatureza } from "./valor-da-natureza";

function idDoValor(lancamentoId: string): string {
  return `valor-${lancamentoId}`;
}

function idDoCampo(lancamentoId: string): string {
  return `editar-${lancamentoId}`;
}

/**
 * O valor de um avulso ou de uma parcela, que se corrige na própria linha
 * (EDV-02). O sublinhado é o mesmo do valor do fixo: nesta lista, ele já quer
 * dizer "dá para mudar aqui".
 *
 * O campo abre com o valor gravado, e não vazio como o do fixo: lá a pessoa
 * escreve o que a conta veio, aqui ela conserta o que já está escrito.
 *
 * Fechar devolve o foco ao valor. O botão sai da tela enquanto o campo está
 * aberto, então o foco volta quando ele é montado de novo, e só nesse caso.
 */
export function ValorEditavel({
  lancamentoId,
  descricao,
  natureza,
  valor,
  parcela,
  editar,
}: {
  readonly lancamentoId: string;
  /** Só para o nome acessível: distingue esta linha das outras da tabela. */
  readonly descricao: string;
  readonly natureza: Natureza;
  readonly valor: Cents;
  /** Na parcela, o campo diz que os outros meses não mudam. */
  readonly parcela: { readonly numero: number; readonly total: number } | null;
  readonly editar: typeof editarAction;
}) {
  const [estado, setEstado] = useState<"INTOCADO" | "ABERTO" | "FECHADO">("INTOCADO");

  if (estado === "ABERTO") {
    return (
      <CampoDeValor
        id={idDoCampo(lancamentoId)}
        rotulo={`Valor de ${descricao}`}
        inicial={formatarValorParaCampo(valor)}
        acao="Salvar"
        apoio={
          parcela === null ? undefined : `Muda só a parcela ${parcela.numero}/${parcela.total}`
        }
        gravar={async (novo) =>
          novo === valor ? { ok: true, data: null } : editar({ lancamentoId, valorCentavos: novo })
        }
        fechar={() => setEstado("FECHADO")}
      />
    );
  }

  return (
    <button
      id={idDoValor(lancamentoId)}
      type="button"
      onClick={() => setEstado("ABERTO")}
      className="rounded-xs underline decoration-line underline-offset-4 transition-colors duration-200 hover:decoration-ink"
      // biome-ignore lint/a11y/noAutofocus: só depois de fechar o campo, que tirou da tela o elemento focado; na carga da página nada recebe foco.
      autoFocus={estado === "FECHADO"}
    >
      <ValorDaNatureza natureza={natureza} valor={valor} />
      <span className="sr-only">, editar o valor de {descricao}</span>
    </button>
  );
}

/**
 * "Editar valor", dentro do "⋯" da linha (EDV-02, ACs 10 e 11). Aciona o valor
 * da própria linha, pelo id: o menu e o valor moram em células diferentes de
 * uma tabela montada no servidor, e um estado comum obrigaria a linha inteira
 * a ir para o cliente. O menu fecha antes, para o foco terminar no campo.
 */
export function BotaoEditarValor({
  lancamentoId,
  descricao,
}: {
  readonly lancamentoId: string;
  readonly descricao: string;
}) {
  const fechar = useFecharMenu();
  return (
    <button
      type="button"
      onClick={() => {
        fechar();
        document.getElementById(idDoValor(lancamentoId))?.click();
        /* Se o campo já estava aberto, não há valor para acionar: só o foco. */
        document.getElementById(idDoCampo(lancamentoId))?.focus();
      }}
      className={`${BASE} whitespace-nowrap border border-line text-ink-muted hover:border-line-strong hover:text-ink`}
    >
      Editar valor
      <span className="sr-only">, {descricao}</span>
    </button>
  );
}
