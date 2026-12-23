import type { Cents } from "../shared/money";
import type { Categoria } from "../tipos";
import { normalizarNome } from "./celula";
import type { AbaLida, LinhaLida } from "./ler-aba";
import type {
  DecisaoDeEntrada,
  DecisoesDaImportacao,
  Natureza,
  OperacoesDaImportacao,
  Pendencias,
} from "./planejar-importacao";
import type { LinhaDeCompra } from "./reconhecer-compras";
import type { LinhaDeRecorrencia } from "./reconhecer-recorrencias";

/**
 * O que a importação de um mês novo e o reenvio de um mês já importado têm em
 * comum: ligar cada linha ao seu meio, separar entrada fixa de avulsa, juntar
 * as pendências e resolver as categorias. O que cada plano faz com as linhas
 * resolvidas é dele.
 */

/** Linha de fixo ou de entrada fixa, com o que o plano precisa para criá-la. */
export interface RecorrenciaDaAba extends LinhaDeRecorrencia {
  /** O meio da recorrência criada: o do "Tipo" no fixo, a conta escolhida na entrada. */
  readonly meioDoPlano: string;
  readonly chaveCategoria: string | null;
}

export interface CompraDaAba extends LinhaDeCompra {
  readonly chaveCategoria: string | null;
}

/** Linha de Gastos do Mês ou entrada avulsa. */
export interface AvulsoDaAba {
  readonly bloco: "GASTOS" | "ENTRADAS";
  readonly posicao: number;
  readonly nome: string;
  readonly natureza: Natureza;
  readonly valor: Cents;
  readonly meioPagamentoId: string;
  readonly chaveCategoria: string | null;
}

export interface LinhasResolvidas {
  readonly pendencias: Pendencias;
  readonly temPendencia: boolean;
  /** Na ordem da aba, com a não lida de "Tipo" lembrado: ela conta como presente. */
  readonly fixos: ReadonlyArray<RecorrenciaDaAba>;
  readonly entradasFixas: ReadonlyArray<RecorrenciaDaAba>;
  readonly compras: ReadonlyArray<CompraDaAba>;
  /** Os gastos e, depois, as entradas avulsas. */
  readonly avulsos: ReadonlyArray<AvulsoDaAba>;
  /** As decisões usadas nesta aba. */
  readonly decisoes: DecisoesDaImportacao;
}

interface ComMeio<L extends LinhaLida> {
  readonly linha: L;
  readonly meioPagamentoId: string;
}

function chaveDaCategoria(texto: string): string | null {
  const chave = normalizarNome(texto);
  return chave === "" ? null : chave;
}

export function porPosicao<T extends { readonly posicao: number }>(a: T, b: T): number {
  return a.posicao - b.posicao;
}

/**
 * Liga cada linha lida ao meio do seu "Tipo". O "Tipo" sem decisão vira
 * pendência, uma por nome normalizado, contando as linhas lidas que o usam.
 */
function ligarMeios<L extends LinhaLida>(
  linhas: ReadonlyArray<L>,
  meios: ReadonlyMap<string, string>,
  semMeio: Map<string, { chave: string; nome: string; linhas: number }>,
  usados: Map<string, string>,
): ComMeio<L>[] {
  const ligadas: ComMeio<L>[] = [];
  for (const linha of linhas) {
    const chave = normalizarNome(linha.tipo);
    const meio = meios.get(chave);
    if (meio === undefined) {
      const pendente = semMeio.get(chave);
      semMeio.set(chave, {
        chave,
        nome: pendente === undefined ? linha.tipo.trim() : pendente.nome,
        linhas: pendente === undefined ? 1 : pendente.linhas + 1,
      });
      continue;
    }
    usados.set(chave, meio);
    ligadas.push({ linha, meioPagamentoId: meio });
  }
  return ligadas;
}

