import type { Cents } from "../shared/money";
import type { Natureza as NaturezaDeLancamento } from "../tipos";
import { normalizarNome } from "./celula";
import type { Natureza } from "./planejar-importacao";

/** Avulso não cancelado do mês reenviado. */
export interface AvulsoGravado {
  readonly id: string;
  readonly natureza: NaturezaDeLancamento;
  readonly descricao: string;
  readonly meioPagamentoId: string;
  readonly valor: Cents;
  readonly paga: boolean;
  /** `false`: lançado à mão. Nunca sai nem muda num reenvio (REEN-05). */
  readonly daPlanilha: boolean;
}

export interface LinhaDeAvulso {
  readonly nome: string;
  readonly natureza: Natureza;
  readonly valor: Cents;
  readonly meioPagamentoId: string;
}

export type DestinoDeAvulso<L extends LinhaDeAvulso = LinhaDeAvulso> =
  | { readonly tipo: "SEM_MUDANCA"; readonly linha: L }
  | { readonly tipo: "JA_LANCADO_A_MAO"; readonly linha: L }
  | { readonly tipo: "VALOR_NOVO"; readonly linha: L; readonly avulso: AvulsoGravado }
  | { readonly tipo: "NOVO"; readonly linha: L };

export interface AvulsosReconhecidos<L extends LinhaDeAvulso = LinhaDeAvulso> {
  /** Um por linha, na ordem recebida. */
  readonly destinos: ReadonlyArray<DestinoDeAvulso<L>>;
  readonly semLinha: ReadonlyArray<AvulsoGravado>;
}

/**
 * Compara as linhas da aba com os avulsos do mês, em três passadas (REEN-04
 * AC 1 a 4): igual e vindo de planilha; igual e feito à mão; mesmo nome e meio,
 * vindo de planilha, com outro valor. O que sobra é novo.
 *
 * As passadas percorrem **todas** as linhas antes da seguinte. Linha a linha,
 * um gasto novo de mesmo nome tomaria o avulso que é igual a outra linha, e a
 * conferência mostraria duas mudanças onde só entrou uma compra.
 */
export function reconhecerAvulsos<L extends LinhaDeAvulso>(
  linhas: ReadonlyArray<L>,
  gravados: ReadonlyArray<AvulsoGravado>,
): AvulsosReconhecidos<L> {
  const livres = new Set(gravados);
  const destinos = new Map<L, DestinoDeAvulso<L>>();

  const passada = (
    aceita: (linha: L, avulso: AvulsoGravado) => boolean,
    destino: (linha: L, avulso: AvulsoGravado) => DestinoDeAvulso<L>,
  ): void => {
    for (const linha of linhas) {
      if (destinos.has(linha)) {
        continue;
      }
      const chave = normalizarNome(linha.nome);
      const par = [...livres].find(
        (avulso) =>
          avulso.natureza === linha.natureza &&
          avulso.meioPagamentoId === linha.meioPagamentoId &&
          normalizarNome(avulso.descricao) === chave &&
          aceita(linha, avulso),
      );
      if (par !== undefined) {
        livres.delete(par);
        destinos.set(linha, destino(linha, par));
      }
    }
  };

  passada(
    (linha, avulso) => avulso.daPlanilha && avulso.valor === linha.valor,
    (linha) => ({ tipo: "SEM_MUDANCA", linha }),
  );
  passada(
    (linha, avulso) => !avulso.daPlanilha && avulso.valor === linha.valor,
    (linha) => ({ tipo: "JA_LANCADO_A_MAO", linha }),
  );
  passada(
    (_, avulso) => avulso.daPlanilha,
    (linha, avulso) => ({ tipo: "VALOR_NOVO", linha, avulso }),
  );

  return {
    destinos: linhas.map((linha) => destinos.get(linha) ?? { tipo: "NOVO", linha }),
    semLinha: [...livres],
  };
}
