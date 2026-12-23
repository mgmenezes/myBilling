import { beforeEach, describe, expect, it, vi } from "vitest";
import { criarCompraParcelada } from "@/application/compras/criar-compra-parcelada/handler";
import {
  criarFakes,
  type EstadoEmMemoria,
  type Fakes,
  FakeTransacao,
} from "@/application/ports/fakes";
import type { Cents, Competencia, Lancamento, MeioPagamento } from "@/domain";
import { type EntradaEditarLancamento, editarLancamento } from "./handler";

/**
 * Derivado de EDL-01 (ACs 1 a 12) e dos Edge Cases. As compras A e B são 4x de
 * R$ 10,00, de dezembro de 2026 a março de 2027 (AD-009). No fake elas viram
 * `compra-1` e `compra-2`, e a parcela `n` é `compra-1#n`.
 */

const USUARIO = "11111111-1111-4111-8111-111111111111";
const OUTRA_PESSOA = "11111111-1111-4111-8111-222222222222";
const CARTAO = "22222222-2222-4222-8222-222222222222";
const OUTRO_CARTAO = "22222222-2222-4222-8222-333333333333";
const CARTAO_ARQUIVADO = "22222222-2222-4222-8222-444444444444";
const CONTA = "22222222-2222-4222-8222-555555555555";
const CATEGORIA = "33333333-3333-4333-8333-333333333333";
const CATEGORIA_ARQUIVADA = "33333333-3333-4333-8333-444444444444";
const PAGO_EM = "2026-12-20";

let fakes: Fakes;

const cartao = (id: string, nome: string, arquivadoEm: string | null = null): MeioPagamento => ({
  id,
  nome,
  tipo: "CARTAO_CREDITO",
  arquivadoEm,
  diaFechamento: 25,
  diaVencimento: 5,
  fechamentoVaiParaFaturaSeguinte: true,
});

async function criarCompra(descricao: string, chave: string): Promise<void> {
  const criada = await criarCompraParcelada(fakes, {
    idempotencyKey: chave,
    descricao,
    modo: "VALOR_PARCELA",
    valorCentavos: 1000,
    qtdParcelas: 4,
    parcelaInicial: 1,
    competenciaInicial: "2026-12",
    politicaResiduo: "PRIMEIRAS",
    categoriaId: null,
    usuarioId: USUARIO,
    meioPagamentoId: CARTAO,
    dataEvento: "2026-12-05",
  });
  expect(criada.ok).toBe(true);
}

async function criarAvulso(campos: Partial<Lancamento> = {}): Promise<string> {
  const { id } = await fakes.movimentos.criarAvulso({
    natureza: "DESPESA",
    descricao: "Item A",
    competencia: "2027-01" as Competencia,
    dataEvento: "2027-01-10",
    valor: 2000 as Cents,
    pagoEm: null,
    categoriaId: null,
    usuarioId: USUARIO,
    meioPagamentoId: CONTA,
  });
  fakes.estado.movimentos.set(id, { ...lancamento(id), ...campos });
  return id;
}

function lancamento(id: string): Lancamento {
  const achado = fakes.estado.movimentos.get(id);
  if (achado === undefined) {
    throw new Error(`fixture sem o lançamento ${id}`);
  }
  return achado;
}

/** O que a janela manda sem ninguém mexer em nada, menos o informado. */
function entrada(id: string, mudancas: Partial<EntradaEditarLancamento>): EntradaEditarLancamento {
  const atual = lancamento(id);
  return {
    lancamentoId: id,
    descricao: atual.descricao,
    natureza: atual.natureza,
    valor: atual.valor,
    dataEvento: atual.dataEvento,
    categoriaId: atual.categoriaId,
    usuarioId: atual.usuarioId,
    meioPagamentoId: atual.meioPagamentoId,
    jaPago: atual.pagoEm !== null,
    ...mudancas,
  };
}

function editar(id: string, mudancas: Partial<EntradaEditarLancamento>) {
  return editarLancamento(new FakeTransacao(fakes), entrada(id, mudancas));
}

const fotografia = (estado: EstadoEmMemoria) =>
  structuredClone([...estado.movimentos.entries(), ...estado.compras.entries()]);

const parcelas = (compra: number) => [1, 2, 3, 4].map((n) => lancamento(`compra-${compra}#${n}`));

