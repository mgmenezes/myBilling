import type {
  CamposDaSerie,
  CamposDoAvulso,
  CamposDoLancamento,
  Categoria,
  Cents,
  CodigoErro,
  Competencia,
  CompraVigente,
  DecisoesDaImportacao,
  DomainError,
  Lancamento,
  MeioPagamento,
  MudancasDoMeio,
  Natureza,
  ParcelaDaCompra,
  PlanoParcelamento,
  PoliticaResiduo,
  Recorrencia,
  Result,
  VersaoRecorrencia,
} from "@/domain";

/**
 * Ports de persistência. **Fronteira da aplicação** (AD-006): tudo aqui é
 * tipo de domínio. Nenhuma assinatura menciona Drizzle, `Pool`, linha de
 * banco ou qualquer detalhe de SQL — a infraestrutura mapeia linha para
 * tipo de domínio, nunca o contrário.
 *
 * O caso de uso depende desta interface; trocar o repositório concreto pelo
 * fake em memória de T32 não exige alterar nenhum caso de uso.
 */

/**
 * Pessoa dona do lançamento. É classificação, não permissão: ambos leem e
 * escrevem tudo (AD-007). Vive aqui e não no domínio porque o domínio só
 * precisa do `usuarioId`.
 */
export interface Usuario {
  readonly id: string;
  readonly nome: string;
  readonly email: string;
}

/** Os campos descritivos da compra. O dinheiro vem todo no plano. */
export interface DadosCompra {
  readonly descricao: string;
  readonly modo: "TOTAL" | "VALOR_PARCELA";
  readonly politicaResiduo: PoliticaResiduo;
  /** Competência da parcela 1, mesmo quando a compra já está em andamento. */
  readonly competenciaCompra: Competencia;
  readonly qtdParcelas: number;
  /** 1 por padrão; 8 no caso `8/10` (AD-005). */
  readonly parcelaInicial: number;
  readonly categoriaId: string | null;
  readonly usuarioId: string;
  readonly meioPagamentoId: string;
  readonly dataEvento: string;
}

export interface EntradaSalvarCompra {
  /** Gerada no cliente ao abrir o formulário, não ao submeter (PARC-05, AC 9). */
  readonly idempotencyKey: string;
  readonly dados: DadosCompra;
  readonly plano: PlanoParcelamento;
}

export interface CompraPersistida {
  readonly id: string;
  readonly idempotencyKey: string;
  readonly valorTotal: Cents;
  readonly qtdParcelas: number;
  readonly parcelaInicial: number;
  /** Soma das parcelas anteriores à inicial; fica fora de todo somatório (AD-005). */
  readonly valorAmortizadoAnterior: Cents;
  readonly parcelas: ReadonlyArray<Lancamento>;
}

/**
 * Lançada por `CompraRepository.reprecificar` quando o total informado não
 * fecha com o amortizado mais a soma das parcelas gravadas. Nada fica gravado.
 *
 * É exceção, e não `Result`, porque o total vem de `reprecificarAPartirDe`,
 * que já conserva a soma: se ela não fecha no banco, é defeito, e a transação
 * da importação precisa voltar atrás inteira.
 */
export class ViolacaoDeConservacao extends Error {
  readonly code = "CONSERVACAO_VIOLADA" satisfies CodigoErro;

  constructor(
    readonly soma: number,
    readonly valorTotal: number,
  ) {
    super(`conservação violada: ${soma} != ${valorTotal}`);
    this.name = "ViolacaoDeConservacao";
  }
}

/** Compra cuja primeira parcela gravada cai numa competência (REEN-03 AC 4). */
export interface CompraComInicio {
  readonly compraId: string;
  readonly descricao: string;
  readonly meioPagamentoId: string;
  readonly qtdParcelas: number;
  readonly parcelaInicial: number;
  /** Valor da parcela inicial. */
  readonly valor: Cents;
}

