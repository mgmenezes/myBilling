import type { RepositoriosDaImportacao } from "@/application/ports/repositories";
import {
  addMeses,
  type Competencia,
  type CompraVigente,
  type EstadoDoReenvio,
  type FixoGravado,
  type Lancamento,
  valeNaCompetencia,
  versaoVigente,
} from "@/domain";
import { porInicioEId } from "./carregar-estado";

/**
 * O que o mês reenviado tem no banco (design, `EstadoDoReenvio`). Só lê.
 *
 * - **Fixos que valem no mês, ou que têm ocorrência não cancelada nele.** O valor é o da
 *   ocorrência, inclusive o confirmado à mão; num mês que ainda não foi aberto
 *   ela não existe, e vale o da vigência, que é com o que ela nasceria. Saem em
 *   ordem de início e `id`, a mesma do reconhecimento na importação.
 * - **Compras com parcela não cancelada no mês**, e as que começam no seguinte.
 * - **Avulsos do mês**, com a origem de cada um.
 */
export async function carregarEstadoDoReenvio(
  repos: RepositoriosDaImportacao,
  competencia: Competencia,
  temMesSeguinte: boolean,
): Promise<EstadoDoReenvio> {
  const origem = await repos.importacoes.origemDaPlanilha(competencia);

  const ocorrencias = new Map(
    (await repos.movimentos.ocorrenciasDoMes(competencia)).map((o) => [o.recorrenciaId, o]),
  );
  const fixos: FixoGravado[] = [];
  for (const { recorrencia, versoes } of [...(await repos.recorrencias.listarComVersoes())].sort(
    porInicioEId,
  )) {
    const ocorrencia = ocorrencias.get(recorrencia.id);
    const vigente = versaoVigente(versoes, competencia);
    const periodo = { inicio: recorrencia.competenciaInicio, fim: recorrencia.competenciaFim };
    // A cancelada só conta enquanto o fixo vale no mês: é a que um reenvio tirou.
    // Num fixo já encerrado ela é resto do encerramento, e a linha cria outro.
    const existe = ocorrencia !== undefined && ocorrencia.canceladoEm === null;
    const valor = ocorrencia?.valor ?? vigente?.valorPrevisto;
    if (valor === undefined || !(existe || valeNaCompetencia(periodo, competencia))) {
      continue;
    }
    fixos.push({
      recorrenciaId: recorrencia.id,
      natureza: recorrencia.natureza,
      descricao: recorrencia.descricao,
      meioPagamentoId: recorrencia.meioPagamentoId,
      valor,
      paga: ocorrencia !== undefined && ocorrencia.pagoEm !== null,
      cancelada: ocorrencia !== undefined && ocorrencia.canceladoEm !== null,
      daPlanilha: origem.recorrencias.has(recorrencia.id),
    });
  }

  const doMes = await repos.movimentos.listarPorCompetencia(competencia);
  const parcelas = doMes.filter(
    (l): l is Lancamento & { readonly compraId: string } => l.compraId !== null,
  );
  const comecam = await repos.compras.comecamEm(addMeses(competencia, 1));
  const vigentes = await repos.compras.parcelasVigentes(
    [...parcelas, ...comecam].map((p) => p.compraId),
  );
  const vigenteDe = (compraId: string): CompraVigente & { readonly qtdParcelas: number } => {
    const compra = vigentes.get(compraId);
    if (compra === undefined) {
      // A chave estrangeira de `movimento.compra_id` impede: é defeito, não recusa.
      throw new Error(`há parcela da compra ${compraId}, que não existe`);
    }
    return compra;
  };

  return {
    competencia,
    temMesSeguinte,
    fixos,
    compras: parcelas.map((parcela) => {
      const vigente = vigenteDe(parcela.compraId);
      return {
        compraId: parcela.compraId,
        descricao: parcela.descricao,
        meioPagamentoId: parcela.meioPagamentoId,
        qtdParcelas: vigente.qtdParcelas,
        // `not null` em toda parcela, por `CHECK` no banco; o zero é só o piso do tipo.
        numeroEmM: parcela.numeroParcela ?? 0,
        valorEmM: parcela.valor,
        paga: parcela.pagoEm !== null,
        daPlanilha: origem.compras.has(parcela.compraId),
        vigente,
      };
    }),
    comecamNoMesSeguinte: comecam.map((compra) => ({
      ...compra,
      vigente: vigenteDe(compra.compraId),
    })),
    avulsos: doMes
      .filter((l) => l.origem === "AVULSO")
      .map((l) => ({
        id: l.id,
        natureza: l.natureza,
        descricao: l.descricao,
        meioPagamentoId: l.meioPagamentoId,
        valor: l.valor,
        paga: l.pagoEm !== null,
        daPlanilha: origem.avulsos.has(l.id),
      })),
    categorias: await repos.cadastros.listarTodasAsCategorias(),
  };
}
