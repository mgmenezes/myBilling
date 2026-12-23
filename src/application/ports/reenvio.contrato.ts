import { beforeEach, describe, expect, it } from "vitest";
import { criarCompraParcelada } from "@/application/compras/criar-compra-parcelada/handler";
import { materializarRecorrencias } from "@/application/recorrencias/materializar/handler";
import type { Cents, Competencia } from "@/domain";
import type { RepositoriosDaImportacao } from "./repositories";

/**
 * O contrato das operações do reenvio, executado contra o fake
 * (`reenvio.fake.test.ts`) e contra Postgres real
 * (`reenvio.repository.integration.test.ts`). É a mesma asserção dos dois lados
 * que impede o fake de virar ficção.
 */

export interface AmbienteDoContrato {
  readonly repos: RepositoriosDaImportacao;
  readonly usuarioId: string;
  readonly contaId: string;
  readonly cartaoId: string;
}

const m = (texto: string) => texto as Competencia;
const cents = (valor: number) => valor as Cents;
const AGORA = "2026-12-23T12:00:00.000Z";
const SEM_DECISOES = { meios: new Map(), entradas: new Map() };

export function contratoDoReenvio(preparar: () => Promise<AmbienteDoContrato>): void {
  let ambiente: AmbienteDoContrato;
  let repos: RepositoriosDaImportacao;

  beforeEach(async () => {
    ambiente = await preparar();
    repos = ambiente.repos;
  });

  async function criarFixo(): Promise<string> {
    const { id } = await repos.recorrencias.criar({
      dados: {
        descricao: "Fixo A",
        natureza: "DESPESA",
        categoriaId: null,
        usuarioId: ambiente.usuarioId,
        meioPagamentoId: ambiente.contaId,
        competenciaInicio: m("2026-10"),
        competenciaFim: null,
        diaVencimento: 1,
      },
      valorInicial: cents(1000),
    });
    await materializarRecorrencias(repos, m("2026-10"), 1);
    return id;
  }

  async function criarCompra(parcelaInicial: number, competenciaInicial: string): Promise<string> {
    const criada = await criarCompraParcelada(repos, {
      idempotencyKey: crypto.randomUUID(),
      descricao: "Compra A",
      modo: "VALOR_PARCELA",
      valorCentavos: 1000,
      qtdParcelas: 5,
      parcelaInicial,
      competenciaInicial,
      politicaResiduo: "PRIMEIRAS",
      categoriaId: null,
      usuarioId: ambiente.usuarioId,
      meioPagamentoId: ambiente.cartaoId,
      dataEvento: `${competenciaInicial}-01`,
    });
    if (!criada.ok) {
      throw new Error(`fixture inválida: ${criada.error.code}`);
    }
    return criada.value.compraId;
  }

  const registro = (competencia: string, nomeArquivo = "Planilha.csv") => ({
    competencia: m(competencia),
    nomeArquivo,
    usuarioId: ambiente.usuarioId,
  });

  describe("compra de que todas as parcelas saem (REEN-03 AC 5)", () => {
    it("fica sem parcela vigente, com total zero", async () => {
      const compraId = await criarCompra(1, "2026-10");

      await repos.compras.excluirParcelas(compraId, [1, 2, 3, 4, 5], cents(0), AGORA);

      expect((await repos.compras.parcelasVigentes([compraId])).get(compraId)?.parcelas).toEqual(
        [],
      );
      expect((await repos.compras.buscarPorId(compraId))?.valorTotal).toBe(0);
    });
  });

  describe("ocorrência de fixo fora de um mês (REEN-02 AC 4 e 6)", () => {
    it("cancela só a do mês, e abrir o mês não a recria", async () => {
      const id = await criarFixo();

      await repos.movimentos.cancelarOcorrencia(id, m("2026-10"), AGORA);
      await materializarRecorrencias(repos, m("2026-10"), 1);

      expect(await repos.movimentos.listarPorCompetencia(m("2026-10"))).toEqual([]);
      expect(await repos.movimentos.listarPorCompetencia(m("2026-11"))).toHaveLength(1);
      expect(await repos.movimentos.ocorrenciasDoMes(m("2026-10"))).toEqual([
        expect.objectContaining({ recorrenciaId: id, canceladoEm: AGORA }),
      ]);
    });

    it("não cancela a paga", async () => {
      const id = await criarFixo();
      const [ocorrencia] = await repos.movimentos.ocorrenciasDoMes(m("2026-10"));
      await repos.movimentos.marcarPagamento(ocorrencia?.id ?? "", "2026-10-05");

      await repos.movimentos.cancelarOcorrencia(id, m("2026-10"), AGORA);

      expect(await repos.movimentos.listarPorCompetencia(m("2026-10"))).toEqual([
        expect.objectContaining({ pagoEm: "2026-10-05", canceladoEm: null }),
      ]);
    });

    it("volta com o valor informado, sem mudar o previsto nem o mês seguinte", async () => {
      const id = await criarFixo();
      await repos.movimentos.cancelarOcorrencia(id, m("2026-10"), AGORA);

      await repos.movimentos.reativarOcorrencia(id, m("2026-10"), cents(1300));

      expect(await repos.movimentos.listarPorCompetencia(m("2026-10"))).toEqual([
        expect.objectContaining({ valor: 1300, valorPrevisto: 1000, canceladoEm: null }),
      ]);
      expect(await repos.movimentos.listarPorCompetencia(m("2026-11"))).toEqual([
        expect.objectContaining({ valor: 1000 }),
      ]);
    });
  });

  describe("parcela anterior (REEN-03 AC 4 e 6)", () => {
    const anterior = (valorTotal: number) => ({
      numero: 2,
      competencia: m("2026-10"),
      dataEvento: "2026-10-01",
      valor: cents(1100),
      valorAmortizadoAnterior: cents(1100),
      valorTotal: cents(valorTotal),
    });

    it("acha só a compra que começa na competência", async () => {
      const id = await criarCompra(3, "2026-11");
      await criarCompra(2, "2026-10");

      expect(await repos.compras.comecamEm(m("2026-11"))).toEqual([
        {
          compraId: id,
          descricao: "Compra A",
          meioPagamentoId: ambiente.cartaoId,
          qtdParcelas: 5,
          parcelaInicial: 3,
          valor: 1000,
        },
      ]);
    });

    it("não acha a compra cuja parcela inicial foi cancelada", async () => {
      const id = await criarCompra(3, "2026-11");
      await repos.compras.excluirParcelas(id, [3, 4, 5], cents(2000), AGORA);

      expect(await repos.compras.comecamEm(m("2026-11"))).toEqual([]);
    });

    it("entra no razão e refaz parcela inicial, amortizado e total", async () => {
      const id = await criarCompra(3, "2026-11");

      await repos.compras.acrescentarParcelaAnterior(id, anterior(5200));

      const compra = await repos.compras.buscarPorId(id);
      expect(compra).toMatchObject({
        parcelaInicial: 2,
        valorAmortizadoAnterior: 1100,
        valorTotal: 5200,
      });
      expect(compra?.parcelas.map((p) => [p.numeroParcela, p.competencia, p.valor])).toEqual([
        [2, "2026-10", 1100],
        [3, "2026-11", 1000],
        [4, "2026-12", 1000],
        [5, "2027-01", 1000],
      ]);
      expect(await repos.movimentos.listarPorCompetencia(m("2026-10"))).toEqual([
        expect.objectContaining({
          descricao: "Compra A",
          natureza: "DESPESA",
          origem: "PARCELA",
          dataEvento: "2026-10-01",
          meioPagamentoId: ambiente.cartaoId,
          usuarioId: ambiente.usuarioId,
          pagoEm: null,
        }),
      ]);
    });

    it("com total que não fecha, lança e não grava nada", async () => {
      const id = await criarCompra(3, "2026-11");

      await expect(
        repos.compras.acrescentarParcelaAnterior(id, anterior(5201)),
      ).rejects.toMatchObject({ code: "CONSERVACAO_VIOLADA" });

      expect(await repos.compras.buscarPorId(id)).toMatchObject({
        parcelaInicial: 3,
        valorTotal: 5000,
      });
      expect(await repos.movimentos.listarPorCompetencia(m("2026-10"))).toEqual([]);
    });
  });

  describe("registro do reenvio (REEN-01, REEN-05)", () => {
    it("lista os meses importados em ordem", async () => {
      expect(await repos.importacoes.competenciasImportadas()).toEqual([]);

      await repos.importacoes.registrar(registro("2026-11"), SEM_DECISOES);
      await repos.importacoes.registrar(registro("2026-10"), SEM_DECISOES);

      expect(await repos.importacoes.competenciasImportadas()).toEqual(["2026-10", "2026-11"]);
    });

    it("atualiza as decisões sem criar outro registro do mês", async () => {
      await repos.importacoes.registrar(registro("2026-10"), SEM_DECISOES);

      await repos.importacoes.registrarReenvio(registro("2026-10", "Nova.csv"), {
        meios: new Map([["débito", ambiente.contaId]]),
        entradas: new Map(),
      });

      expect(await repos.importacoes.competenciasImportadas()).toEqual(["2026-10"]);
      expect([...(await repos.importacoes.decisoesLembradas()).meios]).toEqual([
        ["débito", ambiente.contaId],
      ]);
    });

    it("recusa o reenvio de um mês sem importação", async () => {
      await expect(
        repos.importacoes.registrarReenvio(registro("2026-10"), SEM_DECISOES),
      ).rejects.toThrow("reenvio de mês sem importação");
    });

    it("separa o que veio de planilha do que foi feito à mão", async () => {
      const fixo = await criarFixo();
      await criarFixo();
      const compra = await criarCompra(1, "2026-10");
      await criarCompra(1, "2026-10");
      const avulso = (competencia: string, chave: string | null) =>
        repos.movimentos.criarAvulso({
          natureza: "DESPESA",
          descricao: "Avulso A",
          competencia: m(competencia),
          dataEvento: `${competencia}-01`,
          valor: cents(100),
          pagoEm: null,
          categoriaId: null,
          usuarioId: ambiente.usuarioId,
          meioPagamentoId: ambiente.contaId,
          ...(chave === null ? {} : { origemDado: { fonte: "PLANILHA" as const, chave } }),
        });
      const importado = await avulso("2026-10", "a");
      await avulso("2026-11", "b");
      await avulso("2026-10", null);

      await repos.importacoes.marcarOrigem({ recorrencias: [fixo], compras: [compra] });

      expect(await repos.importacoes.origemDaPlanilha(m("2026-10"))).toEqual({
        recorrencias: new Set([fixo]),
        compras: new Set([compra]),
        avulsos: new Set([importado.id]),
      });
    });

    it("sem nada criado, marcar a origem não escreve", async () => {
      await repos.importacoes.marcarOrigem({ recorrencias: [], compras: [] });

      expect(await repos.importacoes.origemDaPlanilha(m("2026-10"))).toEqual({
        recorrencias: new Set(),
        compras: new Set(),
        avulsos: new Set(),
      });
    });
  });
}