/** A parcela que entra antes da inicial, com o amortizado e o total já refeitos. */
export interface ParcelaAnterior {
  readonly numero: number;
  readonly competencia: Competencia;
  readonly dataEvento: string;
  readonly valor: Cents;
  readonly valorAmortizadoAnterior: Cents;
  readonly valorTotal: Cents;
}

/** As parcelas não canceladas de uma compra, com a quantidade do plano (o "de 4"). */
export type CompraVigenteComQtd = CompraVigente & { readonly qtdParcelas: number };

export interface CompraRepository {
  /**
   * Grava o plano e as N parcelas em **uma única transação**, com assert de
   * conservação antes do commit. Falha ao inserir qualquer parcela reverte
   * tudo, sem deixar a compra órfã (PARC-05, AC 8). Reenvio com a mesma
   * chave devolve a compra existente, sem alterar a contagem de parcelas
   * (PARC-05, AC 9).
   */
  salvarComParcelas(entrada: EntradaSalvarCompra): Promise<Result<CompraPersistida, DomainError>>;
  buscarPorIdempotencyKey(idempotencyKey: string): Promise<CompraPersistida | null>;
  /**
   * Quantidade total de parcelas de cada compra informada.
   *
   * O lançamento guarda o número da parcela, mas não o total: `qtd_parcelas`
   * vive no plano, que é a única coisa que ele sabe sobre a compra. Sem esta
   * leitura, a tela mostraria "parcela 8" sem o "de 10" — e o usuário não
   * teria como saber quantas ainda faltam (PARC-08, AC 7).
   *
   * Devolve um mapa por id; ids sem compra correspondente simplesmente não
   * aparecem nele.
   */
  totaisDeParcelas(compraIds: ReadonlyArray<string>): Promise<ReadonlyMap<string, number>>;
  /**
   * A compra com as parcelas não canceladas, em ordem de número; `null` se não
   * existe. A parcela excluída não volta para a importação (AD-027).
   */
  buscarPorId(compraId: string): Promise<CompraPersistida | null>;
  /**
   * Grava o valor novo de cada parcela informada e o total da compra, numa
   * transação, e confere a conservação **no banco**: amortizado + soma das
   * parcelas não canceladas tem que dar `valorTotal` (IMP-07 AC 10; AD-027).
   * Parcela cancelada não recebe valor novo. Se não fechar, lança
   * `ViolacaoDeConservacao` e nada fica gravado.
   */
  reprecificar(
    compraId: string,
    parcelas: ReadonlyArray<ParcelaDaCompra>,
    valorTotal: Cents,
  ): Promise<void>;
  /**
   * Grava a categoria (ou a ausência dela) na compra e em **todas** as parcelas,
   * da primeira à última, numa transação (TRC-03 AC 3 e 5). Não toca em valor,
   * número, data nem pagamento de nenhuma.
   */
  trocarCategoria(compraId: string, categoriaId: string | null): Promise<void>;
  /**
   * Grava os campos informados na compra e em **todas** as parcelas, pagas
   * inclusive, numa transação (EDL-01 AC 3). Campo ausente não é tocado, nem
   * valor, número, mês, pagamento ou cancelamento. A data só existe nas
   * parcelas: a compra guarda o mês da primeira.
   */
  editarDados(compraId: string, campos: Partial<CamposDoLancamento>): Promise<void>;
  /**
   * Amortizado, quantidade do plano e as parcelas **não canceladas** de cada
   * compra informada, em ordem de número, numa consulta. É o que a lista do mês
   * usa para o "n/t", o "faltam" e o aviso de exclusão (EXC-02, EXC-04 AC 5).
   * Id sem compra fica fora do mapa; compra sem parcela vigente entra com a
   * lista vazia.
   */
  parcelasVigentes(
    compraIds: ReadonlyArray<string>,
  ): Promise<ReadonlyMap<string, CompraVigenteComQtd>>;
  /**
   * Cancela as parcelas de `numeros` que não estão pagas nem canceladas, grava
   * `valorTotal` na compra e confere a conservação **no banco**, numa
   * transação: amortizado + soma das não canceladas tem que dar `valorTotal`
   * (EXC-03 ACs 1 a 4 e 6; AD-027). Parcela paga na lista não é cancelada, e o
   * assert então falha: lança `ViolacaoDeConservacao` e nada fica gravado.
   */
  excluirParcelas(
    compraId: string,
    numeros: ReadonlyArray<number>,
    valorTotal: Cents,
    canceladoEm: string,
  ): Promise<void>;
  /** As compras cuja parcela inicial, não cancelada, cai na competência. */
  comecamEm(competencia: Competencia): Promise<ReadonlyArray<CompraComInicio>>;
  /**
   * Põe no razão a parcela que vem antes da inicial e grava a parcela inicial,
   * o amortizado e o total novos, numa transação, com o mesmo assert de
   * conservação de `reprecificar` (REEN-03 AC 4 e 6). A parcela nova herda da
   * compra descrição, categoria, pessoa e meio.
   */
  acrescentarParcelaAnterior(compraId: string, parcela: ParcelaAnterior): Promise<void>;
}

