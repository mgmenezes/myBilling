import { describe } from "vitest";
import { CONTA, criarCenario, PESSOA_A, ROXO } from "@/application/importacao/testing/cenario";
import { contratoDoReenvio } from "./reenvio.contrato";

describe("contrato do reenvio no fake", () => {
  contratoDoReenvio(async () => ({
    repos: criarCenario(),
    usuarioId: PESSOA_A,
    contaId: CONTA,
    cartaoId: ROXO,
  }));
});
