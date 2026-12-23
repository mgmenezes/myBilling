import { type Cents, somar } from "../shared/money";
import { type DomainError, err, ok, type Result } from "../shared/result";

export interface ParcelaDaCompra {
  readonly numero: number;
  readonly valor: Cents;
}

export interface CompraParaReprecificar {
  readonly valorAmortizadoAnterior: Cents;
  /** Todas as parcelas gravadas da compra. */
  readonly parcelas: ReadonlyArray<ParcelaDaCompra>;
}

export interface Reprecificacao {
  /** Só as parcelas que mudam, já com o valor novo. */
  readonly parcelas: ReadonlyArray<ParcelaDaCompra>;
  /** Amortizado + soma de todas as parcelas, já com o valor novo. */
  readonly valorTotal: Cents;
}

/**
 * O valor que a aba mais nova traz para a parcela `aPartirDe` passa a valer
 * para ela e para as seguintes, como a fatura cobra (IMP-07 AC 10). As
 * anteriores não mudam, e o total da compra se ajusta para manter a
 * conservação: total = amortizado anterior + soma das parcelas.
 *
 * Não é `regenerarParcelas`, que redistribui um total fixo entre as pendentes:
 * aqui é o total que segue as parcelas.
 */
export function reprecificarAPartirDe(
  compra: CompraParaReprecificar,
  aPartirDe: number,
  valor: Cents,
): Result<Reprecificacao, DomainError> {
  return reprecificar(compra, aPartirDe, valor, (numero) => numero >= aPartirDe);
}

/**
 * O valor novo vale só para a parcela `numero` (REEN-03 AC 2): no reenvio de um
 * mês, o de cada mês seguinte é o que a planilha daquele mês trouxe. O total da
 * compra segue as parcelas, como em `reprecificarAPartirDe`.
 */
export function reprecificarSoAParcela(
  compra: CompraParaReprecificar,
  numero: number,
  valor: Cents,
): Result<Reprecificacao, DomainError> {
  return reprecificar(compra, numero, valor, (outro) => outro === numero);
}

function reprecificar(
  compra: CompraParaReprecificar,
  numero: number,
  valor: Cents,
  muda: (numero: number) => boolean,
): Result<Reprecificacao, DomainError> {
  if (!compra.parcelas.some((parcela) => parcela.numero === numero)) {
    return err({ code: "PARCELA_INICIAL_INVALIDA", detalhes: { aPartirDe: numero } });
  }
  const parcelas = compra.parcelas
    .filter((parcela) => muda(parcela.numero))
    .map((parcela) => ({ numero: parcela.numero, valor }));
  let valorTotal = compra.valorAmortizadoAnterior;
  for (const parcela of compra.parcelas) {
    valorTotal = somar(valorTotal, muda(parcela.numero) ? valor : parcela.valor);
  }
  return ok({ parcelas, valorTotal });
}
