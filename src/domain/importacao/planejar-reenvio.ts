import {
  type CompraVigente,
  planejarExclusaoDestaEmDiante,
} from "../parcelamento/excluir-desta-em-diante";
import type { Competencia } from "../shared/competencia";
import { type Cents, multiplicar, somar } from "../shared/money";
import type { Categoria, Natureza as NaturezaDeLancamento } from "../tipos";
import { normalizarNome } from "./celula";
import { type Conferencia, conferirAba } from "./conferir-aba";
import type { AbaLida, Bloco, LinhaNaoLida } from "./ler-aba";
import type {
  DecisoesDaImportacao,
  Natureza,
  OperacoesDaImportacao,
  Pendencias,
} from "./planejar-importacao";
import { type AvulsoGravado, reconhecerAvulsos } from "./reconhecer-avulsos";
import {
  type CompraEmCurso,
  type DestinoDeCompra,
  reconhecerCompras,
  TOLERANCIA_DE_RECONHECIMENTO,
} from "./reconhecer-compras";
import { type DestinoDeRecorrencia, reconhecerRecorrencias } from "./reconhecer-recorrencias";
import {
  type CompraDaAba,
  planejarCategorias,
  porPosicao,
  type RecorrenciaDaAba,
  resolverLinhas,
} from "./resolver-linhas";

/** Fixo ou entrada fixa que vale no mês reenviado, ou que tem ocorrência nele. */
export interface FixoGravado {
  readonly recorrenciaId: string;
  /** Inclui investimento, que a planilha não importa e por isso só fica. */
  readonly natureza: NaturezaDeLancamento;
  readonly descricao: string;
  readonly meioPagamentoId: string;
  /** O da ocorrência do mês; sem ocorrência, o da vigência. */
  readonly valor: Cents;
  readonly paga: boolean;
  /** Um reenvio anterior tirou o fixo deste mês (REEN-02 AC 4). */
  readonly cancelada: boolean;
  readonly daPlanilha: boolean;
}

/** Compra com parcela não cancelada no mês reenviado. */
export interface CompraGravada extends CompraEmCurso {
  readonly paga: boolean;
  readonly daPlanilha: boolean;
  readonly vigente: CompraVigente;
}

/** Compra cuja **primeira** parcela gravada cai no mês seguinte ao reenviado. */
export interface CompraQueComeca {
  readonly compraId: string;
  readonly descricao: string;
  readonly meioPagamentoId: string;
  readonly qtdParcelas: number;
  readonly parcelaInicial: number;
  readonly valor: Cents;
  readonly vigente: CompraVigente;
}

export interface EstadoDoReenvio {
  readonly competencia: Competencia;
  /** Existe mês importado depois deste: fixo muda só aqui (REEN-02 AC 2 a 5). */
  readonly temMesSeguinte: boolean;
  readonly fixos: ReadonlyArray<FixoGravado>;
  readonly compras: ReadonlyArray<CompraGravada>;
  readonly comecamNoMesSeguinte: ReadonlyArray<CompraQueComeca>;
  readonly avulsos: ReadonlyArray<AvulsoGravado>;
  readonly categorias: ReadonlyArray<Categoria>;
}

export type DestinoNoReenvio =
  | "NOVO"
  | "NOVO_SO_NO_MES"
  | "SEM_MUDANCA"
  | "VALOR_NOVO"
  | "VALOR_NOVO_EM_DIANTE"
  | "COMPRA_NOVA"
  | "JUNTA_SE_A_COMPRA"
  | "JA_LANCADO_A_MAO";

export interface LinhaDoReenvio {
  readonly bloco: Bloco;
  readonly posicao: number;
  readonly nome: string;
  readonly valor: Cents;
  readonly destino: DestinoNoReenvio;
  readonly valorAnterior: Cents | null;
}

