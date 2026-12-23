import type { Competencia } from "../shared/competencia";
import type { Cents } from "../shared/money";
import type { Categoria } from "../tipos";
import { type Conferencia, conferirAba } from "./conferir-aba";
import type { AbaLida, Bloco, LinhaNaoLida } from "./ler-aba";
import { type CompraEmCurso, reconhecerCompras } from "./reconhecer-compras";
import {
  type DestinoDeRecorrencia,
  type RecorrenciaVigente,
  reconhecerRecorrencias,
} from "./reconhecer-recorrencias";
import {
  planejarCategorias,
  porPosicao,
  type RecorrenciaDaAba,
  resolverLinhas,
} from "./resolver-linhas";

export type ClasseEntrada = "FIXA" | "AVULSA";

export interface DecisaoDeEntrada {
  readonly classe: ClasseEntrada;
  /** A conta em que o dinheiro cai: só meio sem fatura (AD-015). */
  readonly contaId: string;
}

export interface DecisoesDaImportacao {
  /** "Tipo" normalizado → meio de pagamento. */
  readonly meios: ReadonlyMap<string, string>;
  /** Nome normalizado da entrada → decisão. */
  readonly entradas: ReadonlyMap<string, DecisaoDeEntrada>;
}

export interface EstadoParaImportacao {
  readonly competencia: Competencia;
  /** Valem em M − 1, natureza DESPESA, com o valor que têm em M. */
  readonly despesasFixasVigentes: ReadonlyArray<RecorrenciaVigente>;
  /** Idem, natureza RECEITA. */
  readonly receitasFixasVigentes: ReadonlyArray<RecorrenciaVigente>;
  /** Têm parcela em M. */
  readonly comprasEmCurso: ReadonlyArray<CompraEmCurso>;
  /** Inclusive as arquivadas. */
  readonly categorias: ReadonlyArray<Categoria>;
}

export interface Pendencias {
  readonly tiposSemMeio: ReadonlyArray<{
    readonly chave: string;
    readonly nome: string;
    readonly linhas: number;
  }>;
  readonly entradasSemClasse: ReadonlyArray<{ readonly chave: string; readonly nome: string }>;
}

export type DestinoDaLinha =
  | "NOVO"
  | "JA_EXISTE"
  | "REAJUSTE"
  | "CONTINUA"
  | "CONTINUA_COM_NOVO_VALOR"
  | "COMPRA_NOVA";

export interface LinhaDaPrevia {
  readonly bloco: Bloco;
  readonly posicao: number;
  readonly nome: string;
  readonly valor: Cents;
  readonly destino: DestinoDaLinha;
  readonly valorAnterior: Cents | null;
}

export type Natureza = "DESPESA" | "RECEITA";

export interface OperacoesDaImportacao {
  readonly categorias: ReadonlyArray<{
    readonly chave: string;
    readonly grafia: string;
    readonly acao: "CRIAR" | "REATIVAR" | "REAPROVEITAR";
    readonly categoriaId: string | null;
  }>;
  readonly recorrenciasNovas: ReadonlyArray<{
    readonly natureza: Natureza;
    readonly descricao: string;
    readonly valor: Cents;
    readonly meioPagamentoId: string;
    readonly chaveCategoria: string | null;
  }>;
  readonly reajustes: ReadonlyArray<{ readonly recorrenciaId: string; readonly valor: Cents }>;
  readonly encerramentos: ReadonlyArray<string>;
  readonly comprasNovas: ReadonlyArray<{
    readonly descricao: string;
    readonly meioPagamentoId: string;
    readonly chaveCategoria: string | null;
    readonly qtdParcelas: number;
    readonly parcelaInicial: number;
    readonly valorParcela: Cents;
  }>;
  readonly reprecificacoes: ReadonlyArray<{
    readonly compraId: string;
    readonly aPartirDe: number;
    readonly valor: Cents;
  }>;
  readonly avulsos: ReadonlyArray<{
    readonly natureza: Natureza;
    readonly descricao: string;
    readonly valor: Cents;
    readonly meioPagamentoId: string;
    readonly chaveCategoria: string | null;
    readonly chaveDeOrigem: string;
  }>;
  /** As usadas nesta aba, a gravar ou atualizar. */
  readonly decisoes: DecisoesDaImportacao;
}

