import {
  type CamposDaSerie,
  type CamposDoAvulso,
  type CamposDoLancamento,
  type Categoria,
  type Cents,
  type Competencia,
  compararCompetencias,
  type DecisaoDeEntrada,
  type DecisoesDaImportacao,
  type DomainError,
  dataDeVencimento,
  err,
  type Lancamento,
  type MeioPagamento,
  type MudancasDoMeio,
  ocorrenciaProtegida,
  ok,
  type ParcelaDaCompra,
  type Recorrencia,
  type Result,
  somar,
  ZERO_CENTS,
} from "@/domain";
import {
  type CadastroRepository,
  type CompraComInicio,
  type CompraPersistida,
  type CompraRepository,
  type CompraVigenteComQtd,
  type EdicaoDeMeioRepository,
  type EntradaCriarRecorrencia,
  type EntradaLancamentoAvulso,
  type EntradaSalvarCompra,
  type ImportacaoRegistrada,
  type ImportacaoRepository,
  type MovimentoRepository,
  type OcorrenciaParaMaterializar,
  type OrigemDaPlanilha,
  type ParcelaAnterior,
  type RecorrenciaComVersoes,
  type RecorrenciaRepository,
  type RepositoriosDaImportacao,
  type RepositoriosTransacionais,
  type Transacao,
  type TransacaoDaImportacao,
  type Usuario,
  ViolacaoDeConservacao,
} from "./repositories";

/**
 * Implementações em memória das três ports, para que os casos de uso sejam
 * testáveis sem banco. **Nenhum import de `@/infrastructure`**: se estes
 * fakes precisassem de infraestrutura, a fronteira já teria vazado.
 *
 * Os fakes reproduzem as restrições do schema que mudam comportamento
 * observável: unicidade de `(compra, número de parcela)`, unicidade da
 * chave de idempotência e o assert de conservação. Uma violação de
 * unicidade **lança**, do mesmo jeito que o Postgres lança — quem consome
 * a port vê o mesmo formato de falha com fake e com banco real.
 */

export interface EstadoEmMemoria {
  readonly compras: Map<string, CompraPersistida>;
  readonly movimentos: Map<string, Lancamento>;
  readonly usuarios: Usuario[];
  readonly meiosDePagamento: MeioPagamento[];
  readonly categorias: Categoria[];
  readonly recorrencias: Map<string, RecorrenciaComVersoes>;
  readonly importacoes: ImportacaoRegistrada[];
  /** As decisões lembradas, uma por tipo e chave, como `importacao_decisao`. */
  readonly decisoes: {
    readonly meios: Map<string, string>;
    readonly entradas: Map<string, DecisaoDeEntrada>;
  };
  /** `origem_dado` e `origem_hash` dos avulsos importados, por id do lançamento. */
  readonly origensDeDado: Map<string, NonNullable<EntradaLancamentoAvulso["origemDado"]>>;
  /** Fixos e compras de `importacao_origem`. */
  readonly daPlanilha: { readonly recorrencias: Set<string>; readonly compras: Set<string> };
}

export function criarEstadoEmMemoria(): EstadoEmMemoria {
  return {
    compras: new Map(),
    movimentos: new Map(),
    usuarios: [],
    meiosDePagamento: [],
    categorias: [],
    recorrencias: new Map(),
    importacoes: [],
    decisoes: { meios: new Map(), entradas: new Map() },
    origensDeDado: new Map(),
    daPlanilha: { recorrencias: new Set(), compras: new Set() },
  };
}

export class ViolacaoDeUnicidade extends Error {
  constructor(public readonly restricao: string) {
    super(`violação de unicidade: ${restricao}`);
    this.name = "ViolacaoDeUnicidade";
  }
}

/** O `BETWEEN 1 AND 31` de `meio_pagamento_dias_validos`. */
function diaDoCiclo(dia: number): boolean {
  return dia >= 1 && dia <= 31;
}

function somarParcelas(parcelas: ReadonlyArray<{ readonly valor: Cents }>): Cents {
  return parcelas.reduce<Cents>((total, p) => somar(total, p.valor), ZERO_CENTS);
}

/** A compra como o Drizzle a devolve: só com as parcelas não canceladas. */
function soVigentes(compra: CompraPersistida): CompraPersistida {
  return { ...compra, parcelas: compra.parcelas.filter((parcela) => parcela.canceladoEm === null) };
}

export class FakeCompraRepository implements CompraRepository {
  private sequencia = 0;

  constructor(private readonly estado: EstadoEmMemoria) {}

  async buscarPorIdempotencyKey(idempotencyKey: string): Promise<CompraPersistida | null> {
    for (const compra of this.estado.compras.values()) {
      if (compra.idempotencyKey === idempotencyKey) {
        return soVigentes(compra);
      }
    }
    return null;
  }