/** Uma ocorrência de recorrência pronta para virar linha de `movimento`. */
export interface OcorrenciaParaMaterializar {
  readonly recorrenciaId: string;
  readonly natureza: Natureza;
  readonly descricao: string;
  readonly competencia: Competencia;
  readonly dataEvento: string;
  readonly valorPrevisto: Cents;
  readonly categoriaId: string | null;
  readonly usuarioId: string;
  readonly meioPagamentoId: string;
}

/**
 * Um lançamento avulso pronto para virar linha de `movimento`.
 *
 * Não carrega `origem`, `compraId`, `numeroParcela` nem `recorrenciaId`: o
 * repositório fixa `origem = 'AVULSO'` e deixa os vínculos nulos, que é o que
 * os `CHECK` bicondicionais exigem. Deixá-los na entrada abriria a porta para
 * um avulso com vínculo de parcela, que é exatamente o que o banco proíbe.
 */
export interface EntradaLancamentoAvulso {
  readonly natureza: Natureza;
  readonly descricao: string;
  readonly competencia: Competencia;
  readonly dataEvento: string;
  readonly valor: Cents;
  /** `'YYYY-MM-DD'` quando o dinheiro já se moveu; `null` enquanto é previsto. */
  readonly pagoEm: string | null;
  readonly categoriaId: string | null;
  readonly usuarioId: string;
  readonly meioPagamentoId: string;
  /**
   * Só na linha importada: vira `origem_dado` e `origem_hash`, e o índice
   * parcial único recusa a mesma chave duas vezes (IMP-03 AC 8). Sem ela, as
   * duas colunas ficam nulas e nada é deduplicado.
   */
  readonly origemDado?: { readonly fonte: "PLANILHA"; readonly chave: string };
}

