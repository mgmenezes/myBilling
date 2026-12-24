import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { criarCategoria } from "@/app/actions/categorias";
import { excluirCompraDestaParcela } from "@/app/actions/compras";
import {
  cancelarLancamento,
  editarLancamento,
  editarValor,
  trocarCategoria,
} from "@/app/actions/lancamentos";
import { criarMeioDePagamento } from "@/app/actions/meios-de-pagamento";
import { alternarPagamento } from "@/app/actions/pagamentos";
import {
  contarFiltrosAtivos,
  type FiltroDeLancamentos,
  filtrarLancamentos,
  type Situacao,
} from "@/application/mes/filtrar-lancamentos";
import { filtrosAtivos } from "@/application/mes/filtros-ativos";
import { nomesDosCartoes, nomesDosMeios } from "@/application/mes/nomes-dos-cartoes";
import { obterVisaoMensal } from "@/application/mes/obter-visao-mensal/handler";
import { ordenarLancamentos } from "@/application/mes/ordenar-lancamentos";
import { totaisDoTopo } from "@/application/mes/separar-todo-mes";
import { totaisPorCategoria } from "@/application/mes/totais-por-categoria";
import {
  MESES_DE_PROJECAO,
  materializarRecorrencias,
} from "@/application/recorrencias/materializar/handler";
import { BarraDeFiltrosCompacta } from "@/components/barra-de-filtros-compacta";
import { DialogoDeCadastro } from "@/components/dialogo-de-cadastro";
import { EdicaoNaLista } from "@/components/edicao-na-lista";
import { FiltrosDeLancamentos } from "@/components/filtros-de-lancamentos";
import { NavegacaoDosFiltros } from "@/components/filtros-na-url";
import { itensEditaveis } from "@/components/itens-editaveis";
import { TabelaLancamentos } from "@/components/tabela-lancamentos";
import { corDaCategoria, criarCompetencia, dataPadraoDoLancamento, type Natureza } from "@/domain";
import { criarRepositorios } from "@/infrastructure/container";
import { db } from "@/infrastructure/db/client";
import { RecorrenciaRepositoryDrizzle } from "@/infrastructure/db/repositories/recorrencia.repository";
import { COOKIE_BLOCOS_RECOLHIDOS, lerBlocosRecolhidos } from "@/lib/blocos-recolhidos";
import { formatarBRL, formatarCompetencia } from "@/lib/formatar";
import { COOKIE_ORDEM, lerOrdem } from "@/lib/ordem-dos-lancamentos";
import { hojeEm } from "@/lib/relogio";
import { sessaoDaUI } from "../../sessao";
import { CadastroDeLancamento } from "../cadastro-de-lancamento";

/**
 * Lançamentos do mês, com busca e filtros.
 *
 * O filtro vem da URL e é aplicado no servidor pela **mesma** função que o
 * indicador do painel usa para montar o link. É isso que garante que a soma
 * dos lançamentos listados bata com o número que foi clicado lá.
 *
 * **O que é de Todo mês entra na conta, e não nas linhas** (FTM-01, FTM-02).
 * A tabela recebe a lista filtrada inteira, com as ocorrências de fixo e de
 * entrada fixa, e as mostra em duas linhas de resumo que levam a Todo mês. A
 * contagem e os totais do topo também são da lista inteira: tirar as
 * ocorrências antes de contar faria o topo discordar do indicador clicado.
 *
 * O cadastro mora aqui num diálogo, e também aberto na coluna de ação da
 * Visão geral (TRES-03): o dono quer lançar sem sair dela. Os dois lugares
 * montam o mesmo `CadastroDeLancamento`.
 *
 * **O cadastro abre num diálogo, a partir de um botão no topo.** Ele ficava no
 * rodapé, e com oito ou dez gastos fixos na lista cadastrar algo exigia rolar
 * tudo. O `<dialog>` nativo resolve sem inverter a ordem da página, que é o
 * outro caminho possível — e que trocaria um incômodo raro, cadastrar, por um
 * frequente, ler o mês.
 *
 * Dentro do diálogo, um alternador entre os dois formulários. Empilhá-los
 * obrigaria a rolar por um que a pessoa não quer para alcançar o que quer.
 */

