import type { CadastroRepository } from "@/application/ports/repositories";
import type { LancamentoDoMes } from "./obter-visao-mensal/handler";

/**
 * O nome do cartão de cada linha do bloco Cartão de Crédito (ORD-02).
 *
 * A página já tem os meios ativos, e quase sempre bastam. Só o cartão
 * arquivado, que continua nas compras feitas nele, precisa ser buscado, uma vez
 * por cartão (ORD-02, AC 5; CART-03, AC 6).
 */
export async function nomesDosCartoes(
  cadastros: Pick<CadastroRepository, "buscarMeioDePagamento">,
  lancamentos: ReadonlyArray<LancamentoDoMes>,
  ativos: ReadonlyArray<{ readonly id: string; readonly nome: string }>,
): Promise<ReadonlyMap<string, string>> {
  return nomesDosMeios(
    cadastros,
    lancamentos.filter((item) => item.bloco === "CARTAO"),
    ativos,
  );
}

/**
 * O nome do meio de cada lançamento, qualquer que seja o bloco. A janela de
 * edição mostra também a conta arquivada, que a lista não mostra (EDL-02, AC 6).
 */
export async function nomesDosMeios(
  cadastros: Pick<CadastroRepository, "buscarMeioDePagamento">,
  lancamentos: ReadonlyArray<LancamentoDoMes>,
  ativos: ReadonlyArray<{ readonly id: string; readonly nome: string }>,
): Promise<ReadonlyMap<string, string>> {
  const nomes = new Map(ativos.map((meio) => [meio.id, meio.nome]));
  const faltam = new Set(
    lancamentos.map((item) => item.lancamento.meioPagamentoId).filter((id) => !nomes.has(id)),
  );
  const arquivados = await Promise.all(
    [...faltam].map((id) => cadastros.buscarMeioDePagamento(id)),
  );
  for (const meio of arquivados) {
    if (meio !== null) {
      nomes.set(meio.id, meio.nome);
    }
  }
  return nomes;
}