  async buscarPorId(compraId: string): Promise<CompraPersistida | null> {
    const compra = this.estado.compras.get(compraId);
    return compra ? soVigentes(compra) : null;
  }

  /**
   * Mesma conferência do Drizzle: com os valores novos aplicados, amortizado +
   * soma das parcelas não canceladas tem que dar o total. Se não der, lança
   * antes de tocar no estado, que é o que o rollback faz no banco. Parcela
   * cancelada não recebe valor novo, como o `WHERE` do Drizzle (AD-027).
   */
  async reprecificar(
    compraId: string,
    parcelas: ReadonlyArray<ParcelaDaCompra>,
    valorTotal: Cents,
  ): Promise<void> {
    const compra = this.estado.compras.get(compraId);
    if (!compra) {
      throw new Error(`compra inexistente: ${compraId}`);
    }
    const valorNovo = new Map<number | null, Cents>(parcelas.map((p) => [p.numero, p.valor]));
    const atualizadas = compra.parcelas.map((parcela) => {
      const valor = valorNovo.get(parcela.numeroParcela);
      return valor === undefined || parcela.canceladoEm !== null ? parcela : { ...parcela, valor };
    });
    const soma = somar(
      somarParcelas(atualizadas.filter((parcela) => parcela.canceladoEm === null)),
      compra.valorAmortizadoAnterior,
    );
    if (soma !== valorTotal) {
      throw new ViolacaoDeConservacao(soma, valorTotal);
    }
    for (const parcela of atualizadas) {
      /* Só o valor, como o `UPDATE`: a cópia da compra não sabe o que foi pago depois. */
      const gravada = this.estado.movimentos.get(parcela.id) ?? parcela;
      this.estado.movimentos.set(parcela.id, { ...gravada, valor: parcela.valor });
    }
    this.estado.compras.set(compraId, { ...compra, valorTotal, parcelas: atualizadas });
  }

  /**
   * As parcelas da compra mudam no estado e na cópia que a compra guarda. A
   * categoria da compra em si não tem onde morar aqui: `CompraPersistida` não a
   * expõe, e nenhum consumidor a lê. Silencioso para id inexistente.
   */
  async trocarCategoria(compraId: string, categoriaId: string | null): Promise<void> {
    for (const [id, atual] of this.estado.movimentos) {
      if (atual.compraId === compraId) {
        this.estado.movimentos.set(id, { ...atual, categoriaId });
      }
    }
    const compra = this.estado.compras.get(compraId);
    if (compra) {
      this.estado.compras.set(compraId, {
        ...compra,
        parcelas: compra.parcelas.map((parcela) => ({ ...parcela, categoriaId })),
      });
    }
  }

  async editarDados(compraId: string, campos: Partial<CamposDoLancamento>): Promise<void> {
    for (const [id, atual] of this.estado.movimentos) {
      if (atual.compraId === compraId) {
        this.estado.movimentos.set(id, { ...atual, ...campos });
      }
    }
    const compra = this.estado.compras.get(compraId);
    if (compra) {
      this.estado.compras.set(compraId, {
        ...compra,
        parcelas: compra.parcelas.map((parcela) => ({ ...parcela, ...campos })),
      });
    }
  }

  async totaisDeParcelas(compraIds: ReadonlyArray<string>): Promise<ReadonlyMap<string, number>> {
    const totais = new Map<string, number>();
    for (const id of compraIds) {
      const compra = this.estado.compras.get(id);
      if (compra) {
        totais.set(id, compra.qtdParcelas);
      }
    }
    return totais;
  }

  /**
   * Lê as parcelas do razão, e não da cópia que a compra guarda: o pagamento
   * marcado depois da compra só vive no razão, como no banco.
   */
  async parcelasVigentes(
    compraIds: ReadonlyArray<string>,
  ): Promise<ReadonlyMap<string, CompraVigenteComQtd>> {
    const vigentes = new Map<string, CompraVigenteComQtd>();
    for (const id of compraIds) {
      const compra = this.estado.compras.get(id);
      if (!compra) {
        continue;
      }
      const parcelas = this.parcelasNoRazao(id)
        .filter((parcela) => parcela.canceladoEm === null)
        .map((parcela) => ({
          numero: parcela.numeroParcela ?? 0,
          competencia: parcela.competencia,
          valor: parcela.valor,
          paga: parcela.pagoEm !== null,
        }));
      vigentes.set(id, {
        qtdParcelas: compra.qtdParcelas,
        valorAmortizadoAnterior: compra.valorAmortizadoAnterior,
        parcelas,
      });
    }
    return vigentes;
  }

