import { and, asc, eq, inArray, isNull, type SQL, sql } from "drizzle-orm";
import {
  type CompraComInicio,
  type CompraPersistida,
  type CompraRepository,
  type CompraVigenteComQtd,
  type EntradaSalvarCompra,
  type ParcelaAnterior,
  ViolacaoDeConservacao,
} from "@/application/ports/repositories";
import {
  type CamposDoLancamento,
  type Cents,
  type Competencia,
  type DomainError,
  err,
  ok,
  type ParcelaDaCompra,
  type ParcelaVigente,
  type Result,
} from "@/domain";
import type { Executor } from "../client";
import { compraParcelada, movimento } from "../schema";
import {
  deCompetencia,
  paraCents,
  paraCentsOuZero,
  paraCompetencia,
  paraLancamento,
} from "./mapeadores";

/**
 * Escrita transacional da compra parcelada.
 *
 * Duas garantias vivem aqui, e as duas precisam ser verdadeiras **antes** do
 * commit:
 *
 * 1. **Atomicidade** — o plano e as N parcelas entram na mesma transação.
 *    Falha ao inserir a k-ésima parcela reverte tudo; o banco nunca fica com
 *    uma compra sem suas parcelas (PARC-05, AC 8).
 * 2. **Conservação** — a soma das parcelas **lidas de volta do banco** mais o
 *    valor amortizado anterior tem que dar exatamente o total. A leitura é
 *    do banco, e não do plano em memória, porque é o que está prestes a ser
 *    commitado que precisa fechar. Divergência reverte com
 *    `CONSERVACAO_VIOLADA` (PARC-01, AC 2).
 */

/** Sinal interno: sobe para abortar a transação e vira `Result` na borda. */
class ErroDeConservacao extends Error {
  constructor(
    readonly somaGravada: number,
    readonly valorTotal: number,
  ) {
    super(`conservação violada: ${somaGravada} != ${valorTotal}`);
    this.name = "ErroDeConservacao";
  }
}

const CODIGO_UNICIDADE = "23505";
const RESTRICAO_IDEMPOTENCIA = "compra_parcelada_idempotency_key_unique";

/**
 * O Drizzle embrulha o erro do driver, então o código e o nome da restrição
 * ficam na cadeia de `cause`, não no topo. Olhar só o topo faria a colisão
 * passar batida e o duplo-clique virar erro na cara do usuário.
 */
function ehColisaoDeIdempotencia(erro: unknown): boolean {
  let atual: unknown = erro;
  for (let profundidade = 0; atual && profundidade < 5; profundidade += 1) {
    const candidato = atual as { code?: string; constraint?: string; cause?: unknown };
    if (candidato.code === CODIGO_UNICIDADE && candidato.constraint === RESTRICAO_IDEMPOTENCIA) {
      return true;
    }
    atual = candidato.cause;
  }
  return false;
}

/** Amortizado + soma das parcelas não canceladas, **relida do banco**, tem que dar o total. */
async function conferirConservacao(
  tx: Executor,
  compraId: string,
  amortizado: number,
  valorTotal: Cents,
): Promise<void> {
  const [agregado] = await tx
    .select({ soma: sql<string>`coalesce(sum(${movimento.valorCentavos}), 0)::text` })
    .from(movimento)
    .where(and(eq(movimento.compraId, compraId), isNull(movimento.canceladoEm)));
  const soma = Number.parseInt(agregado?.soma ?? "0", 10) + amortizado;
  if (soma !== valorTotal) {
    throw new ViolacaoDeConservacao(soma, valorTotal);
  }
}

export class CompraRepositoryDrizzle implements CompraRepository {
  constructor(private readonly db: Executor) {}

  async buscarPorIdempotencyKey(idempotencyKey: string): Promise<CompraPersistida | null> {
    return this.buscarUma(eq(compraParcelada.idempotencyKey, idempotencyKey));
  }

  async buscarPorId(compraId: string): Promise<CompraPersistida | null> {
    return this.buscarUma(eq(compraParcelada.id, compraId));
  }

