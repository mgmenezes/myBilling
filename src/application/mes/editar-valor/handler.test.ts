import { beforeEach, describe, expect, it } from "vitest";
import { criarCompraParcelada } from "@/application/compras/criar-compra-parcelada/handler";
import { excluirCompraDestaEmDiante } from "@/application/compras/excluir-desta-em-diante/handler";
import { criarFakes, type Fakes } from "@/application/ports/fakes";
import type { Cents, Competencia, Lancamento } from "@/domain";
import { editarValor } from "./handler";

/**
 * Derivado de EDV-01 (ACs 1 a 7) e dos Edge Cases. A compra A é 4x de
 * R$ 10,00, de dezembro de 2026 a março de 2027 (AD-009); no fake ela vira
 * `compra-1`, e a parcela `n` é `compra-1#n`.
 */

const USUARIO = "11111111-1111-4111-8111-111111111111";
const CARTAO = "22222222-2222-4222-8222-222222222222";
const NOVO = 1234 as Cents;

let fakes: Fakes;

async function criarCompra(parcelaInicial: number, chave: string): Promise<void> {
  const criada = await criarCompraParcelada(fakes, {
    idempotencyKey: chave,
    descricao: "Compra A",
    modo: "VALOR_PARCELA",
    valorCentavos: 1000,
    qtdParcelas: 4,
    parcelaInicial,
    competenciaInicial: "2026-12",
    politicaResiduo: "PRIMEIRAS",
    categoriaId: null,
    usuarioId: USUARIO,
    meioPagamentoId: CARTAO,
    dataEvento: "2026-12-05",
  });
  expect(criada.ok).toBe(true);
}

beforeEach(async () => {
  fakes = criarFakes();
  fakes.estado.meiosDePagamento.push({
    id: CARTAO,
    nome: "Cartão Roxo",
    tipo: "CARTAO_CREDITO",
    arquivadoEm: null,
    diaFechamento: 25,
    diaVencimento: 5,
    fechamentoVaiParaFaturaSeguinte: true,
  });
  await criarCompra(1, "0b7c4e2a-1d3f-4a5b-8c6d-7e8f9a0b1c2d");
});

async function criarAvulso(campos: Partial<Lancamento> = {}): Promise<string> {
  const criado = await fakes.movimentos.criarAvulso({
    natureza: "DESPESA",
    descricao: "Item A",
    competencia: "2027-01" as Competencia,
    dataEvento: "2027-01-10",
    valor: 2000 as Cents,
    pagoEm: null,
    categoriaId: null,
    usuarioId: USUARIO,
    meioPagamentoId: CARTAO,
    ...campos,
  });
  return criado.id;
}

function movimento(id: string): Lancamento {
  const achado = fakes.estado.movimentos.get(id);
  if (achado === undefined) {
    throw new Error(`sem movimento ${id}`);
  }
  return achado;
}

function fotografia() {
  return structuredClone({
    movimentos: [...fakes.estado.movimentos],
    compras: [...fakes.estado.compras],
  });
}

const parcela = (numero: number) => `compra-1#${numero}`;
const valores = () => [1, 2, 3, 4].map((numero) => movimento(parcela(numero)).valor);
const total = () => fakes.estado.compras.get("compra-1")?.valorTotal;

describe("editar o valor de um avulso (EDV-01)", () => {
  it.each(["DESPESA", "RECEITA"] as const)("%s: muda só o valor dele (AC 1)", async (natureza) => {
    const id = await criarAvulso({ natureza });
    const outro = await criarAvulso({ natureza });
    const antes = movimento(id);

    const resultado = await editarValor(fakes, { lancamentoId: id, valor: NOVO });

    expect(resultado.ok).toBe(true);
    expect(movimento(id)).toEqual({ ...antes, valor: 1234 });
    expect(movimento(outro).valor).toBe(2000);
  });

  it("pago, continua pago na mesma data (AC 4)", async () => {
    const id = await criarAvulso({ pagoEm: "2027-01-10" });

    await editarValor(fakes, { lancamentoId: id, valor: NOVO });

    expect(movimento(id)).toMatchObject({ valor: 1234, pagoEm: "2027-01-10" });
  });
});