  /**
   * Mesmo `WHERE` e mesmo assert do Drizzle: só a parcela não paga e não
   * cancelada da lista recebe `canceladoEm`, e amortizado + soma das não
   * canceladas tem que dar o total. Se não der, lança antes de tocar no
   * estado, que é o que o rollback faz no banco.
   */
  async excluirParcelas(
    compraId: string,
    numeros: ReadonlyArray<number>,
    valorTotal: Cents,
    canceladoEm: string,
  ): Promise<void> {
    const compra = this.estado.compras.get(compraId);
    if (!compra) {
      throw new Error(`compra inexistente: ${compraId}`);
    }
    const alvo = new Set(numeros);
    const atualizadas = this.parcelasNoRazao(compraId).map((parcela) =>
      parcela.numeroParcela !== null &&
      alvo.has(parcela.numeroParcela) &&
      parcela.pagoEm === null &&
      parcela.canceladoEm === null
        ? { ...parcela, canceladoEm }
        : parcela,
    );
    const soma = somar(
      somarParcelas(atualizadas.filter((parcela) => parcela.canceladoEm === null)),
      compra.valorAmortizadoAnterior,
    );
    if (soma !== valorTotal) {
      throw new ViolacaoDeConservacao(soma, valorTotal);
    }
    for (const parcela of atualizadas) {
      this.estado.movimentos.set(parcela.id, parcela);
    }
    this.estado.compras.set(compraId, { ...compra, valorTotal, parcelas: atualizadas });
  }

  async comecamEm(competencia: Competencia): Promise<ReadonlyArray<CompraComInicio>> {
    return [...this.estado.compras.values()].flatMap((compra) =>
      this.parcelasNoRazao(compra.id)
        .filter(
          (parcela) =>
            parcela.numeroParcela === compra.parcelaInicial &&
            parcela.competencia === competencia &&
            parcela.canceladoEm === null,
        )
        .map((parcela) => ({
          compraId: compra.id,
          descricao: parcela.descricao,
          meioPagamentoId: parcela.meioPagamentoId,
          qtdParcelas: compra.qtdParcelas,
          parcelaInicial: compra.parcelaInicial,
          valor: parcela.valor,
        })),
    );
  }

  /** Mesmo assert do Drizzle, antes de tocar no estado. */
  async acrescentarParcelaAnterior(compraId: string, nova: ParcelaAnterior): Promise<void> {
    const compra = this.estado.compras.get(compraId);
    const modelo = this.parcelasNoRazao(compraId)[0];
    if (!compra || !modelo) {
      throw new Error(`compra inexistente: ${compraId}`);
    }
    const parcela: Lancamento = {
      ...modelo,
      id: `${compraId}#${nova.numero}`,
      numeroParcela: nova.numero,
      competencia: nova.competencia,
      dataEvento: nova.dataEvento,
      valor: nova.valor,
      pagoEm: null,
      canceladoEm: null,
    };
    const parcelas = [parcela, ...this.parcelasNoRazao(compraId)];
    const soma = somar(
      somarParcelas(parcelas.filter((p) => p.canceladoEm === null)),
      nova.valorAmortizadoAnterior,
    );
    if (soma !== nova.valorTotal) {
      throw new ViolacaoDeConservacao(soma, nova.valorTotal);
    }
    this.estado.movimentos.set(parcela.id, parcela);
    this.estado.compras.set(compraId, {
      ...compra,
      parcelaInicial: nova.numero,
      valorAmortizadoAnterior: nova.valorAmortizadoAnterior,
      valorTotal: nova.valorTotal,
      parcelas,
    });
  }

  private parcelasNoRazao(compraId: string): Lancamento[] {
    return [...this.estado.movimentos.values()]
      .filter((movimento) => movimento.compraId === compraId)
      .sort((a, b) => (a.numeroParcela ?? 0) - (b.numeroParcela ?? 0));
  }

  async salvarComParcelas(
    entrada: EntradaSalvarCompra,
  ): Promise<Result<CompraPersistida, DomainError>> {
    const existente = await this.buscarPorIdempotencyKey(entrada.idempotencyKey);
    if (existente) {
      return ok(existente);
    }

    const { plano, dados } = entrada;
    const soma = somar(somarParcelas(plano.parcelas), plano.valorAmortizadoAnterior);
    if (soma !== plano.valorTotal) {
      return err<DomainError>({
        code: "CONSERVACAO_VIOLADA",
        detalhes: { soma, valorTotal: plano.valorTotal },
      });
    }

    this.sequencia += 1;
    const compraId = `compra-${this.sequencia}`;

    const parcelas: Lancamento[] = [];
    for (const parcela of plano.parcelas) {
      const chave = `${compraId}#${parcela.numero}`;
      if (this.estado.movimentos.has(chave)) {
        throw new ViolacaoDeUnicidade("movimento_compra_parcela_uq");
      }
      const lancamento: Lancamento = {
        id: chave,
        natureza: "DESPESA",
        origem: "PARCELA",
        descricao: dados.descricao,
        competencia: parcela.competencia,
        dataEvento: dados.dataEvento,
        valor: parcela.valor,
        valorPrevisto: null,
        pagoEm: null,
        categoriaId: dados.categoriaId,
        usuarioId: dados.usuarioId,
        meioPagamentoId: dados.meioPagamentoId,
        compraId,
        numeroParcela: parcela.numero,
        recorrenciaId: null,
        canceladoEm: null,
      };
      this.estado.movimentos.set(chave, lancamento);
      parcelas.push(lancamento);
    }

    const compra: CompraPersistida = {
      id: compraId,
      idempotencyKey: entrada.idempotencyKey,
      valorTotal: plano.valorTotal,
      qtdParcelas: dados.qtdParcelas,
      parcelaInicial: dados.parcelaInicial,
      valorAmortizadoAnterior: plano.valorAmortizadoAnterior,
      parcelas,
    };
    this.estado.compras.set(compraId, compra);
    return ok(compra);
  }
}