export interface ItemQueSai {
  readonly id: string;
  readonly descricao: string;
  readonly valor: Cents;
  /** Só na compra: quantas parcelas saem e até que mês. */
  readonly parcelas: { readonly quantidade: number; readonly ultima: Competencia } | null;
}

export interface ItemQueFica {
  readonly id: string;
  readonly descricao: string;
  readonly valor: Cents;
  readonly motivo: "JA_PAGO" | "FEITO_A_MAO" | "LINHA_NAO_LIDA";
}

export interface OperacoesDoReenvio {
  readonly categorias: OperacoesDaImportacao["categorias"];
  readonly recorrenciasNovas: OperacoesDaImportacao["recorrenciasNovas"];
  /** As recorrências novas valem só no mês (REEN-02 AC 3). */
  readonly novasSoNoMes: boolean;
  readonly reajustes: OperacoesDaImportacao["reajustes"];
  readonly encerramentos: ReadonlyArray<string>;
  /** Valor da ocorrência do mês, e só dela. */
  readonly valoresDoMes: ReadonlyArray<{ readonly recorrenciaId: string; readonly valor: Cents }>;
  /** Recorrências cuja ocorrência do mês é cancelada. */
  readonly foraDoMes: ReadonlyArray<string>;
  /** Recorrências cuja ocorrência do mês volta, com o valor da linha. */
  readonly deVoltaAoMes: ReadonlyArray<{ readonly recorrenciaId: string; readonly valor: Cents }>;
  readonly comprasNovas: OperacoesDaImportacao["comprasNovas"];
  /** Valor da parcela do mês, e só dela. */
  readonly parcelas: ReadonlyArray<{
    readonly compraId: string;
    readonly numero: number;
    readonly valor: Cents;
  }>;
  readonly parcelasAnteriores: ReadonlyArray<{
    readonly compraId: string;
    readonly numero: number;
    readonly valor: Cents;
    readonly valorAmortizadoAnterior: Cents;
    readonly valorTotal: Cents;
  }>;
  readonly exclusoes: ReadonlyArray<{
    readonly compraId: string;
    readonly numeros: ReadonlyArray<number>;
    readonly valorTotal: Cents;
  }>;
  readonly avulsosNovos: OperacoesDaImportacao["avulsos"];
  readonly valoresDeAvulsos: ReadonlyArray<{ readonly id: string; readonly valor: Cents }>;
  readonly cancelamentos: ReadonlyArray<string>;
  readonly decisoes: DecisoesDaImportacao;
}

export interface PlanoDeReenvio {
  readonly competencia: Competencia;
  readonly conferencia: Conferencia;
  readonly pendencias: Pendencias;
  readonly linhas: ReadonlyArray<LinhaDoReenvio>;
  readonly naoLidas: ReadonlyArray<LinhaNaoLida>;
  readonly saem: ReadonlyArray<ItemQueSai>;
  readonly ficam: ReadonlyArray<ItemQueFica>;
  /** Linhas que criam ou alteram algo, mais os itens que saem. Zero: nada muda. */
  readonly mudancas: number;
  /** `null` enquanto houver pendência. */
  readonly operacoes: OperacoesDoReenvio | null;
}

const DESTINOS_SEM_ESCRITA: ReadonlySet<DestinoNoReenvio> = new Set<DestinoNoReenvio>([
  "SEM_MUDANCA",
  "JA_LANCADO_A_MAO",
]);

/**
 * Reconhece em duas passadas: primeiro as linhas de valor igual, depois as que
 * mudaram, sem limite de diferença (REEN-03 AC 1). Numa passada só, a linha que
 * mudou poderia tomar a compra homônima que é igual a outra linha.
 */