export interface PlanoDeImportacao {
  readonly competencia: Competencia;
  readonly conferencia: Conferencia;
  readonly pendencias: Pendencias;
  readonly linhas: ReadonlyArray<LinhaDaPrevia>;
  readonly naoLidas: ReadonlyArray<LinhaNaoLida>;
  readonly deixamDeValer: ReadonlyArray<{
    readonly recorrenciaId: string;
    readonly descricao: string;
  }>;
  readonly naoAparecem: ReadonlyArray<{
    readonly compraId: string;
    readonly descricao: string;
    readonly numero: number;
  }>;
  /** Linhas com destino NOVO, REAJUSTE, CONTINUA_COM_NOVO_VALOR ou COMPRA_NOVA (IMP-05 AC 9). */
  readonly quantidadeAImportar: number;
  /** `null` enquanto houver pendência. */
  readonly operacoes: OperacoesDaImportacao | null;
}

const DESTINOS_QUE_IMPORTAM: ReadonlySet<DestinoDaLinha> = new Set<DestinoDaLinha>([
  "NOVO",
  "REAJUSTE",
  "CONTINUA_COM_NOVO_VALOR",
  "COMPRA_NOVA",
]);

/**
 * O plano inteiro de uma aba: o que criar, reajustar, encerrar, reprecificar
 * e lançar, e o que mostrar na conferência. Função pura sobre a aba lida, o
 * estado do banco e as decisões; a aplicação só carrega o estado e executa.
 *
 * Com pendência, o plano traz só a conferência, as pendências e as não lidas:
 * sem o meio de cada "Tipo", nenhuma linha pode ser reconhecida.
 */
