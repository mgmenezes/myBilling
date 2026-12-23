import { and, asc, between, eq, gte, isNull, sql } from "drizzle-orm";
import type {
  EntradaLancamentoAvulso,
  MovimentoRepository,
  OcorrenciaParaMaterializar,
} from "@/application/ports/repositories";
import {
  type CamposDaSerie,
  type CamposDoAvulso,
  type Cents,
  type Competencia,
  dataDeVencimento,
  type Lancamento,
} from "@/domain";
import type { Executor } from "../client";
import { movimento } from "../schema";
import { deCompetencia, paraCompetencia, paraLancamento } from "./mapeadores";

/**
 * Leitura e marcação de pagamento sobre o razão (AD-003). A consulta por
 * competência filtra os cancelados no próprio SQL: um lançamento cancelado
 * que chegasse à camada de aplicação já seria um total errado esperando
 * acontecer.
 */
export class MovimentoRepositoryDrizzle implements MovimentoRepository {
  constructor(private readonly db: Executor) {}

  async listarPorCompetencia(competencia: Competencia): Promise<ReadonlyArray<Lancamento>> {
    const linhas = await this.db
      .select()
      .from(movimento)
      .where(
        and(eq(movimento.competencia, deCompetencia(competencia)), isNull(movimento.canceladoEm)),
      )
      .orderBy(asc(movimento.dataEvento), asc(movimento.id));
    return linhas.map(paraLancamento);
  }

  /** `BETWEEN` é inclusivo nas duas pontas e vazio quando invertido, que é o
   * contrato da port (HORIZ-03, ACs 1 a 3). A ordem repete a de
   * `listarPorCompetencia`, com a competência na frente. */
  async listarEntre(inicio: Competencia, fim: Competencia): Promise<ReadonlyArray<Lancamento>> {
    const linhas = await this.db
      .select()
      .from(movimento)
      .where(
        and(
          between(movimento.competencia, deCompetencia(inicio), deCompetencia(fim)),
          isNull(movimento.canceladoEm),
        ),
      )
      .orderBy(asc(movimento.competencia), asc(movimento.dataEvento), asc(movimento.id));
    return linhas.map(paraLancamento);
  }

  async buscarPorId(id: string): Promise<Lancamento | null> {
    const linhas = await this.db.select().from(movimento).where(eq(movimento.id, id)).limit(1);
    const linha = linhas[0];
    return linha ? paraLancamento(linha) : null;
  }

  /**
   * Um `INSERT` e nada mais. Não há transação porque não há segunda escrita: a
   * compra parcelada precisa de uma porque grava o plano e as N parcelas juntos,
   * e o avulso não tem plano.
   *
   * `origem` é fixado aqui, e os três campos de vínculo ficam de fora da
   * entrada. É o que os `CHECK` bicondicionais exigem, e deixá-los preenchíveis
   * abriria a porta para um avulso carregando vínculo de parcela.
   *
   * A linha importada traz `origemDado`, que vira `origem_dado` e `origem_hash`.
   * O índice parcial único recusa a mesma chave duas vezes (IMP-03 AC 8); sem
   * ela, as duas colunas ficam nulas e a linha fica fora do índice.
   */
  async criarAvulso(entrada: EntradaLancamentoAvulso): Promise<Lancamento> {
    const [linha] = await this.db
      .insert(movimento)
      .values({
        natureza: entrada.natureza,
        origem: "AVULSO",
        descricao: entrada.descricao,
        competencia: deCompetencia(entrada.competencia),
        dataEvento: entrada.dataEvento,
        valorCentavos: entrada.valor,
        pagoEm: entrada.pagoEm,
        categoriaId: entrada.categoriaId,
        usuarioId: entrada.usuarioId,
        meioPagamentoId: entrada.meioPagamentoId,
        origemDado: entrada.origemDado?.fonte ?? null,
        origemHash: entrada.origemDado?.chave ?? null,
      })
      .returning();
    if (!linha) {
      throw new Error("insert de movimento avulso não retornou linha");
    }
    return paraLancamento(linha);
  }

  /**
   * O `WHERE` é a segunda metade de `cancelamentoPermitido`, e os dois são
   * confrontados por teste de concordância. Três condições, cada uma com razão
   * própria: `id` identifica, `origem = 'AVULSO'` recusa o que quebraria a
   * conservação da compra ou renasceria na materialização, e
   * `cancelado_em IS NULL` preserva o instante do primeiro cancelamento em vez
   * de sobrescrevê-lo num segundo clique.
   */
  async cancelar(id: string, canceladoEm: string): Promise<boolean> {
    const alteradas = await this.db
      .update(movimento)
      .set({ canceladoEm: new Date(canceladoEm) })
      .where(
        and(eq(movimento.id, id), eq(movimento.origem, "AVULSO"), isNull(movimento.canceladoEm)),
      )
      .returning({ id: movimento.id });
    return alteradas.length > 0;
  }