function reconhecerNoMes(
  linhas: ReadonlyArray<CompraDaAba>,
  gravadas: ReadonlyArray<CompraGravada>,
): {
  readonly destinos: ReadonlyArray<DestinoDeCompra<CompraDaAba>>;
  readonly semLinha: ReadonlyArray<CompraGravada>;
} {
  const iguais = reconhecerCompras(linhas, gravadas, 0);
  const resto = reconhecerCompras(
    iguais.destinos.filter((d) => d.tipo === "COMPRA_NOVA").map((d) => d.linha),
    iguais.naoAparecem,
    Number.POSITIVE_INFINITY,
  );
  return {
    destinos: [...iguais.destinos.filter((d) => d.tipo !== "COMPRA_NOVA"), ...resto.destinos],
    semLinha: resto.naoAparecem,
  };
}

type FixoDoMes = FixoGravado & { readonly id: string; readonly valorEmM: Cents };

/**
 * Pareia os fixos em quatro passadas: o que está no mês antes do que um reenvio
 * tirou, e em cada grupo o de valor igual antes dos demais. Numa passada só,
 * dois fixos homônimos se cruzariam conforme a ordem dos ids, e reenviar o
 * mesmo arquivo trocaria os valores, inclusive o do que já está pago. O tirado
 * só volta quando sobra linha: antes disso o mês ficaria com os dois.
 */
function reconhecerFixosNoMes(
  linhas: ReadonlyArray<RecorrenciaDaAba>,
  gravados: ReadonlyArray<FixoDoMes>,
): {
  readonly destinos: ReadonlyArray<DestinoDeRecorrencia<RecorrenciaDaAba>>;
  readonly semLinha: ReadonlyArray<FixoDoMes>;
} {
  const igual = (linha: RecorrenciaDaAba, fixo: FixoDoMes) => linha.valor === fixo.valor;
  const qualquer = () => true;
  let restantes = linhas;
  let livres = gravados;
  const pareados: DestinoDeRecorrencia<RecorrenciaDaAba>[] = [];
  let novas: ReadonlyArray<DestinoDeRecorrencia<RecorrenciaDaAba>> = [];
  for (const [aceita, cancelada] of [
    [igual, false],
    [qualquer, false],
    [igual, true],
    [qualquer, true],
  ] as const) {
    const { destinos, encerrar } = reconhecerRecorrencias(
      restantes,
      livres.filter((fixo) => fixo.cancelada === cancelada),
      aceita,
    );
    const daPassada = destinos.filter((destino) => destino.tipo !== "NOVA");
    const comPar = new Set<unknown>(daPassada.map((destino) => destino.linha));
    pareados.push(...daPassada);
    novas = destinos.filter((destino) => destino.tipo === "NOVA");
    restantes = restantes.filter((linha) => !comPar.has(linha));
    livres = [...livres.filter((fixo) => fixo.cancelada !== cancelada), ...encerrar];
  }
  return { destinos: [...pareados, ...novas], semLinha: livres };
}

/**
 * O plano do reenvio de um mês já importado: a diferença entre a aba e o que o
 * mês tem no banco. O que veio de planilha fica igual à aba; o que está pago ou
 * foi feito à mão não sai (REEN-05); nenhum mês anterior é tocado.
 *
 * Função pura, como `planejarImportacao`, e com a mesma regra de pendência: sem
 * o meio de cada "Tipo", nenhuma linha pode ser reconhecida.
 */
