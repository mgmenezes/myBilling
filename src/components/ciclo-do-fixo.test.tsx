import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { confirmarValorDaOcorrencia } from "@/app/actions/pagamentos";
import type { encerrarRecorrencia, registrarNovaVigencia } from "@/app/actions/recorrencias";
import type { OcorrenciaDoMes } from "./alcance-do-valor";
import { CicloDoFixo } from "./ciclo-do-fixo";

/**
 * Derivado de FIXO-03, FIXO-06 e FIXCOL-05 (ACs 1 a 3, 6 e 7).
 *
 * Os oito testes de "mudar valor" e "encerrar" de `lista-de-fixos.test.tsx`
 * (linhas 225 a 310) passam aqui com as mesmas assertions. O que eles protegem
 * é a exigência da competência nos dois controles: "mudou o valor" e "cancelei"
 * não significam nada sem o mês a partir do qual valem.
 *
 * O hospedeiro faz o que o painel fará: desmonta o controle quando ele conclui
 * ou cancela, e mostra o que aconteceu.
 */

afterEach(cleanup);

const registrarOk: typeof registrarNovaVigencia = vi.fn(async () => ({
  ok: true as const,
  data: null,
}));
const encerrarOk: typeof encerrarRecorrencia = vi.fn(async () => ({
  ok: true as const,
  data: null,
}));

const confirmarOk: typeof confirmarValorDaOcorrencia = vi.fn(async (_id, valorCentavos) => ({
  ok: true as const,
  data: { valorCentavos },
}));

function Hospedeiro({
  modo,
  ocorrencia,
  confirmar,
  registrar,
  encerrar,
  aoConcluir,
  aoCancelar,
}: {
  readonly modo: "valor" | "encerrar";
  readonly ocorrencia: OcorrenciaDoMes | null;
  readonly confirmar: typeof confirmarValorDaOcorrencia;
  readonly registrar: typeof registrarNovaVigencia;
  readonly encerrar: typeof encerrarRecorrencia;
  readonly aoConcluir: () => void;
  readonly aoCancelar: () => void;
}) {
  const [aberto, setAberto] = useState(true);
  if (!aberto) {
    return <p>Controle fechado</p>;
  }
  return (
    <CicloDoFixo
      modo={modo}
      recorrenciaId="rec-1"
      competencia="2026-09"
      rotuloDaCompetencia="Setembro de 2026"
      ocorrencia={ocorrencia}
      registrarVigencia={registrar}
      confirmarValor={confirmar}
      encerrar={encerrar}
      aoConcluir={() => {
        aoConcluir();
        setAberto(false);
      }}
      aoCancelar={() => {
        aoCancelar();
        setAberto(false);
      }}
    />
  );
}

function montar(
  modo: "valor" | "encerrar",
  acoes: {
    ocorrencia?: OcorrenciaDoMes;
    confirmar?: typeof confirmarValorDaOcorrencia;
    registrar?: typeof registrarNovaVigencia;
    encerrar?: typeof encerrarRecorrencia;
  } = {},
) {
  const aoConcluir = vi.fn();
  const aoCancelar = vi.fn();
  render(
    <Hospedeiro
      modo={modo}
      ocorrencia={acoes.ocorrencia ?? null}
      confirmar={acoes.confirmar ?? confirmarOk}
      registrar={acoes.registrar ?? registrarOk}
      encerrar={acoes.encerrar ?? encerrarOk}
      aoConcluir={aoConcluir}
      aoCancelar={aoCancelar}
    />,
  );
  return { usuario: userEvent.setup(), aoConcluir, aoCancelar };
}

describe("o título do controle", () => {
  it.each([
    ["valor", "Mudar o valor"],
    ["encerrar", "Encerrar"],
  ] as const)('no modo %s, o título é "%s"', (modo, titulo) => {
    montar(modo);

    expect(screen.getByRole("heading", { name: titulo })).toBeTruthy();
    expect(screen.getByRole("group", { name: titulo })).toBeTruthy();
  });
});