export interface MovimentoRepository {
  /** Apenas lançamentos daquela competência que não foram cancelados. */
  listarPorCompetencia(competencia: Competencia): Promise<ReadonlyArray<Lancamento>>;
  /**
   * Os não cancelados com competência entre `inicio` e `fim`, **inclusive as
   * duas pontas**, na ordem de competência, data do evento e id (HORIZ-03,
   * ACs 1 e 2). `fim` anterior a `inicio` devolve vazio (AC 3).
   *
   * Existe para a janela da projeção ser lida numa consulta: doze meses em
   * laço de `listarPorCompetencia` são doze idas ao banco por abertura de
   * página, o custo que AD-008 manda evitar.
   */
  listarEntre(inicio: Competencia, fim: Competencia): Promise<ReadonlyArray<Lancamento>>;
  /**
   * Grava um lançamento avulso: **um `INSERT`, sem transação** (AVUL-01, AC 1).
   *
   * Não há chave de idempotência, ao contrário da compra parcelada. Dois Pix de
   * R$ 50 no mesmo dia são dois Pix, e deduplicar aqui impediria o caso legítimo
   * para prevenir um clique duplo que o estado do botão já evita.
   */
  criarAvulso(entrada: EntradaLancamentoAvulso): Promise<Lancamento>;
  /**
   * Cancela um lançamento preenchendo `cancelado_em`. A linha **fica**: toda
   * soma já ignora cancelado (`vigente()` em `resumo-mensal.ts`), e `DELETE`
   * físico perderia auditoria e abriria a porta para apagar parcela por engano.
   *
   * O `WHERE` repete a regra de `cancelamentoPermitido` — só `AVULSO`, e só se
   * ainda não cancelado — e há teste de concordância entre os dois. Sem ele a
   * função de domínio vira dívida e o SQL vira a única verdade.
   *
   * Devolve `true` se alguma linha mudou. `false` cobre três casos que o
   * chamador distingue consultando antes: id inexistente, origem não cancelável
   * e já cancelado (AVUL-03, AC 4).
   */
  cancelar(id: string, canceladoEm: string): Promise<boolean>;
  buscarPorId(id: string): Promise<Lancamento | null>;
  /**
   * `pagoEm` em `'YYYY-MM-DD'`; `null` desfaz a marcação (MOV-06, AC 1).
   *
   * **Não alcança lançamento cancelado** (AVUL-04): ele não aparece em lista
   * nenhuma, e uma linha invisível com data de pagamento é estado pior que
   * inútil.
   */
  marcarPagamento(id: string, pagoEm: string | null): Promise<void>;
  /**
   * Cria as ocorrências que ainda não existem, **ignorando as que já existem**.
   * Devolve quantas foram criadas de fato.
   *
   * A idempotência é da restrição única `(recorrencia, competência)`, e não de
   * uma consulta prévia: a materialização roda durante a leitura da página, e
   * "consultar e depois inserir" perderia a corrida entre dois carregamentos
   * simultâneos (FIXO-02, AC 2).
   */
  materializarOcorrencias(ocorrencias: ReadonlyArray<OcorrenciaParaMaterializar>): Promise<number>;
  /**
   * Propaga um valor previsto novo a partir de uma competência, **pulando o
   * que está protegido** — pago ou com valor já confirmado (FIXO-03, AC 3).
   *
   * A definição de protegido é `ocorrenciaProtegida`, no domínio. Aqui ela
   * vira `WHERE`, e um teste de concordância exige que os dois concordem.
   */
  atualizarPrevistoNaoProtegido(
    recorrenciaId: string,
    desde: Competencia,
    valorPrevisto: Cents,
  ): Promise<void>;
  /**
   * Grava o valor que a conta realmente veio, **preservando o previsto**
   * (FIXO-04, AC 1). Os dois convivem: é a diferença entre eles que permite
   * comparar o planejado com o realizado.
   *
   * Não marca como pago. Confirmar quanto veio e registrar que saiu da conta
   * são gestos diferentes, ainda que costumem acontecer juntos.
   */
  confirmarValorReal(id: string, valor: Cents): Promise<void>;
  /**
   * Apaga as ocorrências **não pagas** de uma recorrência, da competência
   * informada em diante (FIXO-06, AC 2). As pagas ficam: cancelar a internet
   * não pode apagar o que já foi pago por ela.
   */
  removerNaoPagasDaRecorrencia(recorrenciaId: string, desde: Competencia): Promise<void>;
  /**
   * Grava os cinco campos da série em **todas** as ocorrências do fixo, das
   * competências passadas inclusive (EDF-02 AC 1). A data de cada uma é
   * recalculada por `dataDeVencimento` com o dia novo, limitado ao fim do mês
   * dela (EDF-02 AC 2).
   *
   * Nunca toca em valor, valor previsto, `pago_em` nem `cancelado_em`: o que
   * foi pago continua pago, na mesma data, e o valor confirmado continua o da
   * conta que chegou (EDF-02 AC 3). Devolve quantas ocorrências foram escritas.
   */
  atualizarOcorrenciasDaSerie(recorrenciaId: string, campos: CamposDaSerie): Promise<number>;
  /**
   * Grava a categoria (ou a ausência dela) **só** neste lançamento, pelo id: um
   * gasto de mesma descrição no mesmo mês fica como estava (TRC-03 AC 4 e 5).
   * Não toca em valor, previsto, data, pagamento nem cancelamento.
   */
  trocarCategoria(id: string, categoriaId: string | null): Promise<void>;
  /**
   * Grava os campos informados **só** neste avulso (EDL-01 AC 1). Campo ausente
   * não é tocado. O mês não está entre eles: a edição não muda um lançamento de
   * mês (AC 2). Parcela, ocorrência de fixo e cancelado não são alcançados.
   */
  editarAvulso(id: string, campos: Partial<CamposDoAvulso>): Promise<void>;
  /** As ocorrências de fixo da competência, **inclusive as canceladas** (REEN-02 AC 6). */
  ocorrenciasDoMes(competencia: Competencia): Promise<ReadonlyArray<Lancamento>>;
  /**
   * Tira o fixo de um mês só (REEN-02 AC 4). A linha cancelada continua
   * ocupando `(recorrência, competência)`, e é isso que impede a materialização
   * de recriá-la. Ocorrência paga ou já cancelada não muda.
   */
  cancelarOcorrencia(
    recorrenciaId: string,
    competencia: Competencia,
    canceladoEm: string,
  ): Promise<void>;
  /** Desfaz o cancelamento e grava o valor do mês; o previsto fica (REEN-02 AC 6). */
  reativarOcorrencia(recorrenciaId: string, competencia: Competencia, valor: Cents): Promise<void>;
}