export function planejarReenvio(entrada: {
  readonly aba: AbaLida;
  readonly estado: EstadoDoReenvio;
  readonly decisoes: DecisoesDaImportacao;
}): PlanoDeReenvio {
  const { aba, estado } = entrada;
  const { competencia, temMesSeguinte } = estado;
  const resolvidas = resolverLinhas(aba, entrada.decisoes);
  const comum = {
    competencia,
    conferencia: conferirAba(aba),
    pendencias: resolvidas.pendencias,
    naoLidas: aba.naoLidas,
  };
  if (resolvidas.temPendencia) {
    return { ...comum, linhas: [], saem: [], ficam: [], mudancas: 0, operacoes: null };
  }

  const linhas: LinhaDoReenvio[] = [];
  const saem: ItemQueSai[] = [];
  const ficam: ItemQueFica[] = [];
  const anotar = (
    bloco: Bloco,
    linha: { readonly posicao: number; readonly nome: string; readonly valor: Cents },
    destino: DestinoNoReenvio,
    valorAnterior: Cents | null = null,
  ): void => {
    const { posicao, nome, valor } = linha;
    linhas.push({ bloco, posicao, nome, valor, destino, valorAnterior });
  };
  /**
   * O item está na aba, numa linha que não pôde ser lida: tirá-lo por causa de
   * uma célula vazia apagaria um gasto que continua. Um "Tipo" sem meio
   * conhecido não distingue o meio, e protege todo item de mesmo nome. Entrada
   * não tem coluna "Tipo": o meio lembrado para o "Tipo" vazio é o dos gastos.
   */
  const temLinhaNaoLida = (bloco: Bloco, descricao: string, meioPagamentoId: string): boolean =>
    aba.naoLidas.some((linha) => {
      const meio =
        bloco === "ENTRADAS" ? undefined : entrada.decisoes.meios.get(normalizarNome(linha.tipo));
      return (
        linha.bloco === bloco &&
        normalizarNome(linha.nome) === normalizarNome(descricao) &&
        (meio === undefined || meio === meioPagamentoId)
      );
    });
  /** O que não aparece na aba sai, a menos que seja feito à mão, pago ou de linha não lida. */
  const motivoParaFicar = (
    bloco: Bloco,
    item: {
      readonly paga: boolean;
      readonly daPlanilha: boolean;
      readonly descricao: string;
      readonly meioPagamentoId: string;
    },
  ): ItemQueFica["motivo"] | null => {
    if (!item.daPlanilha) {
      return "FEITO_A_MAO";
    }
    if (item.paga) {
      return "JA_PAGO";
    }
    return temLinhaNaoLida(bloco, item.descricao, item.meioPagamentoId) ? "LINHA_NAO_LIDA" : null;
  };

  const recorrenciasNovas: Array<OperacoesDoReenvio["recorrenciasNovas"][number]> = [];
  const reajustes: Array<OperacoesDoReenvio["reajustes"][number]> = [];
  const encerramentos: string[] = [];
  const valoresDoMes: Array<OperacoesDoReenvio["valoresDoMes"][number]> = [];
  const foraDoMes: string[] = [];
  const deVoltaAoMes: Array<OperacoesDoReenvio["deVoltaAoMes"][number]> = [];

  const planejarFixos = (
    bloco: "FIXOS" | "ENTRADAS",
    natureza: Natureza,
    daAba: ReadonlyArray<RecorrenciaDaAba>,
  ): void => {
    const gravados = estado.fixos
      .filter((fixo) => fixo.natureza === natureza)
      .map((fixo) => ({ ...fixo, id: fixo.recorrenciaId, valorEmM: fixo.valor }));
    const canceladas = new Set(gravados.filter((f) => f.cancelada).map((f) => f.id));
    const { destinos, semLinha } = reconhecerFixosNoMes(daAba, gravados);

    for (const destino of destinos) {
      if (destino.tipo === "PRESENTE_SEM_VALOR") {
        // Mantém o valor da ocorrência e aparece entre as não lidas (REEN-02 AC 7).
        continue;
      }
      const { linha } = destino;
      if (destino.tipo === "NOVA") {
        recorrenciasNovas.push({
          natureza,
          descricao: linha.nome.trim(),
          valor: linha.valor,
          meioPagamentoId: linha.meioDoPlano,
          chaveCategoria: linha.chaveCategoria,
        });
        anotar(bloco, linha, temMesSeguinte ? "NOVO_SO_NO_MES" : "NOVO");
      } else if (canceladas.has(destino.recorrenciaId)) {
        deVoltaAoMes.push({ recorrenciaId: destino.recorrenciaId, valor: linha.valor });
        anotar(bloco, linha, "NOVO_SO_NO_MES");
      } else if (destino.tipo === "INALTERADA") {
        anotar(bloco, linha, "SEM_MUDANCA");
      } else {
        const alvo = temMesSeguinte ? valoresDoMes : reajustes;
        alvo.push({ recorrenciaId: destino.recorrenciaId, valor: destino.para });
        anotar(bloco, linha, temMesSeguinte ? "VALOR_NOVO" : "VALOR_NOVO_EM_DIANTE", destino.de);
      }
    }

    for (const fixo of semLinha.filter((f) => !f.cancelada)) {
      const { id, descricao, valor } = fixo;
      const motivo = motivoParaFicar(bloco, fixo);
      if (motivo === null) {
        (temMesSeguinte ? foraDoMes : encerramentos).push(id);
        saem.push({ id, descricao, valor, parcelas: null });
      } else {
        ficam.push({ id, descricao, valor, motivo });
      }
    }
  };
  planejarFixos("FIXOS", "DESPESA", resolvidas.fixos);
  planejarFixos("ENTRADAS", "RECEITA", resolvidas.entradasFixas);
  // A importação não lê investimento: o fixo dessa natureza foi feito à mão,
  // qualquer que seja a origem que o backfill lhe tenha dado (REEN-05 AC 2).
  for (const fixo of estado.fixos.filter((f) => f.natureza === "INVESTIMENTO" && !f.cancelada)) {
    const { recorrenciaId: id, descricao, valor } = fixo;
    ficam.push({ id, descricao, valor, motivo: "FEITO_A_MAO" });
  }

  const comprasNovas: Array<OperacoesDoReenvio["comprasNovas"][number]> = [];
  const parcelas: Array<OperacoesDoReenvio["parcelas"][number]> = [];
  const parcelasAnteriores: Array<OperacoesDoReenvio["parcelasAnteriores"][number]> = [];
  const exclusoes: Array<OperacoesDoReenvio["exclusoes"][number]> = [];
  const compras = reconhecerNoMes(resolvidas.compras, estado.compras);
  const livresNoSeguinte = new Set(estado.comecamNoMesSeguinte);

  for (const destino of compras.destinos) {
    const { linha } = destino;
    const { numero, total } = linha.parcela;
    if (destino.tipo === "CONTINUA") {
      anotar("CARTAO", linha, "SEM_MUDANCA");
      continue;
    }
    if (destino.tipo === "CONTINUA_COM_NOVO_VALOR") {
      parcelas.push({ compraId: destino.compraId, numero, valor: linha.valor });
      anotar("CARTAO", linha, "VALOR_NOVO", destino.de);
      continue;
    }
    const seguinte = [...livresNoSeguinte].find(
      (compra) =>
        compra.parcelaInicial === numero + 1 &&
        compra.qtdParcelas === total &&
        compra.meioPagamentoId === linha.meioPagamentoId &&
        normalizarNome(compra.descricao) === normalizarNome(linha.nome) &&
        Math.abs(compra.valor - linha.valor) <= TOLERANCIA_DE_RECONHECIMENTO,
    );
    if (seguinte !== undefined) {
      livresNoSeguinte.delete(seguinte);
      // O amortizado era o das parcelas 1 a n; passa a ser o de 1 a n − 1, e a
      // parcela n entra no razão (AD-005).
      const valorAmortizadoAnterior = multiplicar(linha.valor, numero - 1);
      parcelasAnteriores.push({
        compraId: seguinte.compraId,
        numero,
        valor: linha.valor,
        valorAmortizadoAnterior,
        valorTotal: seguinte.vigente.parcelas.reduce(
          (soma, parcela) => somar(soma, parcela.valor),
          somar(valorAmortizadoAnterior, linha.valor),
        ),
      });
      anotar("CARTAO", linha, "JUNTA_SE_A_COMPRA");
      continue;
    }
    comprasNovas.push({
      descricao: linha.nome.trim(),
      meioPagamentoId: linha.meioPagamentoId,
      chaveCategoria: linha.chaveCategoria,
      qtdParcelas: total,
      parcelaInicial: numero,
      valorParcela: linha.valor,
    });
    anotar("CARTAO", linha, "COMPRA_NOVA");
  }
  for (const compra of compras.semLinha) {
    const { compraId, descricao, valorEmM } = compra;
    const motivo = motivoParaFicar("CARTAO", compra);
    const exclusao = planejarExclusaoDestaEmDiante(compra.vigente, compra.numeroEmM);
    if (motivo !== null || !exclusao.ok) {
      // Sem motivo, a exclusão só é recusada quando não há parcela a tirar.
      ficam.push({ id: compraId, descricao, valor: valorEmM, motivo: motivo ?? "JA_PAGO" });
    } else {
      const { numeros, ultima, valorTotalNovo } = exclusao.value;
      exclusoes.push({ compraId, numeros, valorTotal: valorTotalNovo });
      saem.push({
        id: compraId,
        descricao,
        valor: valorEmM,
        parcelas: { quantidade: numeros.length, ultima },
      });
    }
  }

  const avulsosNovos: Array<OperacoesDoReenvio["avulsosNovos"][number]> = [];
  const valoresDeAvulsos: Array<OperacoesDoReenvio["valoresDeAvulsos"][number]> = [];
  const cancelamentos: string[] = [];
  const avulsos = reconhecerAvulsos(resolvidas.avulsos, estado.avulsos);
  for (const destino of avulsos.destinos) {
    const { linha } = destino;
    if (destino.tipo === "NOVO") {
      avulsosNovos.push({
        natureza: linha.natureza,
        descricao: linha.nome.trim(),
        valor: linha.valor,
        meioPagamentoId: linha.meioPagamentoId,
        chaveCategoria: linha.chaveCategoria,
        chaveDeOrigem: `${competencia}|${linha.bloco}|${linha.posicao}`,
      });
    }
    if (destino.tipo === "VALOR_NOVO") {
      valoresDeAvulsos.push({ id: destino.avulso.id, valor: linha.valor });
    }
    anotar(
      linha.bloco,
      linha,
      destino.tipo,
      destino.tipo === "VALOR_NOVO" ? destino.avulso.valor : null,
    );
  }
  for (const avulso of avulsos.semLinha) {
    const { id, descricao, valor } = avulso;
    const motivo = motivoParaFicar(avulso.natureza === "RECEITA" ? "ENTRADAS" : "GASTOS", avulso);
    if (motivo === null) {
      cancelamentos.push(id);
      saem.push({ id, descricao, valor, parcelas: null });
    } else {
      ficam.push({ id, descricao, valor, motivo });
    }
  }

  // Só a categoria de um item novo é criada ou reativada: a de uma linha que já
  // está no mês pode ter sido renomeada ou arquivada no Jano depois.
  const chavesNovas = new Set(
    [...recorrenciasNovas, ...comprasNovas, ...avulsosNovos].map((item) => item.chaveCategoria),
  );

  return {
    ...comum,
    // Dentro de cada bloco, a ordem da aba.
    linhas: linhas.sort(porPosicao),
    saem,
    ficam,
    mudancas: linhas.filter((l) => !DESTINOS_SEM_ESCRITA.has(l.destino)).length + saem.length,
    operacoes: {
      categorias: planejarCategorias(aba, estado.categorias).filter((categoria) =>
        chavesNovas.has(categoria.chave),
      ),
      recorrenciasNovas,
      novasSoNoMes: temMesSeguinte,
      reajustes,
      encerramentos,
      valoresDoMes,
      foraDoMes,
      deVoltaAoMes,
      comprasNovas,
      parcelas,
      parcelasAnteriores,
      exclusoes,
      avulsosNovos,
      valoresDeAvulsos,
      cancelamentos,
      decisoes: resolvidas.decisoes,
    },
  };
}