describe("mudar valor (FIXO-03; FIXCOL-05, ACs 1, 2, 6 e 7)", () => {
  it("pede a competência, pré-preenchida com o mês aberto", () => {
    montar("valor");

    const campo = screen.getByLabelText("Vale a partir de") as HTMLInputElement;
    expect(campo.value).toBe("2026-09");
    expect(screen.getByText(/Setembro de 2026/)).toBeTruthy();
  });

  it("envia o valor em centavos e a competência escolhida", async () => {
    const registrar = vi.fn(async () => ({ ok: true as const, data: null }));
    const { usuario } = montar("valor", { registrar: registrar as never });

    await usuario.type(screen.getByLabelText("Novo valor (R$)"), "240,00");
    await usuario.clear(screen.getByLabelText("Vale a partir de"));
    await usuario.type(screen.getByLabelText("Vale a partir de"), "2026-10");
    await usuario.click(screen.getByRole("button", { name: "Registrar" }));

    await waitFor(() => {
      expect(registrar).toHaveBeenCalledWith({
        recorrenciaId: "rec-1",
        vigenteDesde: "2026-10",
        valorCentavos: 24000,
      });
    });
  });

  it("gravar com sucesso conclui o controle", async () => {
    const { usuario, aoConcluir, aoCancelar } = montar("valor");

    await usuario.type(screen.getByLabelText("Novo valor (R$)"), "60,00");
    await usuario.click(screen.getByRole("button", { name: "Registrar" }));

    expect(await screen.findByText("Controle fechado")).toBeTruthy();
    expect(aoConcluir).toHaveBeenCalledTimes(1);
    expect(aoCancelar).not.toHaveBeenCalled();
  });

  it("texto que não é valor reprova antes de sair do navegador", async () => {
    const registrar = vi.fn();
    const { usuario, aoConcluir } = montar("valor", { registrar: registrar as never });

    await usuario.type(screen.getByLabelText("Novo valor (R$)"), "abc");
    await usuario.click(screen.getByRole("button", { name: "Registrar" }));

    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(registrar).not.toHaveBeenCalled();
    expect(aoConcluir).not.toHaveBeenCalled();
  });

  it("recusa do servidor aparece em alerta, e o controle continua aberto", async () => {
    const registrar = vi.fn(async () => ({
      ok: false as const,
      erro: { code: "RECORRENCIA_NAO_ENCONTRADA", mensagem: "Esse gasto fixo não existe mais." },
    }));
    const { usuario, aoConcluir } = montar("valor", { registrar: registrar as never });

    await usuario.type(screen.getByLabelText("Novo valor (R$)"), "60,00");
    await usuario.click(screen.getByRole("button", { name: "Registrar" }));

    expect(await screen.findByRole("alert")).toHaveProperty(
      "textContent",
      expect.stringContaining("não existe mais"),
    );
    expect(screen.getByLabelText("Novo valor (R$)")).toBeTruthy();
    expect(aoConcluir).not.toHaveBeenCalled();
  });

  it("cancelar fecha sem gravar", async () => {
    const registrar = vi.fn();
    const { usuario, aoCancelar } = montar("valor", { registrar: registrar as never });

    await usuario.click(screen.getByRole("button", { name: "Cancelar" }));

    expect(screen.queryByLabelText("Novo valor (R$)")).toBeNull();
    expect(registrar).not.toHaveBeenCalled();
    expect(aoCancelar).toHaveBeenCalledTimes(1);
  });
});