export class FakeMovimentoRepository implements MovimentoRepository {
  constructor(private readonly estado: EstadoEmMemoria) {}

  private proximoAvulso = 1;

  /** Id sequencial e legível: o teste que falha aponta para `avulso-2`, não
   *  para um uuid que não diz nada.
   *
   *  Com `origemDado`, reproduz o índice parcial único do banco: a mesma fonte
   *  e chave uma segunda vez lança, e nada é gravado. */
  async criarAvulso(entrada: EntradaLancamentoAvulso): Promise<Lancamento> {
    const { origemDado } = entrada;
    if (origemDado) {
      const repetida = [...this.estado.origensDeDado.values()].some(
        (o) => o.fonte === origemDado.fonte && o.chave === origemDado.chave,
      );
      if (repetida) {
        throw new ViolacaoDeUnicidade("movimento_origem_dado_hash_uq");
      }
    }
    const lancamento: Lancamento = {
      id: `avulso-${this.proximoAvulso++}`,
      natureza: entrada.natureza,
      origem: "AVULSO",
      descricao: entrada.descricao,
      competencia: entrada.competencia,
      dataEvento: entrada.dataEvento,
      valor: entrada.valor,
      valorPrevisto: null,
      pagoEm: entrada.pagoEm,
      categoriaId: entrada.categoriaId,
      usuarioId: entrada.usuarioId,
      meioPagamentoId: entrada.meioPagamentoId,
      compraId: null,
      numeroParcela: null,
      recorrenciaId: null,
      canceladoEm: null,
    };
    this.estado.movimentos.set(lancamento.id, lancamento);
    if (origemDado) {
      this.estado.origensDeDado.set(lancamento.id, origemDado);
    }
    return lancamento;
  }

  async listarPorCompetencia(competencia: Competencia): Promise<ReadonlyArray<Lancamento>> {
    return [...this.estado.movimentos.values()].filter(
      (m) => m.competencia === competencia && m.canceladoEm === null,
    );
  }

  /** Mesmo filtro e mesma ordem do `BETWEEN` do Drizzle (HORIZ-03, AC 2). */
  async listarEntre(inicio: Competencia, fim: Competencia): Promise<ReadonlyArray<Lancamento>> {
    return [...this.estado.movimentos.values()]
      .filter(
        (m) =>
          m.canceladoEm === null &&
          compararCompetencias(m.competencia, inicio) >= 0 &&
          compararCompetencias(m.competencia, fim) <= 0,
      )
      .sort(
        (a, b) =>
          compararCompetencias(a.competencia, b.competencia) ||
          a.dataEvento.localeCompare(b.dataEvento) ||
          a.id.localeCompare(b.id),
      );
  }

  async buscarPorId(id: string): Promise<Lancamento | null> {
    return this.estado.movimentos.get(id) ?? null;
  }

  /** Mesmas três condições do `WHERE` do Drizzle. */
  async cancelar(id: string, canceladoEm: string): Promise<boolean> {
    const atual = this.estado.movimentos.get(id);
    if (atual?.origem !== "AVULSO" || atual.canceladoEm !== null) {
      return false;
    }
    this.estado.movimentos.set(id, { ...atual, canceladoEm });
    return true;
  }

  /** Cancelado não se marca como pago, igual ao `WHERE` do Drizzle (AVUL-04). */
  async marcarPagamento(id: string, pagoEm: string | null): Promise<void> {
    const atual = this.estado.movimentos.get(id);
    if (!atual || atual.canceladoEm !== null) {
      return;
    }
    this.estado.movimentos.set(id, { ...atual, pagoEm });
  }