/** Os campos descritivos da recorrência. O valor vem separado, na versão. */
export type DadosRecorrencia = Omit<Recorrencia, "id" | "encerradaEm">;

export interface EntradaCriarRecorrencia {
  readonly dados: DadosRecorrencia;
  /** Vira a versão vigente a partir de `competenciaInicio`. */
  readonly valorInicial: Cents;
}

/**
 * Uma recorrência com o histórico de valores dela. Vêm juntas porque nenhum
 * consumidor precisa de uma sem a outra: sem versão não há valor, e uma versão
 * solta não diz de quem é.
 */
export interface RecorrenciaComVersoes {
  readonly recorrencia: Recorrencia;
  /** Ordenadas por vigência crescente. */
  readonly versoes: ReadonlyArray<VersaoRecorrencia>;
}

export interface RecorrenciaRepository {
  /**
   * Todas, inclusive as encerradas. Quem decide o que materializar é
   * `janelaMaterializacao`, com o período — e uma recorrência encerrada
   * continua precisando aparecer na tela que a administra (FIXO-06, AC 3).
   */
  listarComVersoes(): Promise<ReadonlyArray<RecorrenciaComVersoes>>;
  /** Grava recorrência e versão inicial **atomicamente**: uma sem a outra é um
   *  estado que não pode existir. */
  criar(entrada: EntradaCriarRecorrencia): Promise<Recorrencia>;
  /** Vigência já existente tem o valor substituído, e não duplicado
   *  (FIXO-03, AC 4). */
  registrarVersao(
    recorrenciaId: string,
    vigenteDesde: Competencia,
    valorPrevisto: Cents,
  ): Promise<void>;
  /**
   * `competenciaFim` é a **última competência em que ainda vale** — quem
   * encerra a partir de maio passa abril. A tradução é do caso de uso, para
   * este contrato não ter duas leituras possíveis.
   */
  encerrar(recorrenciaId: string, competenciaFim: Competencia, encerradaEm: string): Promise<void>;
  /** A recorrência com as versões em ordem de vigência; `null` se não existe. */
  buscarComVersoes(recorrenciaId: string): Promise<RecorrenciaComVersoes | null>;
  /** Grava os cinco campos da série e mais nada: natureza, início e fim ficam. */
  atualizarSerie(recorrenciaId: string, campos: CamposDaSerie): Promise<void>;
  /** Fim e `encerrada_em` voltam a nulo: a recorrência deixa de ter fim (EDF-04 AC 2). */
  reabrir(recorrenciaId: string): Promise<void>;
  /**
   * Move o fim para depois do atual (EDF-04 AC 3). `encerrada_em` fica como
   * está: estender não é reabrir, e o fixo continua tendo um último mês.
   */
  estenderFim(recorrenciaId: string, competenciaFim: Competencia): Promise<void>;
}