  /**
   * Reprecificação da compra reconhecida com valor novo (IMP-07 AC 10): o valor
   * da aba vale para as parcelas informadas, e o total passa a ser o informado.
   *
   * Mesma garantia de `salvarComParcelas`, e pelo mesmo motivo: a conservação
   * é conferida **no banco**, com a soma relida das parcelas gravadas, dentro
   * da transação. Se amortizado + soma não der o total, nada fica gravado.
   *
   * Parcela cancelada fica fora das duas pontas: não recebe valor novo e não
   * entra na soma (AD-027). Senão, a primeira reprecificação depois de uma
   * exclusão lançaria `ViolacaoDeConservacao`.
   */
  async reprecificar(
    compraId: string,
    parcelas: ReadonlyArray<ParcelaDaCompra>,
    valorTotal: Cents,
  ): Promise<void> {
    await this.db.transaction(async (tx) => {
      for (const parcela of parcelas) {
        await tx
          .update(movimento)
          .set({ valorCentavos: parcela.valor })
          .where(
            and(
              eq(movimento.compraId, compraId),
              eq(movimento.numeroParcela, parcela.numero),
              isNull(movimento.canceladoEm),
            ),
          );
      }

      const [compra] = await tx
        .update(compraParcelada)
        .set({ valorTotalCentavos: valorTotal })
        .where(eq(compraParcelada.id, compraId))
        .returning({ amortizado: compraParcelada.valorAmortizadoAnteriorCentavos });
      if (!compra) {
        throw new Error(`compra_parcelada inexistente: ${compraId}`);
      }

      await conferirConservacao(tx, compraId, compra.amortizado, valorTotal);
    });
  }