  /**
   * Reproduz a restrição `(recorrencia, competência)` do banco, que é o que
   * torna a materialização idempotente. Um fake que aceitasse a segunda
   * ocorrência deixaria o caso de uso passar no teste e duplicar em produção.
   */
  async materializarOcorrencias(
    ocorrencias: ReadonlyArray<OcorrenciaParaMaterializar>,
  ): Promise<number> {
    let criadas = 0;
    for (const o of ocorrencias) {
      const jaExiste = [...this.estado.movimentos.values()].some(
        (m) => m.recorrenciaId === o.recorrenciaId && m.competencia === o.competencia,
      );
      if (jaExiste) {
        continue;
      }
      // O tamanho do mapa sozinho repetiria o id depois de uma remoção.
      let numero = this.estado.movimentos.size + 1;
      while (this.estado.movimentos.has(`mov-rec-${numero}`)) {
        numero += 1;
      }
      const id = `mov-rec-${numero}`;
      this.estado.movimentos.set(id, {
        id,
        natureza: o.natureza,
        origem: "RECORRENCIA",
        descricao: o.descricao,
        competencia: o.competencia,
        dataEvento: o.dataEvento,
        valor: o.valorPrevisto,
        valorPrevisto: o.valorPrevisto,
        pagoEm: null,
        categoriaId: o.categoriaId,
        usuarioId: o.usuarioId,
        meioPagamentoId: o.meioPagamentoId,
        compraId: null,
        numeroParcela: null,
        recorrenciaId: o.recorrenciaId,
        canceladoEm: null,
      });
      criadas += 1;
    }
    return criadas;
  }

  /**
   * Aqui o filtro é a **própria** `ocorrenciaProtegida`, e não uma tradução
   * dela. O repositório real usa `WHERE`, e é o teste de concordância que
   * prende os dois à mesma definição.
   */
  async atualizarPrevistoNaoProtegido(
    recorrenciaId: string,
    desde: Competencia,
    valorPrevisto: Cents,
  ): Promise<void> {
    for (const [id, atual] of this.estado.movimentos) {
      if (atual.recorrenciaId !== recorrenciaId) {
        continue;
      }
      if (compararCompetencias(atual.competencia, desde) < 0) {
        continue;
      }
      if (ocorrenciaProtegida(atual)) {
        continue;
      }
      this.estado.movimentos.set(id, { ...atual, valor: valorPrevisto, valorPrevisto });
    }
  }

  async confirmarValorReal(id: string, valor: Cents): Promise<void> {
    const atual = this.estado.movimentos.get(id);
    if (!atual) {
      return;
    }
    this.estado.movimentos.set(id, { ...atual, valor });
  }

  async removerNaoPagasDaRecorrencia(recorrenciaId: string, desde: Competencia): Promise<void> {
    for (const [id, atual] of this.estado.movimentos) {
      if (atual.recorrenciaId !== recorrenciaId || atual.pagoEm !== null) {
        continue;
      }
      if (compararCompetencias(atual.competencia, desde) >= 0) {
        this.estado.movimentos.delete(id);
      }
    }
  }

  /** Os cinco campos e a data, nada de valor nem de pagamento, como o Drizzle. */
  async atualizarOcorrenciasDaSerie(recorrenciaId: string, campos: CamposDaSerie): Promise<number> {
    let alteradas = 0;
    for (const [id, atual] of this.estado.movimentos) {
      if (atual.recorrenciaId !== recorrenciaId) {
        continue;
      }
      this.estado.movimentos.set(id, {
        ...atual,
        descricao: campos.descricao,
        categoriaId: campos.categoriaId,
        meioPagamentoId: campos.meioPagamentoId,
        usuarioId: campos.usuarioId,
        dataEvento: dataDeVencimento(atual.competencia, campos.diaVencimento),
      });
      alteradas += 1;
    }
    return alteradas;
  }

  /** Só a categoria, e só deste id, como o `UPDATE ... WHERE id` do Drizzle. */
  async trocarCategoria(id: string, categoriaId: string | null): Promise<void> {
    const atual = this.estado.movimentos.get(id);
    if (!atual) {
      return;
    }
    this.estado.movimentos.set(id, { ...atual, categoriaId });
  }

  /** Só o avulso não cancelado, como o `WHERE` do Drizzle. */
  async editarAvulso(id: string, campos: Partial<CamposDoAvulso>): Promise<void> {
    const atual = this.estado.movimentos.get(id);
    if (atual?.origem === "AVULSO" && atual.canceladoEm === null) {
      this.estado.movimentos.set(id, { ...atual, ...campos });
    }
  }

  async ocorrenciasDoMes(competencia: Competencia): Promise<ReadonlyArray<Lancamento>> {
    return [...this.estado.movimentos.values()].filter(
      (m) => m.origem === "RECORRENCIA" && m.competencia === competencia,
    );
  }