describe("editar o valor de uma parcela (EDV-01)", () => {
  it("muda só a parcela, e o total da compra acompanha (ACs 2 e 3)", async () => {
    const resultado = await editarValor(fakes, { lancamentoId: parcela(2), valor: NOVO });

    expect(resultado.ok).toBe(true);
    expect(valores()).toEqual([1000, 1234, 1000, 1000]);
    expect(total()).toBe(4234);
  });

  it("paga, continua paga na mesma data (AC 4)", async () => {
    await fakes.movimentos.marcarPagamento(parcela(2), "2027-01-05");
    /* A compra guarda uma cópia das parcelas; no banco há uma linha só. */
    const compra = fakes.estado.compras.get("compra-1");
    if (compra === undefined) {
      throw new Error("sem a compra-1");
    }
    fakes.estado.compras.set("compra-1", {
      ...compra,
      parcelas: compra.parcelas.map((p) => movimento(p.id)),
    });

    await editarValor(fakes, { lancamentoId: parcela(2), valor: NOVO });

    expect(movimento(parcela(2))).toMatchObject({ valor: 1234, pagoEm: "2027-01-05" });
  });

  it("parcela excluída fica fora do total (Edge Case)", async () => {
    await excluirCompraDestaEmDiante(fakes, {
      lancamentoId: parcela(3),
      agora: "2027-01-15T13:00:00.000Z",
    });

    await editarValor(fakes, { lancamentoId: parcela(2), valor: NOVO });

    expect(total()).toBe(2234);
    expect(movimento(parcela(3))).toMatchObject({ valor: 1000 });
    expect(movimento(parcela(3)).canceladoEm).not.toBeNull();
  });

  it("parcela anterior excluída também fica fora do total (Edge Case)", async () => {
    await fakes.compras.excluirParcelas("compra-1", [1], 3000 as Cents, "2027-01-15T13:00:00.000Z");

    await editarValor(fakes, { lancamentoId: parcela(2), valor: NOVO });

    expect(total()).toBe(3234);
  });

  it("compra em andamento mantém o amortizado anterior no total (Edge Case)", async () => {
    await criarCompra(3, "1c8d5f3b-2e4a-4b6c-9d7e-8f9a0b1c2d3e");
    const terceira = [...fakes.estado.movimentos.values()].find(
      (m) => m.compraId === "compra-2" && m.numeroParcela === 3,
    );

    await editarValor(fakes, { lancamentoId: terceira?.id ?? "", valor: NOVO });

    expect(fakes.estado.compras.get("compra-2")).toMatchObject({
      valorAmortizadoAnterior: 2000,
      valorTotal: 4234,
    });
  });
});

describe("recusas, sem gravar nada (EDV-01)", () => {
  async function recusado(lancamentoId: string, valor: Cents): Promise<string> {
    const antes = fotografia();
    const resultado = await editarValor(fakes, { lancamentoId, valor });
    expect(fotografia()).toEqual(antes);
    return resultado.ok ? "gravou" : resultado.error.code;
  }

  it.each([0, -1])("valor %i (AC 5)", async (valor) => {
    expect(await recusado(parcela(2), valor as Cents)).toBe("VALOR_NAO_POSITIVO");
  });

  it("aceita 1 centavo, o menor valor (AC 5)", async () => {
    expect((await editarValor(fakes, { lancamentoId: parcela(2), valor: 1 as Cents })).ok).toBe(
      true,
    );
    expect(movimento(parcela(2)).valor).toBe(1);
  });

  it("id inexistente (AC 6)", async () => {
    expect(await recusado("nao-existe", NOVO)).toBe("LANCAMENTO_NAO_ENCONTRADO");
  });

  it("avulso excluído (AC 6)", async () => {
    const id = await criarAvulso();
    await fakes.movimentos.cancelar(id, "2027-01-15T13:00:00.000Z");

    expect(await recusado(id, NOVO)).toBe("LANCAMENTO_NAO_ENCONTRADO");
  });

  it("parcela excluída (AC 6)", async () => {
    await excluirCompraDestaEmDiante(fakes, {
      lancamentoId: parcela(3),
      agora: "2027-01-15T13:00:00.000Z",
    });

    expect(await recusado(parcela(3), NOVO)).toBe("LANCAMENTO_NAO_ENCONTRADO");
  });

  it("parcela que outra aba excluiu entre as duas leituras (AC 6)", async () => {
    const lida = movimento(parcela(3));
    await excluirCompraDestaEmDiante(fakes, {
      lancamentoId: parcela(3),
      agora: "2027-01-15T13:00:00.000Z",
    });
    fakes.movimentos.buscarPorId = async () => lida;

    expect(await recusado(parcela(3), NOVO)).toBe("LANCAMENTO_NAO_ENCONTRADO");
  });

  it("ocorrência de fixo (AC 7)", async () => {
    fakes.estado.movimentos.set("fixo", {
      ...movimento(parcela(1)),
      id: "fixo",
      origem: "RECORRENCIA",
      valorPrevisto: 1000 as Cents,
      compraId: null,
      numeroParcela: null,
      recorrenciaId: "rec-1",
    });

    expect(await recusado("fixo", NOVO)).toBe("LANCAMENTO_DE_FIXO");
  });

  it("parcela de compra que não existe é defeito, e lança", async () => {
    fakes.estado.compras.clear();

    await expect(editarValor(fakes, { lancamentoId: parcela(2), valor: NOVO })).rejects.toThrow(
      "que não existe",
    );
  });
});