describe("encerrar (FIXO-06; FIXCOL-05, ACs 3, 6 e 7)", () => {
  it("avisa o que vai acontecer antes de confirmar", () => {
    montar("encerrar");

    expect(screen.getByText(/ainda não pagas deste mês em diante somem/)).toBeTruthy();
    expect(screen.getByText(/As já pagas ficam/)).toBeTruthy();
  });

  it("vem pré-preenchido com o mês aberto", () => {
    montar("encerrar");

    const campo = screen.getByLabelText("Encerrar a partir de") as HTMLInputElement;
    expect(campo.value).toBe("2026-09");
  });

  it("exige a competência a partir da qual encerra", async () => {
    const encerrar = vi.fn(async () => ({ ok: true as const, data: null }));
    const { usuario } = montar("encerrar", { encerrar: encerrar as never });

    await usuario.clear(screen.getByLabelText("Encerrar a partir de"));
    await usuario.type(screen.getByLabelText("Encerrar a partir de"), "2026-11");
    await usuario.click(screen.getByRole("button", { name: "Encerrar mesmo assim" }));

    await waitFor(() => {
      expect(encerrar).toHaveBeenCalledWith({ recorrenciaId: "rec-1", aPartirDe: "2026-11" });
    });
  });

  it("encerrar com sucesso conclui o controle", async () => {
    const { usuario, aoConcluir } = montar("encerrar");

    await usuario.click(screen.getByRole("button", { name: "Encerrar mesmo assim" }));

    expect(await screen.findByText("Controle fechado")).toBeTruthy();
    expect(aoConcluir).toHaveBeenCalledTimes(1);
  });

  it("o botão de confirmação é diferente do que abriu, para não encerrar por inércia", () => {
    montar("encerrar");

    expect(screen.getByRole("button", { name: "Encerrar mesmo assim" })).toBeTruthy();
  });

  it("erro do servidor aparece em alerta", async () => {
    const encerrar = vi.fn(async () => ({
      ok: false as const,
      erro: { code: "RECORRENCIA_NAO_ENCONTRADA", mensagem: "Esse gasto fixo não existe mais." },
    }));
    const { usuario, aoConcluir } = montar("encerrar", { encerrar: encerrar as never });

    await usuario.click(screen.getByRole("button", { name: "Encerrar mesmo assim" }));

    expect(await screen.findByRole("alert")).toHaveProperty(
      "textContent",
      expect.stringContaining("não existe mais"),
    );
    expect(aoConcluir).not.toHaveBeenCalled();
  });

  it("cancelar fecha sem encerrar", async () => {
    const encerrar = vi.fn();
    const { usuario, aoCancelar } = montar("encerrar", { encerrar: encerrar as never });

    await usuario.click(screen.getByRole("button", { name: "Cancelar" }));

    expect(screen.queryByLabelText("Encerrar a partir de")).toBeNull();
    expect(encerrar).not.toHaveBeenCalled();
    expect(aoCancelar).toHaveBeenCalledTimes(1);
  });
});