  /** Só a não paga e não cancelada, como o `WHERE` do Drizzle. */
  async cancelarOcorrencia(
    recorrenciaId: string,
    competencia: Competencia,
    canceladoEm: string,
  ): Promise<void> {
    for (const atual of await this.ocorrenciasDoMes(competencia)) {
      if (
        atual.recorrenciaId === recorrenciaId &&
        atual.pagoEm === null &&
        atual.canceladoEm === null
      ) {
        this.estado.movimentos.set(atual.id, { ...atual, canceladoEm });
      }
    }
  }

  async reativarOcorrencia(
    recorrenciaId: string,
    competencia: Competencia,
    valor: Cents,
  ): Promise<void> {
    for (const atual of await this.ocorrenciasDoMes(competencia)) {
      if (atual.recorrenciaId === recorrenciaId) {
        this.estado.movimentos.set(atual.id, { ...atual, valor, canceladoEm: null });
      }
    }
  }
}

export class FakeCadastroRepository implements CadastroRepository, EdicaoDeMeioRepository {
  private proximaCategoria = 1;

  constructor(private readonly estado: EstadoEmMemoria) {}

  async listarUsuarios(): Promise<ReadonlyArray<Usuario>> {
    return [...this.estado.usuarios];
  }

  async listarMeiosDePagamentoDisponiveis(): Promise<ReadonlyArray<MeioPagamento>> {
    return this.estado.meiosDePagamento.filter((m) => m.arquivadoEm === null);
  }

  async buscarMeioDePagamento(id: string): Promise<MeioPagamento | null> {
    return this.estado.meiosDePagamento.find((m) => m.id === id) ?? null;
  }

  async listarCategoriasDisponiveis(): Promise<ReadonlyArray<Categoria>> {
    return this.estado.categorias.filter((c) => c.arquivadaEm === null);
  }

  /** Ignora caixa e acha só entre os ativos, igual ao `lower()` e ao `IS NULL` do Drizzle. */
  async buscarMeioDePagamentoAtivoPorNome(nome: string): Promise<MeioPagamento | null> {
    const alvo = nome.toLowerCase();
    return (
      this.estado.meiosDePagamento.find(
        (m) => m.arquivadoEm === null && m.nome.toLowerCase() === alvo,
      ) ?? null
    );
  }

  /**
   * Os dois `CHECK` dos dias de `meio_pagamento` lançam aqui como lançam no
   * Postgres, e o id inexistente lança como o `UPDATE` sem linha do Drizzle.
   * Em todos os casos, nada é gravado.
   */
  async atualizarMeioDePagamento(id: string, mudancas: MudancasDoMeio): Promise<MeioPagamento> {
    const indice = this.estado.meiosDePagamento.findIndex((m) => m.id === id);
    const atual = this.estado.meiosDePagamento[indice];
    if (!atual) {
      throw new Error("update de meio_pagamento não retornou linha");
    }
    const nome = mudancas.nome ?? atual.nome;
    let gravado: MeioPagamento;
    if (atual.tipo === "CARTAO_CREDITO") {
      const diaFechamento = mudancas.diaFechamento ?? atual.diaFechamento;
      const diaVencimento = mudancas.diaVencimento ?? atual.diaVencimento;
      if (!diaDoCiclo(diaFechamento) || !diaDoCiclo(diaVencimento)) {
        throw new Error("violação de CHECK: meio_pagamento_dias_validos");
      }
      gravado = { ...atual, nome, diaFechamento, diaVencimento };
    } else {
      if (mudancas.diaFechamento !== undefined || mudancas.diaVencimento !== undefined) {
        throw new Error("violação de CHECK: meio_pagamento_cartao_tem_ciclo");
      }
      gravado = { ...atual, nome };
    }
    this.estado.meiosDePagamento[indice] = gravado;
    return gravado;
  }

  async buscarCategoria(id: string): Promise<Categoria | null> {
    return this.estado.categorias.find((c) => c.id === id) ?? null;
  }

  /** Sem filtro de arquivado, igual ao Drizzle (BLOCO-01, AC 6). */
  async idsDeMeiosComFatura(): Promise<ReadonlySet<string>> {
    return new Set(
      this.estado.meiosDePagamento.filter((m) => m.tipo === "CARTAO_CREDITO").map((m) => m.id),
    );
  }

  /** Ignora caixa e não filtra arquivada, igual ao `lower()` do Drizzle. */
  async buscarCategoriaPorNome(nome: string): Promise<Categoria | null> {
    const alvo = nome.toLowerCase();
    return this.estado.categorias.find((c) => c.nome.toLowerCase() === alvo) ?? null;
  }

  async criarCategoria(nova: {
    readonly nome: string;
    readonly arquivadaEm: null;
  }): Promise<Categoria> {
    const categoria: Categoria = {
      id: `categoria-${this.proximaCategoria++}`,
      nome: nova.nome,
      arquivadaEm: nova.arquivadaEm,
      cor: null,
    };
    this.estado.categorias.push(categoria);
    return categoria;
  }

