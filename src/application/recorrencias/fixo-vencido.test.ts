import { describe, expect, it } from "vitest";
import type { Competencia } from "@/domain";
import { fixoVencido } from "./fixo-vencido";

const FEVEREIRO = "2026-02" as Competencia;
const MARCO = "2026-03" as Competencia;
const ABRIL = "2026-04" as Competencia;

const NAO_PAGA = { ocorrenciaId: "o1", pago: false };

describe("fixoVencido (FTM-03, AC 4)", () => {
  it("a ocorrência não paga de um mês que já passou está vencida", () => {
    expect(fixoVencido(NAO_PAGA, FEVEREIRO, MARCO)).toBe(true);
  });

  it("no mês corrente ela ainda não venceu", () => {
    expect(fixoVencido(NAO_PAGA, MARCO, MARCO)).toBe(false);
  });

  it("num mês que ainda vem ela não venceu", () => {
    expect(fixoVencido(NAO_PAGA, ABRIL, MARCO)).toBe(false);
  });

  it("a virada do ano compara o ano antes do mês", () => {
    expect(fixoVencido(NAO_PAGA, "2025-12" as Competencia, "2026-01" as Competencia)).toBe(true);
    expect(fixoVencido(NAO_PAGA, "2026-01" as Competencia, "2025-12" as Competencia)).toBe(false);
  });

  it("paga, não está vencida, nem em mês que passou", () => {
    expect(fixoVencido({ ocorrenciaId: "o1", pago: true }, FEVEREIRO, MARCO)).toBe(false);
  });

  it("sem ocorrência no mês, não há o que vencer", () => {
    expect(fixoVencido({ ocorrenciaId: null, pago: false }, FEVEREIRO, MARCO)).toBe(false);
  });
});
