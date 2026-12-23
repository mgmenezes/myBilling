import type { Cents } from "../shared/money";
import { type DomainError, err, ok, type Result } from "../shared/result";
import type { Lancamento, Natureza } from "../tipos";

/**
 * O que salvar a janela de edição de um avulso ou de uma parcela faz, decidido
 * sem I/O (EDL-01). O fixo tem a edição dele, em `planejarEdicaoDoFixo`.
 *
 * **Só sai no plano o que mudou.** Regravar tudo passaria por cima do que a
 * outra pessoa acabou de mudar em outro campo, e igualaria as datas de uma
 * compra em que elas divergem só porque alguém corrigiu o nome.
 *
 * O alcance é o que os separa:
 *
 * - `campos` são da compra inteira numa parcela, pagas inclusive: um nome ou um
 *   cartão errado está errado em todos os meses. No avulso, são só dele.
 * - `valor` é só do lançamento editado, também na parcela (EDV-01 AC 2).
 * - `natureza` e `pagoEm` só existem no avulso. A parcela é sempre gasto, e o
 *   pagamento dela é por mês, no selo da linha.
 */

export interface CamposDoLancamento {
  readonly descricao: string;
  readonly dataEvento: string;
  readonly meioPagamentoId: string;
  readonly categoriaId: string | null;
  readonly usuarioId: string;
}

export interface LancamentoEditado extends CamposDoLancamento {
  readonly natureza: Natureza;
  readonly valor: Cents;
  readonly jaPago: boolean;
}

export interface CamposDoAvulso extends CamposDoLancamento {
  readonly natureza: Natureza;
  /** `'YYYY-MM-DD'`, ou `null` enquanto é previsto. */
  readonly pagoEm: string | null;
}

export type PlanoDaEdicao =
  | {
      readonly alcance: "LANCAMENTO";
      readonly campos: Partial<CamposDoAvulso>;
      readonly valor: Cents | null;
    }
  | {
      readonly alcance: "COMPRA";
      readonly compraId: string;
      readonly campos: Partial<CamposDoLancamento>;
      readonly valor: Cents | null;
    };

const CAMPOS = ["descricao", "dataEvento", "meioPagamentoId", "categoriaId", "usuarioId"] as const;

export function planejarEdicaoDoLancamento(
  atual: Lancamento,
  editado: LancamentoEditado,
  /** Do meio escolhido: dinheiro não entra em cartão de crédito (AD-015). */
  meioGeraFatura: boolean,
): Result<PlanoDaEdicao, DomainError> {
  const campos: Partial<CamposDoLancamento> = Object.fromEntries(
    CAMPOS.filter((campo) => editado[campo] !== atual[campo]).map((campo) => [
      campo,
      editado[campo],
    ]),
  );
  const valor = editado.valor === atual.valor ? null : editado.valor;

  if (atual.compraId !== null) {
    return ok({ alcance: "COMPRA", compraId: atual.compraId, campos, valor });
  }
  if (editado.natureza === "RECEITA" && meioGeraFatura) {
    return err({ code: "ENTRADA_EM_CARTAO" });
  }

  const pagoEm = pagamentoDepoisDaEdicao(atual.pagoEm, editado);
  return ok({
    alcance: "LANCAMENTO",
    campos: {
      ...campos,
      ...(editado.natureza === atual.natureza ? {} : { natureza: editado.natureza }),
      ...(pagoEm === atual.pagoEm ? {} : { pagoEm }),
    },
    valor,
  });
}

/**
 * Pago que continua pago mantém o dia em que o dinheiro saiu, mesmo com a data
 * do lançamento corrigida. Pago agora leva a data do lançamento, como no
 * cadastro (AVUL-02, AC 4).
 */
function pagamentoDepoisDaEdicao(pagoEm: string | null, editado: LancamentoEditado): string | null {
  if (!editado.jaPago) {
    return null;
  }
  return pagoEm ?? editado.dataEvento;
}