  async reativarCategoria(id: string): Promise<Categoria> {
    const indice = this.estado.categorias.findIndex((c) => c.id === id);
    const atual = this.estado.categorias[indice];
    if (!atual) {
      throw new Error(`categoria inexistente: ${id}`);
    }
    const reativada: Categoria = { ...atual, arquivadaEm: null };
    this.estado.categorias[indice] = reativada;
    return reativada;
  }

  async listarTodasAsCategorias(): Promise<ReadonlyArray<Categoria>> {
    return [...this.estado.categorias];
  }
}

/**
 * Registro da importação em memória. A competência repetida lança como a
 * unicidade de `importacao.competencia`, e as decisões entram por upsert em
 * `(tipo, chave)`, como `importacao_decisao`.
 */
export class FakeImportacaoRepository implements ImportacaoRepository {
  constructor(private readonly estado: EstadoEmMemoria) {}

  async ultimaCompetenciaImportada(): Promise<Competencia | null> {
    let ultima: Competencia | null = null;
    for (const { competencia } of this.estado.importacoes) {
      if (ultima === null || compararCompetencias(competencia, ultima) > 0) {
        ultima = competencia;
      }
    }
    return ultima;
  }

  /** Avulso cancelado conta: a linha continua em `movimento` (IMP-02 AC 6). */
  async haLancamentoCompraOuRecorrencia(): Promise<boolean> {
    return (
      this.estado.movimentos.size > 0 ||
      this.estado.compras.size > 0 ||
      this.estado.recorrencias.size > 0
    );
  }

  async decisoesLembradas(): Promise<DecisoesDaImportacao> {
    return {
      meios: new Map(this.estado.decisoes.meios),
      entradas: new Map(this.estado.decisoes.entradas),
    };
  }

  async registrar(importacao: ImportacaoRegistrada, decisoes: DecisoesDaImportacao): Promise<void> {
    if (this.estado.importacoes.some((i) => i.competencia === importacao.competencia)) {
      throw new ViolacaoDeUnicidade("importacao_competencia_unique");
    }
    this.estado.importacoes.push(importacao);
    this.lembrar(decisoes);
  }

  async competenciasImportadas(): Promise<ReadonlyArray<Competencia>> {
    return this.estado.importacoes.map((i) => i.competencia).sort(compararCompetencias);
  }

  async registrarReenvio(
    importacao: ImportacaoRegistrada,
    decisoes: DecisoesDaImportacao,
  ): Promise<void> {
    const indice = this.estado.importacoes.findIndex(
      (i) => i.competencia === importacao.competencia,
    );
    if (indice === -1) {
      throw new Error(`reenvio de mês sem importação: ${importacao.competencia}`);
    }
    this.estado.importacoes[indice] = importacao;
    this.lembrar(decisoes);
  }

  async origemDaPlanilha(competencia: Competencia): Promise<OrigemDaPlanilha> {
    return {
      recorrencias: new Set(this.estado.daPlanilha.recorrencias),
      compras: new Set(this.estado.daPlanilha.compras),
      avulsos: new Set(
        [...this.estado.origensDeDado.keys()].filter(
          (id) => this.estado.movimentos.get(id)?.competencia === competencia,
        ),
      ),
    };
  }

  async marcarOrigem(criados: {
    readonly recorrencias: ReadonlyArray<string>;
    readonly compras: ReadonlyArray<string>;
  }): Promise<void> {
    for (const id of criados.recorrencias) {
      this.estado.daPlanilha.recorrencias.add(id);
    }
    for (const id of criados.compras) {
      this.estado.daPlanilha.compras.add(id);
    }
  }

  private lembrar(decisoes: DecisoesDaImportacao): void {
    for (const [chave, meioPagamentoId] of decisoes.meios) {
      this.estado.decisoes.meios.set(chave, meioPagamentoId);
    }
    for (const [chave, decisao] of decisoes.entradas) {
      this.estado.decisoes.entradas.set(chave, decisao);
    }
  }
}

/**
 * Executa a operação sobre os fakes, **sem rollback**: desfazer é prova de
 * integração, contra Postgres real. Aqui o que importa é que todos os
 * repositórios vejam o mesmo estado.
 */
export class FakeTransacaoDaImportacao implements TransacaoDaImportacao {
  constructor(private readonly repos: RepositoriosDaImportacao) {}

  executar<T>(operacao: (repos: RepositoriosDaImportacao) => Promise<T>): Promise<T> {
    return operacao(this.repos);
  }
}

/**
 * A transação genérica sobre os fakes, também **sem rollback**, pela mesma
 * razão da importação: desfazer é prova de integração, em `transacao.integration.test.ts`.
 */
export class FakeTransacao implements Transacao {
  constructor(private readonly repos: RepositoriosTransacionais) {}