export interface CadastroRepository {
  listarUsuarios(): Promise<ReadonlyArray<Usuario>>;
  /** Só os meios ativos: arquivado não aparece para nova compra (CART-03, AC 7). */
  listarMeiosDePagamentoDisponiveis(): Promise<ReadonlyArray<MeioPagamento>>;
  /** Resolve por id mesmo arquivado, para exibir parcelas existentes (CART-03, AC 6). */
  buscarMeioDePagamento(id: string): Promise<MeioPagamento | null>;
  /** Só as categorias ativas: arquivada some dos formulários. */
  listarCategoriasDisponiveis(): Promise<ReadonlyArray<Categoria>>;
  /** Resolve por id mesmo arquivada, para os relatórios continuarem íntegros. */
  buscarCategoria(id: string): Promise<Categoria | null>;
  /**
   * Ids de todo meio que gera fatura, **inclusive arquivados** (BLOCO-01, AC 6).
   *
   * É o conjunto que `blocoDoLancamento` consulta para decidir o que aparece
   * sob "Cartão de Crédito". Incluir arquivados não é detalhe: com só os
   * disponíveis, arquivar um cartão **reclassificaria o passado** — parcelas
   * antigas sairiam do bloco e dois indicadores de meses já fechados mudariam
   * de valor sem ninguém ter tocado num lançamento.
   *
   * Devolve `Set` e não lista porque a única pergunta é de pertinência, feita
   * uma vez por lançamento da tela.
   */
  idsDeMeiosComFatura(): Promise<ReadonlySet<string>>;
  /**
   * Por nome **ignorando caixa**, inclusive arquivada: o nome arquivado ainda
   * ocupa o `UNIQUE`, e quem o encontra reativa em vez de tentar criar.
   */
  buscarCategoriaPorNome(nome: string): Promise<Categoria | null>;
  criarCategoria(nova: { readonly nome: string; readonly arquivadaEm: null }): Promise<Categoria>;
  /** Desfaz o arquivamento; reativar uma ativa não a muda. */
  reativarCategoria(id: string): Promise<Categoria>;
  /** Todas, **inclusive arquivadas**: a importação reconhece por nome também as que saíram dos formulários. */
  listarTodasAsCategorias(): Promise<ReadonlyArray<Categoria>>;
}

/**
 * A edição do meio de pagamento (CADCOL-07). Só a tela de Cadastros edita meio.
 * Separada de `CadastroRepository` para que nenhum caso de uso de mês, de compra
 * ou de importação receba esse poder.
 */
export interface EdicaoDeMeioRepository {
  /** Resolve por id mesmo arquivado: quem chama decide o que fazer com ele. */
  buscarMeioDePagamento(id: string): Promise<MeioPagamento | null>;
  /**
   * Por nome **ignorando caixa**, só entre os **ativos**. O banco não tem
   * `UNIQUE` em `meio_pagamento.nome`, e o nome de um arquivado fica livre.
   */
  buscarMeioDePagamentoAtivoPorNome(nome: string): Promise<MeioPagamento | null>;
  /**
   * Grava só as chaves presentes, num `UPDATE` só, e devolve o meio gravado.
   * Tipo, fatura e arquivamento ficam como estão. Id inexistente lança; dia fora
   * de 1 a 31, ou dia num meio que não é cartão, é recusado pelos `CHECK` do
   * banco e lança, sem gravar nada.
   */
  atualizarMeioDePagamento(id: string, mudancas: MudancasDoMeio): Promise<MeioPagamento>;
}

