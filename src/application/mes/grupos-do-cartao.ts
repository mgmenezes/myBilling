import { type Cents, somar, ZERO_CENTS } from "@/domain";
import type { LancamentoDoMes } from "./obter-visao-mensal/handler";

/**
 * As linhas do bloco do Cartão, em dois grupos (CCG-02).
 *
 * A parcela já vinha decidida de meses anteriores; a compra avulsa é deste
 * mês. Na fatura as duas se somam, e por isso o bloco continua um só, mas quem
 * confere quer ver cada parte com o subtotal dela.
 *
 * Só separa: a ordem de cada grupo é a ordem recebida, que é a escolhida em
 * "Ordenar por".
 *
 * **Sem os dois tipos, não há grupo.** Quando o bloco só tem parcela, ou só
 * compra avulsa, não há o que separar: o subtotal repetiria o total do bloco,
 * e o título gastaria uma linha do celular. A lista vazia diz à tela para
 * listar o bloco como os outros, numa sequência só.
 */

export type ChaveDoGrupoDoCartao = "PARCELADOS" | "AVULSOS";

export interface GrupoDoCartao {
  readonly chave: ChaveDoGrupoDoCartao;
  readonly titulo: string;
  readonly itens: ReadonlyArray<LancamentoDoMes>;
  readonly total: Cents;
}

function grupo(
  chave: ChaveDoGrupoDoCartao,
  titulo: string,
  itens: ReadonlyArray<LancamentoDoMes>,
): GrupoDoCartao {
  return {
    chave,
    titulo,
    itens,
    total: itens.reduce<Cents>(
      (acumulado, item) => somar(acumulado, item.lancamento.valor),
      ZERO_CENTS,
    ),
  };
}

export function gruposDoCartao(
  itens: ReadonlyArray<LancamentoDoMes>,
): ReadonlyArray<GrupoDoCartao> {
  const parcelados = itens.filter((item) => item.parcela !== null);
  const avulsos = itens.filter((item) => item.parcela === null);
  if (parcelados.length === 0 || avulsos.length === 0) {
    return [];
  }
  return [grupo("PARCELADOS", "Parcelados", parcelados), grupo("AVULSOS", "Avulsos", avulsos)];
}