  /**
   * A compra e as parcelas numa transação: dentro da troca de categoria, ela
   * vira savepoint e cai junto com a de fora (TRC-03 AC 6). O `SET` é só a
   * categoria, e o `WHERE` das parcelas é a compra, sem filtro de número.
   */
  async trocarCategoria(compraId: string, categoriaId: string | null): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx.update(compraParcelada).set({ categoriaId }).where(eq(compraParcelada.id, compraId));
      await tx.update(movimento).set({ categoriaId }).where(eq(movimento.compraId, compraId));
    });
  }

  /**
   * As duas escritas na mesma transação, como em `trocarCategoria`. O plano não
   * tem a data do evento, então ela fica fora do `SET` da compra; se só ela
   * mudou, não há o que gravar lá, e o Drizzle recusa um `SET` vazio.
   */
  async editarDados(compraId: string, campos: Partial<CamposDoLancamento>): Promise<void> {
    const { dataEvento: _soNasParcelas, ...daCompra } = campos;
    await this.db.transaction(async (tx) => {
      if (Object.keys(daCompra).length > 0) {
        await tx.update(compraParcelada).set(daCompra).where(eq(compraParcelada.id, compraId));
      }
      await tx.update(movimento).set(campos).where(eq(movimento.compraId, compraId));
    });
  }

  /**
   * Um `SELECT` só: a compra com `LEFT JOIN` nas parcelas, e o
   * `cancelado_em IS NULL` na condição do join, não no `WHERE`, para a compra
   * sem parcela vigente continuar no mapa com a lista vazia.
   */
  async parcelasVigentes(
    compraIds: ReadonlyArray<string>,
  ): Promise<ReadonlyMap<string, CompraVigenteComQtd>> {
    if (compraIds.length === 0) {
      return new Map();
    }
    const linhas = await this.db
      .select({
        id: compraParcelada.id,
        qtdParcelas: compraParcelada.qtdParcelas,
        amortizado: compraParcelada.valorAmortizadoAnteriorCentavos,
        numero: movimento.numeroParcela,
        competencia: movimento.competencia,
        valor: movimento.valorCentavos,
        pagoEm: movimento.pagoEm,
      })
      .from(compraParcelada)
      .leftJoin(
        movimento,
        and(eq(movimento.compraId, compraParcelada.id), isNull(movimento.canceladoEm)),
      )
      .where(inArray(compraParcelada.id, [...compraIds]))
      .orderBy(asc(movimento.numeroParcela));

    const compras = new Map<string, CompraVigenteComQtd & { parcelas: ParcelaVigente[] }>();
    for (const linha of linhas) {
      let compra = compras.get(linha.id);
      if (!compra) {
        compra = {
          qtdParcelas: linha.qtdParcelas,
          valorAmortizadoAnterior: paraCentsOuZero(
            linha.amortizado,
            "compra_parcelada.valor_amortizado_anterior_centavos",
          ),
          parcelas: [],
        };
        compras.set(linha.id, compra);
      }
      // Sem parcela vigente, o `LEFT JOIN` devolve a compra com as colunas de `movimento` nulas.
      if (linha.numero !== null && linha.competencia !== null && linha.valor !== null) {
        compra.parcelas.push({
          numero: linha.numero,
          competencia: paraCompetencia(linha.competencia, "movimento.competencia"),
          valor: paraCents(linha.valor, "movimento.valor_centavos"),
          paga: linha.pagoEm !== null,
        });
      }
    }
    return compras;
  }

  /**
   * O formato de `reprecificar`: as escritas e o assert na mesma transação. O
   * `WHERE` do cancelamento deixa de fora a parcela paga e a já cancelada; se
   * uma delas estava na lista, a soma relida não fecha com `valorTotal` e a
   * transação volta atrás inteira (EXC-03 AC 3 e 6).
   */
  async excluirParcelas(
    compraId: string,
    numeros: ReadonlyArray<number>,
    valorTotal: Cents,
    canceladoEm: string,
  ): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx
        .update(movimento)
        .set({ canceladoEm: new Date(canceladoEm) })
        .where(
          and(
            eq(movimento.compraId, compraId),
            inArray(movimento.numeroParcela, [...numeros]),
            isNull(movimento.pagoEm),
            isNull(movimento.canceladoEm),
          ),
        );

      const [compra] = await tx
        .update(compraParcelada)
        .set({ valorTotalCentavos: valorTotal })
        .where(eq(compraParcelada.id, compraId))
        .returning({ amortizado: compraParcelada.valorAmortizadoAnteriorCentavos });
      if (!compra) {
        throw new Error(`compra_parcelada inexistente: ${compraId}`);
      }

      await conferirConservacao(tx, compraId, compra.amortizado, valorTotal);
    });
  }

  async comecamEm(competencia: Competencia): Promise<ReadonlyArray<CompraComInicio>> {
    const linhas = await this.db
      .select({
        compraId: compraParcelada.id,
        descricao: compraParcelada.descricao,
        meioPagamentoId: compraParcelada.meioPagamentoId,
        qtdParcelas: compraParcelada.qtdParcelas,
        parcelaInicial: compraParcelada.parcelaInicial,
        valor: movimento.valorCentavos,
      })
      .from(compraParcelada)
      .innerJoin(
        movimento,
        and(
          eq(movimento.compraId, compraParcelada.id),
          eq(movimento.numeroParcela, compraParcelada.parcelaInicial),
        ),
      )
      .where(
        and(eq(movimento.competencia, deCompetencia(competencia)), isNull(movimento.canceladoEm)),
      )
      .orderBy(asc(compraParcelada.id));
    return linhas.map((linha) => ({
      ...linha,
      valor: paraCents(linha.valor, "movimento.valor_centavos"),
    }));
  }

  /**
   * O formato de `reprecificar`: as escritas e o assert na mesma transação.
   * `competencia_compra` não muda, porque é a da parcela 1.
   */
  async acrescentarParcelaAnterior(compraId: string, parcela: ParcelaAnterior): Promise<void> {
    await this.db.transaction(async (tx) => {
      const [compra] = await tx
        .update(compraParcelada)
        .set({
          parcelaInicial: parcela.numero,
          valorAmortizadoAnteriorCentavos: parcela.valorAmortizadoAnterior,
          valorTotalCentavos: parcela.valorTotal,
        })
        .where(eq(compraParcelada.id, compraId))
        .returning();
      if (!compra) {
        throw new Error(`compra_parcelada inexistente: ${compraId}`);
      }
      await tx.insert(movimento).values({
        natureza: "DESPESA",
        origem: "PARCELA",
        descricao: compra.descricao,
        competencia: deCompetencia(parcela.competencia),
        dataEvento: parcela.dataEvento,
        valorCentavos: parcela.valor,
        categoriaId: compra.categoriaId,
        usuarioId: compra.usuarioId,
        meioPagamentoId: compra.meioPagamentoId,
        compraId,
        numeroParcela: parcela.numero,
      });
      await conferirConservacao(
        tx,
        compraId,
        compra.valorAmortizadoAnteriorCentavos,
        parcela.valorTotal,
      );
    });
  }

  private async buscarUma(filtro: SQL): Promise<CompraPersistida | null> {
    const linhas = await this.db.select().from(compraParcelada).where(filtro).limit(1);
    const compra = linhas[0];
    if (!compra) {
      return null;
    }
    const parcelas = await this.db
      .select()
      .from(movimento)
      .where(and(eq(movimento.compraId, compra.id), isNull(movimento.canceladoEm)))
      .orderBy(asc(movimento.numeroParcela));
    return {
      id: compra.id,
      idempotencyKey: compra.idempotencyKey,
      // Zero é a compra de que toda parcela saiu (EXC-03, REEN-03 AC 5).
      valorTotal: paraCentsOuZero(
        compra.valorTotalCentavos,
        "compra_parcelada.valor_total_centavos",
      ),
      qtdParcelas: compra.qtdParcelas,
      parcelaInicial: compra.parcelaInicial,
      valorAmortizadoAnterior: paraCentsOuZero(
        compra.valorAmortizadoAnteriorCentavos,
        "compra_parcelada.valor_amortizado_anterior_centavos",
      ),
      parcelas: parcelas.map(paraLancamento),
    };
  }

  async totaisDeParcelas(compraIds: ReadonlyArray<string>): Promise<ReadonlyMap<string, number>> {
    if (compraIds.length === 0) {
      return new Map();
    }
    const linhas = await this.db
      .select({ id: compraParcelada.id, qtdParcelas: compraParcelada.qtdParcelas })
      .from(compraParcelada)
      .where(inArray(compraParcelada.id, [...compraIds]));
    return new Map(linhas.map((linha) => [linha.id, linha.qtdParcelas]));
  }

  async salvarComParcelas(
    entrada: EntradaSalvarCompra,
  ): Promise<Result<CompraPersistida, DomainError>> {
    const jaExistente = await this.buscarPorIdempotencyKey(entrada.idempotencyKey);
    if (jaExistente) {
      return ok(jaExistente);
    }

    const { dados, plano } = entrada;
    try {
      const persistida = await this.db.transaction(async (tx) => {
        const [linhaCompra] = await tx
          .insert(compraParcelada)
          .values({
            descricao: dados.descricao,
            modoEntrada: dados.modo,
            valorTotalCentavos: plano.valorTotal,
            qtdParcelas: dados.qtdParcelas,
            parcelaInicial: dados.parcelaInicial,
            competenciaCompra: deCompetencia(dados.competenciaCompra),
            politicaResiduo: dados.politicaResiduo,
            valorAmortizadoAnteriorCentavos: plano.valorAmortizadoAnterior,
            categoriaId: dados.categoriaId,
            usuarioId: dados.usuarioId,
            meioPagamentoId: dados.meioPagamentoId,
            idempotencyKey: entrada.idempotencyKey,
          })
          .returning({ id: compraParcelada.id });
        if (!linhaCompra) {
          throw new Error("insert de compra_parcelada não retornou id");
        }
        const compraId = linhaCompra.id;

        // Uma parcela por vez, de propósito: se a k-ésima falhar, é a
        // k-ésima que aparece no erro, e a transação inteira volta atrás.
        for (const parcela of plano.parcelas) {
          await tx.insert(movimento).values({
            natureza: "DESPESA",
            origem: "PARCELA",
            descricao: dados.descricao,
            competencia: deCompetencia(parcela.competencia),
            dataEvento: dados.dataEvento,
            valorCentavos: parcela.valor,
            categoriaId: dados.categoriaId,
            usuarioId: dados.usuarioId,
            meioPagamentoId: dados.meioPagamentoId,
            compraId,
            numeroParcela: parcela.numero,
          });
        }

        const [agregado] = await tx
          .select({ soma: sql<string>`coalesce(sum(${movimento.valorCentavos}), 0)::text` })
          .from(movimento)
          .where(eq(movimento.compraId, compraId));
        const somaGravada = Number.parseInt(agregado?.soma ?? "0", 10);
        if (somaGravada + plano.valorAmortizadoAnterior !== plano.valorTotal) {
          throw new ErroDeConservacao(somaGravada, plano.valorTotal);
        }

        const parcelas = await tx
          .select()
          .from(movimento)
          .where(eq(movimento.compraId, compraId))
          .orderBy(asc(movimento.numeroParcela));

        return {
          id: compraId,
          idempotencyKey: entrada.idempotencyKey,
          valorTotal: plano.valorTotal,
          qtdParcelas: dados.qtdParcelas,
          parcelaInicial: dados.parcelaInicial,
          valorAmortizadoAnterior: plano.valorAmortizadoAnterior,
          parcelas: parcelas.map(paraLancamento),
        } satisfies CompraPersistida;
      });
      return ok(persistida);
    } catch (erro) {
      if (erro instanceof ErroDeConservacao) {
        return err<DomainError>({
          code: "CONSERVACAO_VIOLADA",
          detalhes: { somaGravada: erro.somaGravada, valorTotal: erro.valorTotal },
        });
      }
      // Duplo-clique real: a outra submissão venceu a corrida e já commitou.
      // O retry é observacionalmente idêntico ao sucesso (PARC-05, AC 9).
      if (ehColisaoDeIdempotencia(erro)) {
        const existente = await this.buscarPorIdempotencyKey(entrada.idempotencyKey);
        if (existente) {
          return ok(existente);
        }
      }
      throw erro;
    }
  }
}
