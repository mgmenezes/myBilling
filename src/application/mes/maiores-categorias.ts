/**
 * As maiores categorias do mês e o que sobra delas (CCG-01).
 *
 * No celular a Visão geral mostra só as primeiras, e o resto vira uma linha:
 * quantas ficaram de fora, quanto somam e que parte do mês são. A lista chega
 * **já ordenada** do maior para o menor; aqui só se corta e se soma.
 */

/** Quantas categorias o celular mostra antes de "Ver as outras". */
export const MAIORES_NO_CELULAR = 5;

interface Fatia {
  /** Centavos. */
  readonly valor: number;
  /** Centésimos de ponto percentual: 2183 é 21,83%. */
  readonly percentual: number;
}

export interface OutrasCategorias {
  readonly quantidade: number;
  /** Centavos. */
  readonly valor: number;
  /** Centésimos de ponto percentual. */
  readonly percentual: number;
}

export interface CategoriasDoCelular<T> {
  readonly maiores: ReadonlyArray<T>;
  /** `null` quando todas cabem entre as maiores. */
  readonly outras: OutrasCategorias | null;
}

export function maioresCategorias<T extends Fatia>(
  ordenadas: ReadonlyArray<T>,
  limite: number = MAIORES_NO_CELULAR,
): CategoriasDoCelular<T> {
  const maiores = ordenadas.slice(0, limite);
  const demais = ordenadas.slice(limite);
  if (demais.length === 0) {
    return { maiores, outras: null };
  }
  return {
    maiores,
    outras: {
      quantidade: demais.length,
      valor: demais.reduce((soma, fatia) => soma + fatia.valor, 0),
      percentual: demais.reduce((soma, fatia) => soma + fatia.percentual, 0),
    },
  };
}