/** Uma aba gravada: a competência confirmada, o arquivo e quem importou. */
export interface ImportacaoRegistrada {
  readonly competencia: Competencia;
  readonly nomeArquivo: string;
  readonly usuarioId: string;
}

/** O que veio de planilha, por id (REEN-05). */
export interface OrigemDaPlanilha {
  readonly recorrencias: ReadonlySet<string>;
  readonly compras: ReadonlySet<string>;
  /** Só os da competência consultada. */
  readonly avulsos: ReadonlySet<string>;
}

export interface ImportacaoRepository {
  /** A maior competência registrada; `null` antes da primeira importação (IMP-02 AC 4). */
  ultimaCompetenciaImportada(): Promise<Competencia | null>;
  /**
   * Se existe qualquer linha em `movimento`, `compra_parcelada` ou
   * `recorrencia`, inclusive avulso cancelado. É a guarda da primeira
   * importação (IMP-02 AC 6).
   */
  haLancamentoCompraOuRecorrencia(): Promise<boolean>;
  decisoesLembradas(): Promise<DecisoesDaImportacao>;
  /**
   * Grava a importação e as decisões, estas por upsert em `(tipo, nome)`:
   * decidir de novo substitui (IMP-04 AC 4). A mesma competência duas vezes
   * viola a unicidade e lança (IMP-02 AC 7).
   */
  registrar(importacao: ImportacaoRegistrada, decisoes: DecisoesDaImportacao): Promise<void>;
  /** Todas as competências registradas, em ordem crescente (REEN-01). */
  competenciasImportadas(): Promise<ReadonlyArray<Competencia>>;
  /**
   * Atualiza o registro da competência com o arquivo e a pessoa do reenvio, e as
   * decisões por upsert. A competência sem registro lança.
   */
  registrarReenvio(importacao: ImportacaoRegistrada, decisoes: DecisoesDaImportacao): Promise<void>;
  origemDaPlanilha(competencia: Competencia): Promise<OrigemDaPlanilha>;
  /** Marca fixos e compras recém-criados como vindos de planilha. */
  marcarOrigem(criados: {
    readonly recorrencias: ReadonlyArray<string>;
    readonly compras: ReadonlyArray<string>;
  }): Promise<void>;
}

/** Os repositórios de uma transação, todos sobre o mesmo `tx`. */
export interface RepositoriosTransacionais {
  readonly compras: CompraRepository;
  readonly movimentos: MovimentoRepository;
  readonly recorrencias: RecorrenciaRepository;
  readonly cadastros: CadastroRepository;
}

/**
 * Executa a operação com repositórios de uma transação só (EDF-06 AC 1 e 2): ou
 * tudo o que ela grava fica, ou nada fica. Qualquer exceção dentro de `operacao`
 * desfaz todas as escritas e é relançada.
 */
export interface Transacao {
  executar<T>(operacao: (repos: RepositoriosTransacionais) => Promise<T>): Promise<T>;
}

/** Os repositórios que uma importação usa, todos sobre a mesma transação. */
export interface RepositoriosDaImportacao extends RepositoriosTransacionais {
  readonly importacoes: ImportacaoRepository;
}

/**
 * Executa a operação com repositórios de uma transação só (IMP-06): ou tudo
 * o que ela grava fica, ou nada fica. Qualquer exceção dentro de `operacao`
 * desfaz todas as escritas e é relançada.
 */
export interface TransacaoDaImportacao {
  executar<T>(operacao: (repos: RepositoriosDaImportacao) => Promise<T>): Promise<T>;
}