beforeEach(async () => {
  fakes = criarFakes();
  fakes.estado.meiosDePagamento.push(
    cartao(CARTAO, "Cartão Roxo"),
    cartao(OUTRO_CARTAO, "Cartão Preto"),
    cartao(CARTAO_ARQUIVADO, "Cartão Verde", "2026-11-01T12:00:00.000Z"),
    { id: CONTA, nome: "Conta A", tipo: "CONTA_CORRENTE", arquivadoEm: null },
  );
  fakes.estado.categorias.push(
    { id: CATEGORIA, nome: "Categoria Um", arquivadaEm: null, cor: null },
    {
      id: CATEGORIA_ARQUIVADA,
      nome: "Categoria Dois",
      arquivadaEm: "2026-11-01T12:00:00.000Z",
      cor: null,
    },
  );
  await criarCompra("Compra A", "0b7c4e2a-1d3f-4a5b-8c6d-7e8f9a0b1c2d");
  await criarCompra("Compra B", "0b7c4e2a-1d3f-4a5b-8c6d-7e8f9a0b1c2e");
});

describe("avulso (EDL-01 ACs 1, 2, 5 a 7)", () => {
  it("grava todos os campos só nele, e ele continua no mês, mesmo com data de outro", async () => {
    const id = await criarAvulso();
    const vizinho = await criarAvulso();
    const antes = { editado: lancamento(id), vizinho: lancamento(vizinho) };

    const resultado = await editar(id, {
      descricao: "Item B",
      natureza: "RECEITA",
      valor: 3000 as Cents,
      dataEvento: "2026-12-30",
      categoriaId: CATEGORIA,
      usuarioId: OUTRA_PESSOA,
      jaPago: true,
    });

    expect(resultado).toEqual({ ok: true, value: { mudou: true } });
    expect(lancamento(id)).toEqual({
      ...antes.editado,
      descricao: "Item B",
      natureza: "RECEITA",
      valor: 3000,
      dataEvento: "2026-12-30",
      categoriaId: CATEGORIA,
      usuarioId: OUTRA_PESSOA,
      pagoEm: "2026-12-30",
      competencia: "2027-01",
    });
    expect(lancamento(vizinho)).toEqual(antes.vizinho);
  });

  it("troca a conta por um cartão", async () => {
    const id = await criarAvulso();

    await editar(id, { meioPagamentoId: OUTRO_CARTAO });

    expect(lancamento(id).meioPagamentoId).toBe(OUTRO_CARTAO);
  });

  it("pago que continua pago mantém a data do pagamento", async () => {
    const id = await criarAvulso({ pagoEm: PAGO_EM });

    await editar(id, { descricao: "Item B", dataEvento: "2027-01-20" });

    expect(lancamento(id)).toMatchObject({ dataEvento: "2027-01-20", pagoEm: PAGO_EM });
  });

  it("só o valor mudou: grava e diz que mudou", async () => {
    const id = await criarAvulso();

    expect(await editar(id, { valor: 2001 as Cents })).toEqual({
      ok: true,
      value: { mudou: true },
    });
    expect(lancamento(id).valor).toBe(2001);
  });

  it("nada mudou: não grava e diz isso", async () => {
    const id = await criarAvulso();
    const gravarAvulso = vi.spyOn(fakes.movimentos, "editarAvulso");
    const gravarValor = vi.spyOn(fakes.movimentos, "confirmarValorReal");

    expect(await editar(id, {})).toEqual({ ok: true, value: { mudou: false } });
    expect(gravarAvulso).not.toHaveBeenCalled();
    expect(gravarValor).not.toHaveBeenCalled();
  });
});

describe("parcela (ACs 3 a 5)", () => {
  it("nome, cartão, categoria, pessoa e data vão a todas, pagas inclusive; o valor, só a ela", async () => {
    await fakes.movimentos.marcarPagamento("compra-1#1", PAGO_EM);
    const antes = { a: parcelas(1), b: parcelas(2) };
    const novos = {
      descricao: "Compra C",
      dataEvento: "2026-12-08",
      meioPagamentoId: OUTRO_CARTAO,
      categoriaId: CATEGORIA,
      usuarioId: OUTRA_PESSOA,
    };

    const resultado = await editar("compra-1#2", { ...novos, valor: 1234 as Cents });

    expect(resultado).toEqual({ ok: true, value: { mudou: true } });
    expect(parcelas(1)).toEqual(
      antes.a.map((p) => ({ ...p, ...novos, valor: p.numeroParcela === 2 ? 1234 : 1000 })),
    );
    expect(lancamento("compra-1#1").pagoEm).toBe(PAGO_EM);
    expect(parcelas(2)).toEqual(antes.b);
    expect(fakes.estado.compras.get("compra-1")?.valorTotal).toBe(4234);
  });

  it("natureza e pagamento da janela não mudam a parcela", async () => {
    const antes = parcelas(1);

    expect(await editar("compra-1#2", { natureza: "RECEITA", jaPago: true })).toEqual({
      ok: true,
      value: { mudou: false },
    });
    expect(parcelas(1)).toEqual(antes);
  });
});