/** AVF-01: com ocorrência no mês aberto, "Mudar o valor" pergunta o alcance. */
describe("só neste mês ou daqui em diante (AVF-01)", () => {
  const LIVRE: OcorrenciaDoMes = { id: "oc-1", protegida: false };
  const PROTEGIDA: OcorrenciaDoMes = { id: "oc-1", protegida: true };
  const soNoMes = () => screen.getByRole("radio", { name: "Só em Setembro de 2026" });
  const emDiante = () => screen.getByRole("radio", { name: "Daqui em diante" });
  const digitar = (usuario: ReturnType<typeof userEvent.setup>) =>
    usuario.type(screen.getByLabelText("Novo valor (R$)"), "240,00");
  const enviar = (usuario: ReturnType<typeof userEvent.setup>) =>
    usuario.click(screen.getByRole("button", { name: "Registrar" }));

  function comOcorrencia(ocorrencia: OcorrenciaDoMes) {
    const registrar = vi.fn(async () => ({ ok: true as const, data: null }));
    const confirmar = vi.fn(async (_id: string, valorCentavos: number) => ({
      ok: true as const,
      data: { valorCentavos },
    }));
    return { registrar, confirmar, ...montar("valor", { ocorrencia, registrar, confirmar }) };
  }

  it("pergunta, sem opção marcada e sem o campo do mês (AC 1)", () => {
    comOcorrencia(LIVRE);

    expect(screen.getByRole("group", { name: "Esse valor vale para quando?" })).toBeTruthy();
    expect((soNoMes() as HTMLInputElement).checked).toBe(false);
    expect((emDiante() as HTMLInputElement).checked).toBe(false);
    expect(screen.queryByLabelText("Vale a partir de")).toBeNull();
  });

  it("sem responder, nada é gravado, e o alerta pede a escolha (AC 2)", async () => {
    const { usuario, registrar, confirmar, aoConcluir } = comOcorrencia(LIVRE);

    await digitar(usuario);
    await enviar(usuario);

    expect(screen.getByRole("alert").textContent).toBe(
      "Escolha se o valor vale só em Setembro de 2026 ou daqui em diante.",
    );
    expect(registrar).not.toHaveBeenCalled();
    expect(confirmar).not.toHaveBeenCalled();
    expect(aoConcluir).not.toHaveBeenCalled();
  });

  it("só neste mês grava na ocorrência e não registra vigência (AC 3)", async () => {
    const { usuario, registrar, confirmar, aoConcluir } = comOcorrencia(LIVRE);

    await digitar(usuario);
    await usuario.click(soNoMes());
    await enviar(usuario);

    await waitFor(() => expect(aoConcluir).toHaveBeenCalledTimes(1));
    expect(confirmar.mock.calls).toEqual([["oc-1", 24000]]);
    expect(registrar).not.toHaveBeenCalled();
  });

  it("daqui em diante mostra o mês, preenchido com o aberto, e registra só a vigência (AC 4)", async () => {
    const { usuario, registrar, confirmar, aoConcluir } = comOcorrencia(LIVRE);

    await digitar(usuario);
    await usuario.click(emDiante());
    expect((screen.getByLabelText("Vale a partir de") as HTMLInputElement).value).toBe("2026-09");
    await enviar(usuario);

    await waitFor(() => expect(aoConcluir).toHaveBeenCalledTimes(1));
    expect(registrar).toHaveBeenCalledWith({
      recorrenciaId: "rec-1",
      vigenteDesde: "2026-09",
      valorCentavos: 24000,
    });
    expect(confirmar).not.toHaveBeenCalled();
  });

  it("daqui em diante, com o mês pago ou acertado, grava também no mês (AC 5)", async () => {
    const { usuario, registrar, confirmar, aoConcluir } = comOcorrencia(PROTEGIDA);

    await digitar(usuario);
    await usuario.click(emDiante());
    await enviar(usuario);

    await waitFor(() => expect(aoConcluir).toHaveBeenCalledTimes(1));
    expect(registrar).toHaveBeenCalledTimes(1);
    expect(confirmar.mock.calls).toEqual([["oc-1", 24000]]);
  });

  it("daqui em diante a partir de outro mês não mexe no mês pago ou acertado (AC 5)", async () => {
    const { usuario, registrar, confirmar, aoConcluir } = comOcorrencia(PROTEGIDA);

    await digitar(usuario);
    await usuario.click(emDiante());
    await usuario.clear(screen.getByLabelText("Vale a partir de"));
    await usuario.type(screen.getByLabelText("Vale a partir de"), "2026-10");
    await enviar(usuario);

    await waitFor(() => expect(aoConcluir).toHaveBeenCalledTimes(1));
    expect(registrar).toHaveBeenCalledTimes(1);
    expect(confirmar).not.toHaveBeenCalled();
  });

  it("a recusa do acerto do mês aparece em alerta, e o controle continua aberto", async () => {
    const confirmar = vi.fn(async () => ({
      ok: false as const,
      erro: { code: "LANCAMENTO_NAO_ENCONTRADO", mensagem: "Esse lançamento não existe mais." },
    }));
    const { usuario, aoConcluir } = montar("valor", {
      ocorrencia: LIVRE,
      confirmar: confirmar as never,
    });

    await digitar(usuario);
    await usuario.click(soNoMes());
    await enviar(usuario);

    expect((await screen.findByRole("alert")).textContent).toContain("não existe mais");
    expect((screen.getByLabelText("Novo valor (R$)") as HTMLInputElement).value).toBe("240,00");
    expect((soNoMes() as HTMLInputElement).checked).toBe(true);
    expect(aoConcluir).not.toHaveBeenCalled();
  });

  it("encerrar não pergunta", () => {
    montar("encerrar", { ocorrencia: LIVRE });

    expect(screen.queryByRole("radio")).toBeNull();
    expect(screen.getByLabelText("Encerrar a partir de")).toBeTruthy();
  });
});