export function resolverLinhas(aba: AbaLida, decisoes: DecisoesDaImportacao): LinhasResolvidas {
  // Pendências nascem só de linhas lidas (IMP-04 AC 1 e 3).
  const semMeio = new Map<string, { chave: string; nome: string; linhas: number }>();
  const meiosUsados = new Map<string, string>();
  const fixosLidos = ligarMeios(aba.fixos, decisoes.meios, semMeio, meiosUsados);
  const cartao = ligarMeios(aba.cartao, decisoes.meios, semMeio, meiosUsados);
  const gastos = ligarMeios(aba.gastos, decisoes.meios, semMeio, meiosUsados);

  // Fixos: as linhas lidas e, para o "presente sem valor", as não lidas cujo
  // "Tipo" tem meio lembrado; sem meio, a não lida não reconhece nada.
  const fixos: RecorrenciaDaAba[] = fixosLidos.map(({ linha, meioPagamentoId }) => ({
    bloco: "FIXOS",
    posicao: linha.posicao,
    nome: linha.nome,
    meioPagamentoId,
    valor: linha.valor,
    meioDoPlano: meioPagamentoId,
    chaveCategoria: chaveDaCategoria(linha.categoria),
  }));
  // Entradas fixas: reconhecidas só pelo nome; a não lida entra quando o nome
  // já está classificado como fixo.
  const entradasFixas: RecorrenciaDaAba[] = [];
  const entradaFixa = (
    linha: { readonly posicao: number; readonly nome: string },
    valor: Cents | null,
    contaId: string,
  ): RecorrenciaDaAba => ({
    bloco: "ENTRADAS",
    posicao: linha.posicao,
    nome: linha.nome,
    meioPagamentoId: null,
    valor,
    meioDoPlano: contaId,
    chaveCategoria: null,
  });
  const avulsos: AvulsoDaAba[] = gastos.map(({ linha, meioPagamentoId }) => ({
    bloco: "GASTOS",
    posicao: linha.posicao,
    nome: linha.nome,
    natureza: "DESPESA",
    valor: linha.valor,
    meioPagamentoId,
    chaveCategoria: chaveDaCategoria(linha.categoria),
  }));

  const semClasse = new Map<string, { chave: string; nome: string }>();
  const entradasUsadas = new Map<string, DecisaoDeEntrada>();
  for (const linha of aba.entradas) {
    const chave = normalizarNome(linha.nome);
    const decisao = decisoes.entradas.get(chave);
    if (decisao === undefined) {
      if (!semClasse.has(chave)) {
        semClasse.set(chave, { chave, nome: linha.nome.trim() });
      }
      continue;
    }
    entradasUsadas.set(chave, decisao);
    if (decisao.classe === "FIXA") {
      entradasFixas.push(entradaFixa(linha, linha.valor, decisao.contaId));
    } else {
      avulsos.push({
        bloco: "ENTRADAS",
        posicao: linha.posicao,
        nome: linha.nome,
        natureza: "RECEITA",
        valor: linha.valor,
        meioPagamentoId: decisao.contaId,
        chaveCategoria: null,
      });
    }
  }

  for (const linha of aba.naoLidas) {
    const meio = decisoes.meios.get(normalizarNome(linha.tipo));
    if (linha.bloco === "FIXOS" && meio !== undefined) {
      fixos.push({
        bloco: "FIXOS",
        posicao: linha.posicao,
        nome: linha.nome,
        meioPagamentoId: meio,
        valor: null,
        meioDoPlano: meio,
        chaveCategoria: null,
      });
    }
    const decisao = decisoes.entradas.get(normalizarNome(linha.nome));
    if (linha.bloco === "ENTRADAS" && decisao?.classe === "FIXA") {
      entradasFixas.push(entradaFixa(linha, null, decisao.contaId));
    }
  }

  return {
    pendencias: {
      tiposSemMeio: [...semMeio.values()],
      entradasSemClasse: [...semClasse.values()],
    },
    temPendencia: semMeio.size > 0 || semClasse.size > 0,
    fixos: fixos.sort(porPosicao),
    entradasFixas: entradasFixas.sort(porPosicao),
    compras: cartao.map(({ linha, meioPagamentoId }) => ({
      posicao: linha.posicao,
      nome: linha.nome,
      meioPagamentoId,
      parcela: linha.parcela,
      valor: linha.valor,
      chaveCategoria: chaveDaCategoria(linha.categoria),
    })),
    avulsos,
    decisoes: { meios: meiosUsados, entradas: entradasUsadas },
  };
}

export function planejarCategorias(
  aba: AbaLida,
  existentes: ReadonlyArray<Categoria>,
): OperacoesDaImportacao["categorias"] {
  // A grafia que vale é a da primeira linha, e a tabela vem depois dos blocos
  // (IMP-03 AC 10 e 11). Linha não lida não cria categoria.
  const grafias = new Map<string, string>();
  for (const texto of [
    ...[...aba.fixos, ...aba.cartao, ...aba.gastos].map((linha) => linha.categoria),
    ...aba.categoriasDaTabela,
  ]) {
    const chave = chaveDaCategoria(texto);
    if (chave !== null && !grafias.has(chave)) {
      grafias.set(chave, texto.trim());
    }
  }
  return [...grafias].map(([chave, grafia]) => {
    const existente = existentes.find((categoria) => normalizarNome(categoria.nome) === chave);
    if (existente === undefined) {
      return { chave, grafia, acao: "CRIAR" as const, categoriaId: null };
    }
    const acao = existente.arquivadaEm === null ? "REAPROVEITAR" : "REATIVAR";
    return { chave, grafia, acao, categoriaId: existente.id };
  });
}
