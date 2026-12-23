import type { RepositoriosTransacionais, Transacao } from "@/application/ports/repositories";
import {
  err,
  geraFatura,
  type Lancamento,
  type LancamentoEditado,
  ok,
  planejarEdicaoDoLancamento,
  type Result,
} from "@/domain";
import { editarValor } from "../editar-valor/handler";

/**
 * Salvar a janela de edição de um avulso ou de uma parcela (EDL-01).
 *
 * O caso de uso não decide até onde a edição vai: `planejarEdicaoDoLancamento`
 * decide. Ele carrega o lançamento, confere o meio e a categoria, pede o plano
 * e o executa numa transação só. O valor passa por `editarValor`, para que a
 * janela e o toque na linha tenham o mesmo efeito.
 *
 * Toda recusa acontece antes da primeira escrita. Depois dela, só exceção, e a
 * transação desfaz tudo (AC 12).
 */

export type CodigoErroEdicaoDeLancamento =
  | "LANCAMENTO_NAO_ENCONTRADO"
  | "LANCAMENTO_DE_FIXO"
  | "MEIO_PAGAMENTO_NAO_ENCONTRADO"
  | "MEIO_PAGAMENTO_ARQUIVADO"
  | "CATEGORIA_NAO_ENCONTRADA"
  | "ENTRADA_EM_CARTAO"
  | "VALOR_NAO_POSITIVO";

/** Só o que a pessoa mudou na janela; o que falta fica como está no banco (AC 15). */
export interface EntradaEditarLancamento
  extends Partial<{ readonly [C in keyof LancamentoEditado]: LancamentoEditado[C] | undefined }> {
  readonly lancamentoId: string;
}

type Recusa = { readonly code: CodigoErroEdicaoDeLancamento };

export async function editarLancamento(
  transacao: Transacao,
  entrada: EntradaEditarLancamento,
): Promise<Result<{ readonly mudou: boolean }, Recusa>> {
  return transacao.executar(async (repos) => {
    const atual = await repos.movimentos.buscarPorId(entrada.lancamentoId);
    /* Cancelado não aparece em lista nenhuma: para a edição, ele não existe. */
    if (atual === null || atual.canceladoEm !== null) {
      return err({ code: "LANCAMENTO_NAO_ENCONTRADO" });
    }
    if (atual.origem === "RECORRENCIA") {
      return err({ code: "LANCAMENTO_DE_FIXO" });
    }

    const editado = comOQueNaoMudou(atual, entrada);
    const meio = await conferirMeio(repos, atual, editado.meioPagamentoId);
    if (!meio.ok) {
      return meio;
    }
    if (!(await categoriaServe(repos, atual, editado.categoriaId))) {
      return err({ code: "CATEGORIA_NAO_ENCONTRADA" });
    }

    const plano = planejarEdicaoDoLancamento(atual, editado, meio.value.geraFatura);
    if (!plano.ok) {
      return err({ code: "ENTRADA_EM_CARTAO" });
    }

    const { campos, valor } = plano.value;
    /* O valor primeiro: é o único que ainda pode recusar, e nada foi gravado. */
    if (valor !== null) {
      const gravado = await editarValor(repos, { lancamentoId: atual.id, valor });
      if (!gravado.ok) {
        return gravado;
      }
    }

    const mudouCampo = Object.keys(campos).length > 0;
    if (mudouCampo) {
      if (plano.value.alcance === "COMPRA") {
        await repos.compras.editarDados(plano.value.compraId, plano.value.campos);
      } else {
        await repos.movimentos.editarAvulso(atual.id, plano.value.campos);
      }
    }
    return ok({ mudou: mudouCampo || valor !== null });
  });
}

/**
 * O lançamento como a pessoa o quer: os campos em que ela mexeu, sobre o que está
 * no banco **agora**. Completar com o que a janela mostrava devolveria ao valor
 * antigo o que a outra pessoa mudou nesse meio-tempo.
 */
function comOQueNaoMudou(atual: Lancamento, entrada: EntradaEditarLancamento): LancamentoEditado {
  return {
    descricao: entrada.descricao ?? atual.descricao,
    natureza: entrada.natureza ?? atual.natureza,
    valor: entrada.valor ?? atual.valor,
    dataEvento: entrada.dataEvento ?? atual.dataEvento,
    /* `null` é "sem categoria", uma escolha; só a ausência é "não mexi". */
    categoriaId: entrada.categoriaId === undefined ? atual.categoriaId : entrada.categoriaId,
    usuarioId: entrada.usuarioId ?? atual.usuarioId,
    meioPagamentoId: entrada.meioPagamentoId ?? atual.meioPagamentoId,
    jaPago: entrada.jaPago ?? atual.pagoEm !== null,
  };
}

/**
 * O meio que já era do lançamento serve mesmo arquivado: corrigir um nome não
 * pode obrigar a trocar o cartão (AC 9). Escolher um arquivado é recusado, como
 * no cadastro.
 */
async function conferirMeio(
  repos: RepositoriosTransacionais,
  atual: Lancamento,
  meioPagamentoId: string,
): Promise<Result<{ readonly geraFatura: boolean }, Recusa>> {
  const meio = await repos.cadastros.buscarMeioDePagamento(meioPagamentoId);
  if (meio === null) {
    return err({ code: "MEIO_PAGAMENTO_NAO_ENCONTRADO" });
  }
  if (meio.arquivadoEm !== null && meio.id !== atual.meioPagamentoId) {
    return err({ code: "MEIO_PAGAMENTO_ARQUIVADO" });
  }
  return ok({ geraFatura: geraFatura(meio) });
}

/** A mesma regra do meio: a que já era do lançamento serve, arquivada ou não. */
async function categoriaServe(
  repos: RepositoriosTransacionais,
  atual: Lancamento,
  categoriaId: string | null,
): Promise<boolean> {
  if (categoriaId === null || categoriaId === atual.categoriaId) {
    return true;
  }
  const categoria = await repos.cadastros.buscarCategoria(categoriaId);
  return categoria !== null && categoria.arquivadaEm === null;
}
