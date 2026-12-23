import type { CompraRepository, MovimentoRepository } from "@/application/ports/repositories";
import { type Cents, err, ok, type Result, reprecificarSoAParcela } from "@/domain";

/**
 * Corrigir o valor de um lançamento na própria linha da lista (EDV-01).
 *
 * - **Avulso**, gasto ou entrada: muda o valor dele e mais nada.
 * - **Parcela**: muda só a daquele mês, por decisão do dono. O total da compra
 *   segue as parcelas (`reprecificarSoAParcela`), e o repositório confere a
 *   conservação no banco: se outra aba mexeu na compra no meio do caminho, a
 *   gravação volta atrás inteira.
 * - **Ocorrência de fixo**: recusada. Ela tem `confirmarValor`, que guarda o
 *   previsto ao lado do real; gravar por aqui daria dois caminhos ao mesmo
 *   gesto, com regras diferentes.
 *
 * Lançamento pago também se corrige, e continua pago na mesma data: digitar
 * errado um gasto já pago é justamente quando corrigir importa.
 */

export type CodigoErroEdicaoDeValor =
  | "LANCAMENTO_NAO_ENCONTRADO"
  | "LANCAMENTO_DE_FIXO"
  | "VALOR_NAO_POSITIVO";

export interface DependenciasEdicaoDeValor {
  readonly movimentos: MovimentoRepository;
  readonly compras: CompraRepository;
}

export interface EntradaEdicaoDeValor {
  readonly lancamentoId: string;
  readonly valor: Cents;
}

export async function editarValor(
  deps: DependenciasEdicaoDeValor,
  entrada: EntradaEdicaoDeValor,
): Promise<Result<void, { readonly code: CodigoErroEdicaoDeValor }>> {
  if (entrada.valor <= 0) {
    return err({ code: "VALOR_NAO_POSITIVO" });
  }

  const lancamento = await deps.movimentos.buscarPorId(entrada.lancamentoId);
  /* Cancelado não aparece em lista nenhuma: para a edição, ele não existe. */
  if (lancamento === null || lancamento.canceladoEm !== null) {
    return err({ code: "LANCAMENTO_NAO_ENCONTRADO" });
  }
  if (lancamento.origem === "RECORRENCIA") {
    return err({ code: "LANCAMENTO_DE_FIXO" });
  }

  const { compraId, numeroParcela } = lancamento;
  if (compraId === null || numeroParcela === null) {
    await deps.movimentos.confirmarValorReal(lancamento.id, entrada.valor);
    return ok(undefined);
  }

  const compra = (await deps.compras.parcelasVigentes([compraId])).get(compraId);
  if (compra === undefined) {
    // A chave estrangeira de `movimento.compra_id` impede: é defeito, não recusa.
    throw new Error(`a parcela ${lancamento.id} aponta para a compra ${compraId}, que não existe`);
  }
  const plano = reprecificarSoAParcela(compra, numeroParcela, entrada.valor);
  if (!plano.ok) {
    // A parcela saiu das vigentes entre as duas leituras: outra aba a excluiu.
    return err({ code: "LANCAMENTO_NAO_ENCONTRADO" });
  }
  await deps.compras.reprecificar(compraId, plano.value.parcelas, plano.value.valorTotal);
  return ok(undefined);
}
