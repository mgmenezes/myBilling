import type { Competencia } from "@/domain";

/**
 * "Vencido" em Todo mês: a ocorrência do mês aberto que não foi paga, quando
 * esse mês já passou (FTM-03, AC 4).
 *
 * É a regra de Lançamentos (`situacaoDe`, VENC-01) aplicada à linha do fixo. O
 * mês corrente e os que ainda vêm não vencem, e o fixo sem ocorrência no mês
 * não tem o que vencer. A comparação é textual, entre `'YYYY-MM'` (AD-002).
 */
export function fixoVencido(
  ocorrencia: { readonly ocorrenciaId: string | null; readonly pago: boolean },
  mesAberto: Competencia,
  mesCorrente: Competencia,
): boolean {
  return ocorrencia.ocorrenciaId !== null && !ocorrencia.pago && mesAberto < mesCorrente;
}