export const dynamic = "force-dynamic";

function texto(valor: string | string[] | undefined): string | undefined {
  if (typeof valor !== "string" || valor.trim() === "") {
    return undefined;
  }
  return valor;
}

export default async function PaginaDeLancamentos({
  params,
  searchParams,
}: PageProps<"/[competencia]/lancamentos">) {
  await sessaoDaUI();

  const { competencia } = await params;
  const query = await searchParams;
  const resultado = criarCompetencia(competencia);
  if (!resultado.ok) {
    notFound();
  }

  /*
   * A competência **corrente**, que é outra coisa que a competência aberta.
   *
   * "Vencido" é não pago de competência anterior à de hoje. Comparar com o
   * segmento de rota nunca dá vencido, porque todo lançamento listado é
   * exatamente daquela competência — o defeito nunca esteve em `situacaoDe`,
   * esteve no argumento que ela recebia (VENC-01, AC 5).
   *
   * Sai de `hojeEm()`, que resolve o dia no fuso da casa, e o mês é o prefixo
   * `'YYYY-MM'` desse dia: comparação textual, sem objeto de data (AD-002).
   * Resolvida por requisição, e não em tempo de build, porque a página é
   * `force-dynamic` — o mês vira sozinho à meia-noite do dia 1.
   */
  const hoje = hojeEm();
  const corrente = criarCompetencia(hoje.slice(0, 7));
  if (!corrente.ok) {
    /* Falha visível. Cair para a competência aberta classificaria tudo como
       pendente em silêncio, que é precisamente o defeito de origem. */
    throw new Error("não foi possível resolver a competência corrente");
  }

  const situacaoBruta = texto(query.situacao);
  const naturezaBruta = texto(query.natureza);

  const filtro: FiltroDeLancamentos = {
    busca: texto(query.busca),
    categoriaId: texto(query.categoriaId),
    meioPagamentoId: texto(query.meioPagamentoId),
    usuarioId: texto(query.usuarioId),
    situacao:
      situacaoBruta === "PENDENTE" || situacaoBruta === "PAGO" || situacaoBruta === "VENCIDO"
        ? (situacaoBruta as Situacao)
        : undefined,
    natureza:
      naturezaBruta === "DESPESA" || naturezaBruta === "RECEITA" || naturezaBruta === "INVESTIMENTO"
        ? (naturezaBruta as Natureza)
        : undefined,
  };

  const repositorios = criarRepositorios();
  /* Mesma materialização do painel: as duas páginas mostram o mês, e abrir uma
   * ou outra primeiro não pode mudar o que existe. */
  const recorrencias = new RecorrenciaRepositoryDrizzle(db());
  await materializarRecorrencias(
    { recorrencias, movimentos: repositorios.movimentos },
    resultado.value,
    MESES_DE_PROJECAO,
  );
  const [visao, meios, categorias, todasAsCategorias, usuarios] = await Promise.all([
    obterVisaoMensal(repositorios, resultado.value),
    repositorios.cadastros.listarMeiosDePagamentoDisponiveis(),
    repositorios.cadastros.listarCategoriasDisponiveis(),
    repositorios.cadastros.listarTodasAsCategorias(),
    repositorios.cadastros.listarUsuarios(),
  ]);

  const visiveis = filtrarLancamentos(visao.lancamentos, filtro, corrente.value);
  /* Entrada, gasto e investimento não se somam: com mais de uma natureza na
     lista, um total para cada (FTM-02, AC 7). */
  const totais = totaisDoTopo(visiveis).map(({ rotulo, valor }) => ({
    rotulo,
    valor: formatarBRL(valor),
  }));
  const temFiltro = contarFiltrosAtivos(filtro) > 0;
  const nomePorCartao = await nomesDosCartoes(repositorios.cadastros, visao.lancamentos, meios);
  /* O lançamento carrega só o id da categoria; o nome vive no cadastro, e é
     aqui que os dois se encontram — uma vez, e não por linha da tabela. Todas,
     arquivadas inclusive: o gasto que ainda tem uma arquivada a vê pelo nome no
     seletor, que só oferece as ativas (TRC-02, AC 3). */
  const nomePorCategoria = new Map(todasAsCategorias.map((c) => [c.id, c.nome]));
  /* Do mês inteiro, e não do que sobrou do filtro: renomear um item durante uma
     busca pode tirá-lo da lista com a janela dele ainda aberta. A ocorrência
     de fixo fica de fora: ela não tem linha aqui (FTM-01). */
  const editaveis = itensEditaveis(visao.lancamentos, {
    meios: await nomesDosMeios(
      repositorios.cadastros,
      visao.lancamentos.filter((item) => item.lancamento.origem !== "RECORRENCIA"),
      [...nomePorCartao].map(([id, nome]) => ({ id, nome })),
    ),
    categorias: nomePorCategoria,
  });
  /* Os chips somam o mês inteiro, e não o que sobrou do filtro: o total de
     cada categoria é o de "Gastos por categoria" na Visão geral, e não muda
     quando outro filtro entra (LST-01, AC 2). Cada um leva a cor em uso da
     categoria, das mesmas categorias de onde sai o nome (COR-03, AC 4), e a
     arquivada vai na neutra, com o nome dela, como no seletor da linha
     (COR-02, AC 5). */
  const gastoPorCategoria = totaisPorCategoria(
    visao.lancamentos,
    resultado.value,
    visao.competenciaView.totalGastos,
    new Map(todasAsCategorias.map((c) => [c.id, c])),
  );
  /* Montadas uma vez: os dois formulários do alternador e o seletor de cada
     linha recebem as mesmas. A cor em uso vai junto, para o seletor da linha
     (COR-03, AC 2); os formulários a ignoram. */
  const opcoesDeCategoria = categorias.map((c) => ({
    id: c.id,
    nome: c.nome,
    cor: corDaCategoria(c),
  }));
  const opcoesDeUsuario = usuarios.map((u) => ({ id: u.id, nome: u.nome }));
  /* Hoje, se hoje for deste mês; senão o dia 1 (CAD-04, AC 10). Resolvido aqui
     porque quem conhece o relógio é a borda, e no fuso da casa — nunca o da
     máquina, que às 21h de 31/03 já está em abril. */
  const dataPadrao = dataPadraoDoLancamento(resultado.value, hoje);
  /* Lido aqui, e não no navegador: o bloco que a pessoa recolheu já sai
     fechado no HTML, sem abrir e fechar diante dela (LST-02, AC 4). */
  const cookiesDaPagina = await cookies();
  const recolhidos = lerBlocosRecolhidos(cookiesDaPagina.get(COOKIE_BLOCOS_RECOLHIDOS)?.value);
  /* Também do cookie: a lista já sai na última ordem escolhida (ORD-01, AC 9). */
  const ordem = lerOrdem(cookiesDaPagina.get(COOKIE_ORDEM)?.value);
  /* Os filtros da URL com o nome que a barra compacta mostra (LST-03, AC 4).
     O nome da categoria sai do mesmo mapa da tabela, arquivadas inclusive. */
  const ativos = filtrosAtivos(filtro, {
    categorias: nomePorCategoria,
    meios: new Map(meios.map((m) => [m.id, m.nome])),
    usuarios: new Map(usuarios.map((u) => [u.id, u.nome])),
  });

  /*
   * **Um cartão de filtros só, que muda de lugar por CSS** (DENS-03). Abaixo de
   * 1.536 px a página é a de antes: cabeçalho, filtros e lista numa coluna de
   * até 1.024 px. A partir de 1.536 px vira uma grade de duas colunas: a lista
   * no centro, com até 1.100 px, e os filtros presos numa coluna à direita,
   * separada por uma linha fina. Um só `#cartao-de-filtros` e um só
   * `<search>`: as buscas da tela e dos testes continuam achando o mesmo
   * cartão, e a barra compacta, que o observa, nunca o vê sair da tela quando
   * ele está preso, então não aparece.
   *
   * Por que 1.536 px, e não 1.280 px: com o menu e a coluna, uma janela de
   * 1.280 px deixaria 656 px para a lista, menos que os 736 px de antes.
   */
  return (
    <div className="mx-auto grid w-full max-w-conteudo gap-6 px-4 py-8 max-md:grid-cols-1 max-md:gap-4 max-md:pt-4 max-md:pb-8 sm:px-6 sm:py-10 2xl:max-w-none 2xl:grid-cols-[minmax(0,1fr)_18rem] 2xl:gap-0 2xl:p-0">
      <div className="flex flex-wrap items-center justify-between gap-4 2xl:col-start-1 2xl:row-start-1 2xl:mx-auto 2xl:w-full 2xl:max-w-[1100px] 2xl:px-6 2xl:pt-10 2xl:pb-6">
        <h1 className="text-[28px] leading-[1.1] sm:text-[34px]">Lançamentos</h1>
        <DialogoDeCadastro
          rotuloDoBotao="+ Novo lançamento"
          rotuloCurto="+ Novo"
          titulo="Novo lançamento"
        >
          <CadastroDeLancamento
            competencia={resultado.value}
            dataPadrao={dataPadrao}
            meios={meios}
            categorias={opcoesDeCategoria}
            usuarios={opcoesDeUsuario}
            horizonte={[
              { competencia: resultado.value, saldo: visao.competenciaView.saldo },
              ...visao.futuro.map(({ competencia, saldo }) => ({ competencia, saldo })),
            ]}
          />
        </DialogoDeCadastro>
      </div>

      <NavegacaoDosFiltros>
        {/* A coluna, da altura da página, leva a linha fina; o cartão dentro
            dela fica preso no alto. O id é o que a barra compacta observa e
            para onde "Filtros" leva. */}
        <div className="2xl:col-start-2 2xl:row-span-2 2xl:row-start-1 2xl:border-l 2xl:border-line">
          <div
            id="cartao-de-filtros"
            className="2xl:sticky 2xl:top-0 2xl:max-h-dvh 2xl:overflow-y-auto"
          >
            <FiltrosDeLancamentos
              categorias={gastoPorCategoria}
              meios={meios.map((m) => ({ id: m.id, nome: m.nome }))}
              usuarios={usuarios.map((u) => ({ id: u.id, nome: u.nome }))}
              ordem={ordem}
              totais={totais}
              quantidadeVisivel={visiveis.length}
            />
          </div>
        </div>
        <BarraDeFiltrosCompacta alvo="cartao-de-filtros" ativos={ativos} />
      </NavegacaoDosFiltros>

      {/*
          Distinguir "mês sem lançamento" de "nenhum resultado para este filtro"
          (LANC-03). São situações diferentes e a saída de cada uma é diferente:
          uma pede cadastro, a outra pede limpar filtro.
        */}
      <div className="min-w-0 2xl:col-start-1 2xl:row-start-2 2xl:mx-auto 2xl:w-full 2xl:max-w-[1100px] 2xl:px-6 2xl:pb-10">
        <EdicaoNaLista
          contexto={{
            rotuloDaCompetencia: formatarCompetencia(resultado.value),
            itens: editaveis,
            meios: meios.map((m) => ({
              id: m.id,
              nome: m.nome,
              geraFatura: m.tipo === "CARTAO_CREDITO",
            })),
            categorias: categorias.map((c) => ({ id: c.id, nome: c.nome })),
            usuarios: opcoesDeUsuario,
            editarLancamento,
            criarCategoria,
            criarMeioDePagamento,
          }}
        >
          {visao.lancamentos.length > 0 && visiveis.length === 0 ? (
            <p className="rounded-xl border border-dashed border-line px-6 py-12 text-center text-[15px] text-ink-muted">
              Nenhum lançamento corresponde aos filtros aplicados. O mês tem{" "}
              {visao.lancamentos.length} lançamentos no total.
            </p>
          ) : (
            <TabelaLancamentos
              lancamentos={ordenarLancamentos(temFiltro ? visiveis : visao.lancamentos, ordem)}
              cartoes={nomePorCartao}
              categorias={nomePorCategoria}
              opcoesDeCategoria={opcoesDeCategoria}
              competencia={resultado.value}
              competenciaCorrente={corrente.value}
              alternarPagamento={alternarPagamento}
              editarValor={editarValor}
              excluir={cancelarLancamento}
              excluirCompra={excluirCompraDestaParcela}
              trocarCategoria={trocarCategoria}
              recolhidos={recolhidos}
              comFiltro={temFiltro}
            />
          )}
        </EdicaoNaLista>
      </div>
    </div>
  );
}