export function planejarImportacao(entrada: {
  readonly aba: AbaLida;
  readonly estado: EstadoParaImportacao;
  readonly decisoes: DecisoesDaImportacao;
}): PlanoDeImportacao {
  const { aba, estado, decisoes } = entrada;
  const competencia = estado.competencia;
  const conferencia = conferirAba(aba);

  const resolvidas = resolverLinhas(aba, decisoes);
  const { pendencias } = resolvidas;
  if (resolvidas.temPendencia) {
    return {
      competencia,
      conferencia,
      pendencias,
      linhas: [],
      naoLidas: aba.naoLidas,
      deixamDeValer: [],
      naoAparecem: [],
      quantidadeAImportar: 0,
      operacoes: null,
    };
  }

  const recorrenciasNovas: Array<OperacoesDaImportacao["recorrenciasNovas"][number]> = [];
  const reajustes: Array<OperacoesDaImportacao["reajustes"][number]> = [];
  const comprasNovas: Array<OperacoesDaImportacao["comprasNovas"][number]> = [];
  const reprecificacoes: Array<OperacoesDaImportacao["reprecificacoes"][number]> = [];
  const avulsos: Array<OperacoesDaImportacao["avulsos"][number]> = [];

  const previa = (
    bloco: Bloco,
    linha: { readonly posicao: number; readonly nome: string; readonly valor: Cents },
    destino: DestinoDaLinha,
    valorAnterior: Cents | null = null,
  ): LinhaDaPrevia => ({
    bloco,
    posicao: linha.posicao,
    nome: linha.nome,
    valor: linha.valor,
    destino,
    valorAnterior,
  });

  const aplicarRecorrencias = (
    bloco: "FIXOS" | "ENTRADAS",
    natureza: Natureza,
    destinos: ReadonlyArray<DestinoDeRecorrencia<RecorrenciaDaAba>>,
  ): LinhaDaPrevia[] => {
    const linhas: LinhaDaPrevia[] = [];
    for (const destino of destinos) {
      switch (destino.tipo) {
        case "NOVA":
          recorrenciasNovas.push({
            natureza,
            descricao: destino.linha.nome.trim(),
            valor: destino.linha.valor,
            meioPagamentoId: destino.linha.meioDoPlano,
            chaveCategoria: destino.linha.chaveCategoria,
          });
          linhas.push(previa(bloco, destino.linha, "NOVO"));
          break;
        case "INALTERADA":
          linhas.push(previa(bloco, destino.linha, "JA_EXISTE"));
          break;
        case "REAJUSTE":
          reajustes.push({ recorrenciaId: destino.recorrenciaId, valor: destino.para });
          linhas.push(previa(bloco, destino.linha, "REAJUSTE", destino.de));
          break;
        case "PRESENTE_SEM_VALOR":
          // Mantém o valor vigente e aparece entre as não lidas (IMP-07 AC 6).
          break;
      }
    }
    return linhas;
  };

  const despesas = reconhecerRecorrencias(resolvidas.fixos, estado.despesasFixasVigentes);
  const receitas = reconhecerRecorrencias(resolvidas.entradasFixas, estado.receitasFixasVigentes);

  const linhasDosFixos = aplicarRecorrencias("FIXOS", "DESPESA", despesas.destinos);
  const linhasDasEntradasFixas = aplicarRecorrencias("ENTRADAS", "RECEITA", receitas.destinos);

  const compras = reconhecerCompras(resolvidas.compras, estado.comprasEmCurso);
  const linhasDoCartao: LinhaDaPrevia[] = [];
  for (const destino of compras.destinos) {
    switch (destino.tipo) {
      case "COMPRA_NOVA":
        comprasNovas.push({
          descricao: destino.linha.nome.trim(),
          meioPagamentoId: destino.linha.meioPagamentoId,
          chaveCategoria: destino.linha.chaveCategoria,
          qtdParcelas: destino.linha.parcela.total,
          parcelaInicial: destino.linha.parcela.numero,
          valorParcela: destino.linha.valor,
        });
        linhasDoCartao.push(previa("CARTAO", destino.linha, "COMPRA_NOVA"));
        break;
      case "CONTINUA":
        linhasDoCartao.push(previa("CARTAO", destino.linha, "CONTINUA"));
        break;
      case "CONTINUA_COM_NOVO_VALOR":
        reprecificacoes.push({
          compraId: destino.compraId,
          aPartirDe: destino.linha.parcela.numero,
          valor: destino.para,
        });
        linhasDoCartao.push(previa("CARTAO", destino.linha, "CONTINUA_COM_NOVO_VALOR", destino.de));
        break;
    }
  }

  const linhasDosAvulsos = resolvidas.avulsos.map((avulso) => {
    avulsos.push({
      natureza: avulso.natureza,
      descricao: avulso.nome.trim(),
      valor: avulso.valor,
      meioPagamentoId: avulso.meioPagamentoId,
      chaveCategoria: avulso.chaveCategoria,
      chaveDeOrigem: `${competencia}|${avulso.bloco}|${avulso.posicao}`,
    });
    return previa(avulso.bloco, avulso, "NOVO");
  });

  const linhas = [
    ...linhasDosFixos,
    ...linhasDoCartao,
    ...linhasDosAvulsos.filter((linha) => linha.bloco === "GASTOS"),
    ...[
      ...linhasDasEntradasFixas,
      ...linhasDosAvulsos.filter((linha) => linha.bloco === "ENTRADAS"),
    ].sort(porPosicao),
  ];
  const encerradas = [...despesas.encerrar, ...receitas.encerrar];

  return {
    competencia,
    conferencia,
    pendencias,
    linhas,
    naoLidas: aba.naoLidas,
    deixamDeValer: encerradas.map((vigente) => ({
      recorrenciaId: vigente.id,
      descricao: vigente.descricao,
    })),
    naoAparecem: compras.naoAparecem.map((compra) => ({
      compraId: compra.compraId,
      descricao: compra.descricao,
      numero: compra.numeroEmM,
    })),
    quantidadeAImportar: linhas.filter((linha) => DESTINOS_QUE_IMPORTAM.has(linha.destino)).length,
    operacoes: {
      categorias: planejarCategorias(aba, estado.categorias),
      recorrenciasNovas,
      reajustes,
      encerramentos: encerradas.map((vigente) => vigente.id),
      comprasNovas,
      reprecificacoes,
      avulsos,
      decisoes: resolvidas.decisoes,
    },
  };
}
