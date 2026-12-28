import { type Ref, useId } from "react";

/**
 * A pergunta que toda mudança de valor de um fixo faz: só neste mês, ou daqui
 * em diante? (AVF-01)
 *
 * **Nenhuma opção vem marcada.** As duas são comuns, e a errada grava em
 * silêncio: um acerto de janeiro viraria o valor do ano, ou um reajuste
 * sumiria em fevereiro. Quem registra responde.
 */

export type Alcance = "MES" | "EM_DIANTE";

/** A ocorrência do mês aberto: é nela que o valor de um mês só é gravado. */
export interface OcorrenciaDoMes {
  readonly id: string;
  /**
   * Paga ou já acertada. Uma vigência nova não passa por cima dela, e "daqui
   * em diante" a partir deste mês precisa gravar também aqui (AVF-01, AC 5).
   */
  readonly protegida: boolean;
}

/** O valor vai para a ocorrência do mês aberto, além da vigência ou no lugar dela? */
export function gravaNoMes(
  ocorrencia: OcorrenciaDoMes,
  alcance: Alcance,
  vigenteDesde: string,
  competencia: string,
): boolean {
  return alcance === "MES" || (ocorrencia.protegida && vigenteDesde === competencia);
}

export function mensagemSemAlcance(rotuloDaCompetencia: string): string {
  return `Escolha se o valor vale só em ${rotuloDaCompetencia} ou daqui em diante.`;
}

export function AlcanceDoValor({
  alcance,
  aoEscolher,
  rotuloDaCompetencia,
  ref,
}: {
  readonly alcance: Alcance | null;
  readonly aoEscolher: (alcance: Alcance) => void;
  /** "Janeiro de 2027". */
  readonly rotuloDaCompetencia: string;
  readonly ref?: Ref<HTMLFieldSetElement>;
}) {
  const id = useId();
  const opcoes = [
    ["MES", `Só em ${rotuloDaCompetencia}`, "Os outros meses continuam como estão."],
    ["EM_DIANTE", "Daqui em diante", "Passa a ser o valor do fixo, a partir do mês escolhido."],
  ] as const;

  return (
    <fieldset ref={ref} className="flex flex-col gap-1">
      <legend className="text-[14px] font-medium text-ink">Esse valor vale para quando?</legend>
      {opcoes.map(([opcao, rotulo, apoio]) => (
        <label
          key={opcao}
          className="flex min-h-11 cursor-pointer items-start gap-2 py-1.5 text-[15px] text-ink"
        >
          <input
            type="radio"
            name={`${id}-alcance`}
            className="mt-1"
            checked={alcance === opcao}
            onChange={() => aoEscolher(opcao)}
            aria-describedby={`${id}-${opcao}`}
            aria-label={rotulo}
          />
          <span className="flex flex-col">
            {rotulo}
            <span id={`${id}-${opcao}`} className="text-[13px] text-ink-muted">
              {apoio}
            </span>
          </span>
        </label>
      ))}
    </fieldset>
  );
}