describe("o que a outra pessoa mudou com a janela aberta (AC 15)", () => {
  it("campo que não veio fica como está no banco, inclusive o pagamento e a categoria", async () => {
    const id = await criarAvulso({ pagoEm: PAGO_EM, categoriaId: CATEGORIA });
    const antes = lancamento(id);

    const resultado = await editarLancamento(new FakeTransacao(fakes), {
      lancamentoId: id,
      descricao: "Item B",
    });

    expect(resultado).toEqual({ ok: true, value: { mudou: true } });
    expect(lancamento(id)).toEqual({ ...antes, descricao: "Item B" });
  });

  it("sem categoria é uma escolha, e não um campo que faltou", async () => {
    const id = await criarAvulso({ categoriaId: CATEGORIA });

    await editarLancamento(new FakeTransacao(fakes), { lancamentoId: id, categoriaId: null });

    expect(lancamento(id).categoriaId).toBeNull();
  });
});

describe("cartão e categoria arquivados (AC 9)", () => {
  it("os que já eram do lançamento servem", async () => {
    const id = await criarAvulso({
      meioPagamentoId: CARTAO_ARQUIVADO,
      categoriaId: CATEGORIA_ARQUIVADA,
    });

    expect(await editar(id, { descricao: "Item B" })).toEqual({
      ok: true,
      value: { mudou: true },
    });
    expect(lancamento(id)).toMatchObject({
      descricao: "Item B",
      meioPagamentoId: CARTAO_ARQUIVADO,
      categoriaId: CATEGORIA_ARQUIVADA,
    });
  });
});

describe("recusas, sem gravar nada (ACs 9 a 11)", () => {
  const INEXISTENTE = "99999999-9999-4999-8999-999999999999";

  it.each([
    ["cartão arquivado", { meioPagamentoId: CARTAO_ARQUIVADO }, "MEIO_PAGAMENTO_ARQUIVADO"],
    ["cartão inexistente", { meioPagamentoId: INEXISTENTE }, "MEIO_PAGAMENTO_NAO_ENCONTRADO"],
    ["categoria arquivada", { categoriaId: CATEGORIA_ARQUIVADA }, "CATEGORIA_NAO_ENCONTRADA"],
    ["categoria inexistente", { categoriaId: INEXISTENTE }, "CATEGORIA_NAO_ENCONTRADA"],
    ["entrada em cartão", { natureza: "RECEITA", meioPagamentoId: CARTAO }, "ENTRADA_EM_CARTAO"],
    ["valor zero", { valor: 0 as Cents }, "VALOR_NAO_POSITIVO"],
  ] as const)("%s", async (_, mudanca, code) => {
    const id = await criarAvulso();
    const antes = fotografia(fakes.estado);

    expect(await editar(id, { descricao: "Item B", ...mudanca })).toEqual({
      ok: false,
      error: { code },
    });
    expect(fotografia(fakes.estado)).toEqual(antes);
  });

  it.each([
    ["excluído", { canceladoEm: "2027-01-11T12:00:00.000Z" }, "LANCAMENTO_NAO_ENCONTRADO"],
    ["ocorrência de fixo", { origem: "RECORRENCIA", recorrenciaId: "r-1" }, "LANCAMENTO_DE_FIXO"],
  ] as const)("lançamento %s", async (_, campos, code) => {
    const id = await criarAvulso(campos);
    const antes = fotografia(fakes.estado);

    expect(await editar(id, { descricao: "Item B" })).toEqual({ ok: false, error: { code } });
    expect(fotografia(fakes.estado)).toEqual(antes);
  });

  it("lançamento que não existe", async () => {
    const id = await criarAvulso();

    expect(
      await editarLancamento(new FakeTransacao(fakes), {
        ...entrada(id, {}),
        lancamentoId: INEXISTENTE,
      }),
    ).toEqual({ ok: false, error: { code: "LANCAMENTO_NAO_ENCONTRADO" } });
  });
});