  executar<T>(operacao: (repos: RepositoriosTransacionais) => Promise<T>): Promise<T> {
    return operacao(this.repos);
  }
}

export interface Fakes {
  readonly estado: EstadoEmMemoria;
  readonly compras: FakeCompraRepository;
  readonly movimentos: FakeMovimentoRepository;
  readonly cadastros: FakeCadastroRepository;
  readonly recorrencias: FakeRecorrenciaRepository;
  readonly importacoes: FakeImportacaoRepository;
  /** Entrega à operação os mesmos repositórios acima, sobre o mesmo estado. */
  readonly transacao: FakeTransacaoDaImportacao;
}

export function criarFakes(estado: EstadoEmMemoria = criarEstadoEmMemoria()): Fakes {
  const repos = {
    compras: new FakeCompraRepository(estado),
    movimentos: new FakeMovimentoRepository(estado),
    cadastros: new FakeCadastroRepository(estado),
    recorrencias: new FakeRecorrenciaRepository(estado),
    importacoes: new FakeImportacaoRepository(estado),
  };
  return { estado, ...repos, transacao: new FakeTransacaoDaImportacao(repos) };
}

/**
 * Recorrência em memória.
 *
 * Ele existe para os casos de uso rodarem sem banco, e só vale enquanto se
 * comportar como o Drizzle nos pontos que eles observam: versões ordenadas,
 * vigência repetida substituindo, e encerrar sem apagar. Os mesmos três pontos
 * são asserados contra Postgres real no teste de integração do repositório —
 * é esse par que impede este fake de virar uma ficção conveniente.
 */
export class FakeRecorrenciaRepository implements RecorrenciaRepository {
  private proximoId = 1;

  constructor(private readonly estado: EstadoEmMemoria) {}

  async listarComVersoes(): Promise<ReadonlyArray<RecorrenciaComVersoes>> {
    return [...this.estado.recorrencias.values()];
  }

  async criar(entrada: EntradaCriarRecorrencia): Promise<Recorrencia> {
    const recorrencia: Recorrencia = {
      ...entrada.dados,
      id: `rec-${this.proximoId++}`,
      encerradaEm: null,
    };
    this.estado.recorrencias.set(recorrencia.id, {
      recorrencia,
      versoes: [
        { vigenteDesde: entrada.dados.competenciaInicio, valorPrevisto: entrada.valorInicial },
      ],
    });
    return recorrencia;
  }

  async registrarVersao(
    recorrenciaId: string,
    vigenteDesde: Competencia,
    valorPrevisto: Cents,
  ): Promise<void> {
    const atual = this.estado.recorrencias.get(recorrenciaId);
    if (!atual) {
      return;
    }
    const semAVigencia = atual.versoes.filter((v) => v.vigenteDesde !== vigenteDesde);
    this.estado.recorrencias.set(recorrenciaId, {
      ...atual,
      versoes: [...semAVigencia, { vigenteDesde, valorPrevisto }].sort((a, b) =>
        compararCompetencias(a.vigenteDesde, b.vigenteDesde),
      ),
    });
  }

  async encerrar(
    recorrenciaId: string,
    competenciaFim: Competencia,
    encerradaEm: string,
  ): Promise<void> {
    const atual = this.estado.recorrencias.get(recorrenciaId);
    if (!atual) {
      return;
    }
    this.estado.recorrencias.set(recorrenciaId, {
      ...atual,
      recorrencia: { ...atual.recorrencia, competenciaFim, encerradaEm },
    });
  }

  async buscarComVersoes(recorrenciaId: string): Promise<RecorrenciaComVersoes | null> {
    return this.estado.recorrencias.get(recorrenciaId) ?? null;
  }

  async atualizarSerie(recorrenciaId: string, campos: CamposDaSerie): Promise<void> {
    this.alterar(recorrenciaId, {
      descricao: campos.descricao,
      diaVencimento: campos.diaVencimento,
      meioPagamentoId: campos.meioPagamentoId,
      categoriaId: campos.categoriaId,
      usuarioId: campos.usuarioId,
    });
  }

  async reabrir(recorrenciaId: string): Promise<void> {
    this.alterar(recorrenciaId, { competenciaFim: null, encerradaEm: null });
  }

  async estenderFim(recorrenciaId: string, competenciaFim: Competencia): Promise<void> {
    this.alterar(recorrenciaId, { competenciaFim });
  }

  /** Silencioso para id inexistente, como o `UPDATE ... WHERE id` do Drizzle. */
  private alterar(recorrenciaId: string, campos: Partial<Recorrencia>): void {
    const atual = this.estado.recorrencias.get(recorrenciaId);
    if (!atual) {
      return;
    }
    this.estado.recorrencias.set(recorrenciaId, {
      ...atual,
      recorrencia: { ...atual.recorrencia, ...campos },
    });
  }
}