  /**
   * `cancelado_em IS NULL` no `WHERE`, e não só o id.
   *
   * Um lançamento cancelado não aparece em lista nenhuma, então marcá-lo como
   * pago exigiria uma requisição fora da tela — duas abas, ou um clique que
   * viajou junto com a exclusão feita na outra. O estado resultante seria pior
   * que inútil: uma linha invisível com data de pagamento, que ressurgiria
   * errada se o cancelamento fosse um dia revertido.
   *
   * É a segunda metade de AVUL-04: cancelado não se cancela de novo **nem se
   * marca como pago**.
   */
  async marcarPagamento(id: string, pagoEm: string | null): Promise<void> {
    await this.db
      .update(movimento)
      .set({ pagoEm })
      .where(and(eq(movimento.id, id), isNull(movimento.canceladoEm)));
  }

  /**
   * Cria as ocorrências que faltam, ignorando as que já existem.
   *
   * `onConflictDoNothing` sobre `movimento_recorrencia_competencia_uq` é o que
   * torna a materialização segura durante a **leitura** de uma página. A
   * alternativa — consultar o que existe e inserir o resto — perderia a corrida
   * entre dois carregamentos simultâneos, e o sintoma seria a conta de luz
   * aparecendo duas vezes no mês (FIXO-02, AC 2).
   *
   * O lote entra numa chamada só: a janela tem quatro competências por
   * recorrência, e uma ida ao banco por ocorrência multiplicaria por vinte o
   * custo de abrir um mês (AD-008).
   */
  async materializarOcorrencias(
    ocorrencias: ReadonlyArray<OcorrenciaParaMaterializar>,
  ): Promise<number> {
    if (ocorrencias.length === 0) {
      return 0;
    }
    const criadas = await this.db
      .insert(movimento)
      .values(
        ocorrencias.map((o) => ({
          natureza: o.natureza,
          origem: "RECORRENCIA" as const,
          descricao: o.descricao,
          competencia: deCompetencia(o.competencia),
          dataEvento: o.dataEvento,
          valorCentavos: o.valorPrevisto,
          valorPrevistoCentavos: o.valorPrevisto,
          pagoEm: null,
          categoriaId: o.categoriaId,
          usuarioId: o.usuarioId,
          meioPagamentoId: o.meioPagamentoId,
          recorrenciaId: o.recorrenciaId,
        })),
      )
      .onConflictDoNothing({
        target: [movimento.recorrenciaId, movimento.competencia],
      })
      .returning({ id: movimento.id });
    return criadas.length;
  }

  /**
   * Propaga o valor previsto novo a partir de uma competência.
   *
   * O `WHERE` é a implementação de `ocorrenciaProtegida`: pula o que está pago
   * e o que tem valor diferente do previsto. Os dois caminhos — este e a função
   * pura — são confrontados por um teste de concordância, porque afrouxar este
   * filtro numa revisão apagaria em silêncio o valor real que a pessoa digitou.
   *
   * `valor` e `previsto` andam juntos aqui de propósito: quem não confirmou
   * nada continua tendo os dois iguais, que é a condição de estar desprotegido.
   */
  async atualizarPrevistoNaoProtegido(
    recorrenciaId: string,
    desde: Competencia,
    valorPrevisto: Cents,
  ): Promise<void> {
    await this.db
      .update(movimento)
      .set({ valorCentavos: valorPrevisto, valorPrevistoCentavos: valorPrevisto })
      .where(
        and(
          eq(movimento.recorrenciaId, recorrenciaId),
          gte(movimento.competencia, deCompetencia(desde)),
          isNull(movimento.pagoEm),
          sql`${movimento.valorCentavos} = ${movimento.valorPrevistoCentavos}`,
        ),
      );
  }

  /**
   * O valor real, sem tocar no previsto — e sem marcar como pago.
   *
   * O `valor_previsto_centavos` fica intacto de propósito: é ele que permite
   * comparar o que foi planejado com o que veio, e é a diferença entre os dois
   * que torna a ocorrência protegida da propagação de uma vigência nova.
   */
  async confirmarValorReal(id: string, valor: Cents): Promise<void> {
    await this.db.update(movimento).set({ valorCentavos: valor }).where(eq(movimento.id, id));
  }

  /**
   * Apaga as não pagas da competência em diante.
   *
   * O filtro de `pago_em` não é gentileza: apagar uma ocorrência paga
   * removeria do razão um dinheiro que saiu da conta, e o mês fechado deixaria
   * de bater com o extrato (AD-003).
   */
  async removerNaoPagasDaRecorrencia(recorrenciaId: string, desde: Competencia): Promise<void> {
    await this.db
      .delete(movimento)
      .where(
        and(
          eq(movimento.recorrenciaId, recorrenciaId),
          gte(movimento.competencia, deCompetencia(desde)),
          isNull(movimento.pagoEm),
        ),
      );
  }

  /**
   * Duas idas ao banco, seja qual for o número de ocorrências: uma lê as
   * competências, outra grava tudo com a data de cada uma num `CASE`.
   *
   * A data vem de `dataDeVencimento`, a mesma função da materialização, e não
   * de uma conta em SQL: duas definições do dia limitado ao fim do mês
   * divergiriam no primeiro fevereiro que ninguém testou. O `ELSE` cobre a
   * ocorrência que outra requisição materialize entre as duas idas: ela recebe
   * a série nova e fica com a data que já tinha, em vez de derrubar a edição
   * com uma data nula.
   *
   * O `SET` não menciona valor, previsto, `pago_em` nem `cancelado_em`: é isso
   * que mantém pagamento e valor confirmado como estavam (EDF-02 AC 3).
   */
  async atualizarOcorrenciasDaSerie(recorrenciaId: string, campos: CamposDaSerie): Promise<number> {
    const competencias = await this.db
      .select({ competencia: movimento.competencia })
      .from(movimento)
      .where(eq(movimento.recorrenciaId, recorrenciaId));
    if (competencias.length === 0) {
      return 0;
    }

    const datas = competencias.map(({ competencia }) => {
      const data = dataDeVencimento(
        paraCompetencia(competencia, "movimento.competencia"),
        campos.diaVencimento,
      );
      return sql`WHEN ${competencia}::date THEN ${data}::date`;
    });
    const alteradas = await this.db
      .update(movimento)
      .set({
        descricao: campos.descricao,
        categoriaId: campos.categoriaId,
        meioPagamentoId: campos.meioPagamentoId,
        usuarioId: campos.usuarioId,
        dataEvento: sql`CASE ${movimento.competencia} ${sql.join(datas, sql` `)} ELSE ${movimento.dataEvento} END`,
      })
      .where(eq(movimento.recorrenciaId, recorrenciaId))
      .returning({ id: movimento.id });
    return alteradas.length;
  }

  /** O `WHERE` é o id e o `SET` é só a categoria (TRC-03 AC 4). */
  async trocarCategoria(id: string, categoriaId: string | null): Promise<void> {
    await this.db.update(movimento).set({ categoriaId }).where(eq(movimento.id, id));
  }

  /** `origem` e `cancelado_em` no `WHERE` pela mesma razão de `cancelar` (EDL-01 ACs 1 e 11). */
  async editarAvulso(id: string, campos: Partial<CamposDoAvulso>): Promise<void> {
    await this.db
      .update(movimento)
      .set(campos)
      .where(
        and(eq(movimento.id, id), eq(movimento.origem, "AVULSO"), isNull(movimento.canceladoEm)),
      );
  }

  async ocorrenciasDoMes(competencia: Competencia): Promise<ReadonlyArray<Lancamento>> {
    const linhas = await this.db
      .select()
      .from(movimento)
      .where(
        and(
          eq(movimento.competencia, deCompetencia(competencia)),
          eq(movimento.origem, "RECORRENCIA"),
        ),
      )
      .orderBy(asc(movimento.id));
    return linhas.map(paraLancamento);
  }

  /**
   * Cancela em vez de apagar: a linha continua ocupando
   * `movimento_recorrencia_competencia_uq`, e o `onConflictDoNothing` da
   * materialização não a recria quando o mês é aberto (REEN-02 AC 4).
   */
  async cancelarOcorrencia(
    recorrenciaId: string,
    competencia: Competencia,
    canceladoEm: string,
  ): Promise<void> {
    await this.db
      .update(movimento)
      .set({ canceladoEm: new Date(canceladoEm) })
      .where(
        and(
          eq(movimento.recorrenciaId, recorrenciaId),
          eq(movimento.competencia, deCompetencia(competencia)),
          isNull(movimento.pagoEm),
          isNull(movimento.canceladoEm),
        ),
      );
  }

  async reativarOcorrencia(
    recorrenciaId: string,
    competencia: Competencia,
    valor: Cents,
  ): Promise<void> {
    await this.db
      .update(movimento)
      .set({ canceladoEm: null, valorCentavos: valor })
      .where(
        and(
          eq(movimento.recorrenciaId, recorrenciaId),
          eq(movimento.competencia, deCompetencia(competencia)),
        ),
      );
  }
}
