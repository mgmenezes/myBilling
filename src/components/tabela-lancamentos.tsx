import { ArrowsClockwiseIcon, CaretRightIcon } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import type { excluirCompraDestaParcela as excluirCompraAction } from "@/app/actions/compras";
import type {
  cancelarLancamento as cancelarAction,
  editarValor as editarValorAction,
  trocarCategoria as trocarCategoriaAction,
} from "@/app/actions/lancamentos";
import type { alternarPagamento as alternarPagamentoAction } from "@/app/actions/pagamentos";
import { situacaoDe } from "@/application/mes/filtrar-lancamentos";
import { gruposDoCartao } from "@/application/mes/grupos-do-cartao";
import type { LancamentoDoMes } from "@/application/mes/obter-visao-mensal/handler";
import { type ResumoDeFixos, separarTodoMes } from "@/application/mes/separar-todo-mes";
import { type BlocoDoMes, type Cents, type Competencia, somar, ZERO_CENTS } from "@/domain";
import { CHAVES_DE_GRUPO, type ChaveDeBloco, type ChaveRecolhivel } from "@/lib/blocos-recolhidos";
import { formatarBRL, formatarData } from "@/lib/formatar";
import { BlocoRecolhivel } from "./bloco-recolhivel";
import { BotaoAbrirCadastro } from "./botao-abrir-cadastro";
import { BotaoExcluir } from "./botao-excluir";
import { BotaoPago } from "./botao-pago";
import { BotaoEditar } from "./edicao-na-lista";
import { ExcluirParcelas } from "./excluir-parcelas";
import { GrupoRecolhivel } from "./grupo-recolhivel";
import { MenuDaLinha } from "./menu-da-linha";
import { SECAO_DE_ENTRADAS, SECAO_DE_SAIDAS } from "./secoes-de-todo-mes";
import { SeletorDeCategoria, type SeletorDeCategoriaProps } from "./seletor-de-categoria";
import { restoDaParcela } from "./texto-da-parcela";
import { Chip } from "./ui";
import { corDaNatureza } from "./valor-da-natureza";
import { ValorEditavel } from "./valor-editavel";

/**
 * Os lançamentos do mês que não se repetem: Entradas avulsas, Cartão de
 * Crédito e Gastos do Mês, e acima deles o resumo do que mora em Todo mês
 * (FTM-01, FTM-02).
 *
 * **O que é de Todo mês não tem linha aqui.** A ocorrência de fixo e a de
 * entrada fixa apareciam nos blocos "Fixos" e "Entradas", repetindo linha por
 * linha a tela de Todo mês. Agora cada grupo é uma linha de resumo, com
 * quantas são, quanto somam e quantas faltam, que leva para lá: é em Todo mês
 * que se paga, se acerta o valor e se edita o fixo. O resumo é contado sobre a
 * lista recebida, com os filtros já aplicados, e some quando nada do grupo
 * corresponde. Assim as linhas mais os resumos somam o número que a pessoa
 * clicou na Visão geral.
 *
 * **Sem filtro, Cartão de Crédito e Gastos do Mês aparecem mesmo vazios**: é o
 * que permite ler a ausência como ausência, não como esquecimento. Com busca
 * ou filtro, só os que têm resultado: quem procura quer o que achou (CEL-04).
 *
 * **"Entradas avulsas" só aparece quando existe alguma.** O salário não está
 * mais neste bloco, e um bloco de entradas vazio em todo mês diria que falta
 * dinheiro entrando. O convite para lançar uma entrada continua no botão
 * "+ Novo lançamento".
 *
 * **A tabela não decide o bloco.** Ela lê `item.bloco`, carimbado por
 * `obterVisaoMensal` com a mesma função que o painel usa para somar. Ela nunca
 * recebe o conjunto de cartões, então classificar diferente do painel não é
 * apenas improvável: é impossível de escrever.
 *
 * **Uma única árvore de DOM para as duas larguras.** A tabela vira cartões
 * empilhados por CSS (`block` abaixo de `md`, `table-*` a partir dele), em vez
 * de duas listas renderizadas em paralelo com uma escondida. Conteúdo
 * duplicado no DOM quebra leitor de tela e busca de página.
 *
 * **No celular, três linhas por lançamento, sem caixa em volta** (CEL-03):
 * descrição e valor; data e cartão; categoria, situação e "⋯". A linha da
 * tabela vira um `flex` que quebra, as células trocam de lugar por `order`, e
 * os dois pseudo-elementos de largura inteira marcam onde cada linha termina.
 *
 * Em 400 pixels nada força largura: sem `min-width`, sem coluna fixa, e
 * **sem `overflow-x: hidden`**, porque esconder a barra faria a medição do e2e
 * passar sem significar nada (UI-03, AC 9).
 *
 * Pago e previsto se distinguem por preenchimento do selo, não por cor. Quem
 * não separa verde de vermelho continua lendo a diferença. **O selo é também o
 * botão** que alterna o pagamento — é o único ponto cliente desta árvore, e
 * está isolado em `BotaoPago` para a tabela continuar no servidor.
 *
 * **O terceiro estado vem ao lado do selo, e não dentro dele.** O selo é um
 * toggle de duas posições: pago e não pago. Vencido não é uma terceira posição
 * desse toggle — é uma leitura do calendário sobre o não pago, e escrevê-la no
 * rótulo do botão diria que existe um terceiro clique. Ele entra como selo
 * próprio, com a palavra escrita, pelo mesmo princípio do `BotaoPago`: o
 * estado está no texto, e a cor só repete o que o texto já disse.
 *
 * **O vazio do mês oferece a saída, e não só a notícia.** O texto mandava
 * cadastrar "abaixo", e o cadastro subiu para o topo no AD-014: a frase passou
 * a apontar para um lugar onde não há nada. Em vez de corrigir a direção, o
 * estado vazio passa a carregar o próprio controle — ele aciona o diálogo que
 * já está montado, de modo que a posição do cadastro deixa de ser uma
 * informação que o texto precisa acertar (VAZIO-01, ACs 1 e 4).
 *
 * **A parcela fica junto da descrição, e não numa coluna** (LST-05, que
 * substitui o BLOCO-01 AC 7). A coluna "Parcela" existia só no bloco do
 * Cartão, e lá era a mais estreita de seis: "(faltam 3 depois desta)" quebrava
 * palavra por palavra e a tabela passava da margem. Na lista densa ela fica
 * curta, logo depois da descrição, "2/4 · faltam 2" (DENS-01). No lugar da coluna fica a categoria, que é o dado que
 * faltava para saber o que foi cada gasto sem abrir nada.
 *
 * **Na entrada a categoria é "Receita"; no gasto, um seletor.** A entrada é
 * sempre receita, e o "Sem categoria" que ela mostrava parecia erro da
 * importação (TRC-01). Tudo que não é entrada, investimento inclusive, troca a
 * categoria na própria linha (TRC-02). O seletor é cliente, isolado em
 * `SeletorDeCategoria` como o selo de pago, e a tabela continua no servidor.
 *
 * **Cada bloco recolhe pelo cabeçalho, e o cabeçalho diz o que está
 * recolhido** (LST-02): quantos, quanto e quantos a pagar, contados sobre as
 * linhas que a tabela recebeu, ou seja, com os filtros já aplicados. O
 * disclosure é cliente, em `BlocoRecolhivel`; as linhas continuam saindo
 * daqui. Quais blocos começam fechados vem da página, que leu o cookie. No
 * Cartão, "Parcelados" e "Avulsos" também recolhem, cada um pelo título dele
 * (RGC-01), em `GrupoRecolhivel`.
 */

interface BlocoDeDespesa {
  readonly id: string;
  readonly titulo: string;
  readonly bloco: BlocoDoMes;
}

/**
 * A ordem da planilha, com as entradas antes de tudo: dinheiro entra antes de
 * sair, e é o primeiro número que a pessoa procura ao abrir o mês.
 *
 * O bloco "FIXOS" continua existindo para a Visão geral, que soma por ele; a
 * lista é que não o desenha mais (FTM-01, AC 2).
 */
const BLOCOS_DE_DESPESA: ReadonlyArray<BlocoDeDespesa> = [
  { id: "cartao", titulo: "Cartão de Crédito", bloco: "CARTAO" },
  { id: "avulsos", titulo: "Gastos do Mês", bloco: "AVULSOS" },
];

/* Com ponteiro fino a linha baixa: o seletor baixa para 36 px, o selo para
   32 px, e a célula fica com 4 px de respiro em cima e 12 px dos lados. A
   linha mede 44 px, e o dobro de lançamentos cabe na tela (DENS-01, AC 1). No
   toque, 44 px de alvo e o respiro de antes (TOQUE-01). */
const CELULA =
  "block md:table-cell md:px-4 md:py-3.5 md:align-top md:pointer-fine:px-3 md:pointer-fine:py-1 md:pointer-fine:align-middle";
/* Onde uma linha do lançamento termina e a outra começa, no celular (CEL-03). */
const LINHA_NO_CELULAR =
  "max-md:relative max-md:flex max-md:flex-wrap max-md:items-baseline max-md:gap-x-2 max-md:border-b max-md:border-line max-md:pt-2.5 max-md:pb-1 " +
  "max-md:before:order-3 max-md:before:basis-full max-md:before:content-[''] " +
  "max-md:after:order-6 max-md:after:basis-full max-md:after:content-['']";
const CABECALHO = "md:px-4 md:pb-2 text-left text-[13px] font-medium text-ink-muted";

export function TabelaLancamentos({
  lancamentos,
  categorias,
  cartoes,
  competencia,
  competenciaCorrente,
  alternarPagamento,
  editarValor,
  excluir,
  excluirCompra,
  opcoesDeCategoria,
  trocarCategoria,
  recolhidos = [],
  comFiltro = false,
}: {
  /**
   * O que a tela mostra, com os filtros já aplicados, **inclusive as
   * ocorrências de Todo mês**: é delas que saem as linhas de resumo.
   */
  readonly lancamentos: ReadonlyArray<LancamentoDoMes>;
  /**
   * Id para nome, **inclusive das arquivadas**. O lançamento só carrega o id; o
   * nome vive no cadastro. Arquivada não é opção do seletor, mas o gasto que
   * ainda a tem precisa vê-la pelo nome (TRC-02, AC 3).
   */
  readonly categorias: ReadonlyMap<string, string>;
  /**
   * Id para nome dos cartões que aparecem no mês, **inclusive os arquivados**:
   * a compra continua no cartão em que foi feita (ORD-02, AC 5).
   */
  readonly cartoes: ReadonlyMap<string, string>;
  /** As ativas, na ordem dos formulários: são as opções do seletor. */
  readonly opcoesDeCategoria: SeletorDeCategoriaProps["categorias"];
  /** O mês aberto: é para o Todo mês dele que as linhas de resumo levam. */
  readonly competencia: Competencia;
  /**
   * O mês de hoje, e não o mês aberto. É o argumento que decide se um não pago
   * está vencido, e é obrigatório de propósito: um padrão silencioso aqui
   * devolveria o defeito que VENC-01 veio corrigir.
   */
  readonly competenciaCorrente: Competencia;
  /** A action chega por prop: a tabela não conhece infraestrutura nenhuma. */
  readonly alternarPagamento: typeof alternarPagamentoAction;
  /** A correção do valor de avulso e parcela, na própria linha (EDV-02). */
  readonly editarValor: typeof editarValorAction;
  /** O "Excluir" de dois toques do avulso. */
  readonly excluir: typeof cancelarAction;
  /** O "Excluir" da parcela, desta em diante (EXC-01). */
  readonly excluirCompra: typeof excluirCompraAction;
  readonly trocarCategoria: typeof trocarCategoriaAction;
  /** Os blocos e grupos que o cookie diz estarem recolhidos. Sem cookie, nenhum. */
  readonly recolhidos?: ReadonlyArray<ChaveRecolhivel>;
  /** Com busca ou filtro, o bloco sem resultado não aparece (CEL-04). */
  readonly comFiltro?: boolean;
}) {
  if (lancamentos.length === 0) {
    return (
      <div className="flex flex-col items-center gap-4 rounded-xl border border-dashed border-line px-6 py-12 text-center">
        <p className="text-[15px] text-ink-muted">
          Nenhum lançamento neste mês ainda. Cadastre o primeiro: um gasto avulso, uma entrada, ou
          uma compra parcelada cujas parcelas dos meses seguintes aparecem sozinhas.
        </p>
        <BotaoAbrirCadastro rotulo="+ Cadastrar o primeiro lançamento" />
      </div>
    );
  }

  const { linhas, entradasFixas, saidasFixas } = separarTodoMes(lancamentos);
  const despesas = linhas.filter((item) => item.lancamento.natureza === "DESPESA");
  const entradas = linhas.filter((item) => item.lancamento.natureza !== "DESPESA");
  const blocosDeDespesa = BLOCOS_DE_DESPESA.map((bloco) => ({
    ...bloco,
    itens: despesas.filter((item) => item.bloco === bloco.bloco),
  })).filter(({ itens }) => !comFiltro || itens.length > 0);

  return (
    <div className="flex flex-col gap-7 max-md:gap-4">
      {entradasFixas === null && saidasFixas === null ? null : (
        /* No celular, mais perto do primeiro bloco: com a linha de resumo, o
           primeiro lançamento ainda cabe na primeira tela (CEL-02, AC 11). */
        <ul aria-label="Em Todo mês" className="flex flex-col max-md:-mb-2">
          {entradasFixas === null ? null : (
            <ResumoDeTodoMes
              titulo="Entradas fixas"
              resumo={entradasFixas}
              emAberto="a receber"
              href={`/${competencia}/fixos#${SECAO_DE_ENTRADAS}`}
            />
          )}
          {saidasFixas === null ? null : (
            <ResumoDeTodoMes
              titulo="Fixos"
              resumo={saidasFixas}
              emAberto="a pagar"
              href={`/${competencia}/fixos#${SECAO_DE_SAIDAS}`}
            />
          )}
        </ul>
      )}
      {entradas.length === 0 ? null : (
        <BlocoDeLancamentos
          id="entradas"
          chave="ENTRADAS"
          recolhidos={recolhidos}
          titulo="Entradas avulsas"
          emAberto="a receber"
          categorias={categorias}
          cartoes={cartoes}
          competenciaCorrente={competenciaCorrente}
          alternarPagamento={alternarPagamento}
          editarValor={editarValor}
          excluir={excluir}
          excluirCompra={excluirCompra}
          opcoesDeCategoria={opcoesDeCategoria}
          trocarCategoria={trocarCategoria}
          itens={entradas}
        />
      )}
      {blocosDeDespesa.map((bloco) => (
        <BlocoDeLancamentos
          key={bloco.bloco}
          id={bloco.id}
          chave={bloco.bloco}
          recolhidos={recolhidos}
          titulo={bloco.titulo}
          emAberto="a pagar"
          categorias={categorias}
          cartoes={cartoes}
          competenciaCorrente={competenciaCorrente}
          alternarPagamento={alternarPagamento}
          editarValor={editarValor}
          excluir={excluir}
          excluirCompra={excluirCompra}
          opcoesDeCategoria={opcoesDeCategoria}
          trocarCategoria={trocarCategoria}
          itens={bloco.itens}
        />
      ))}
    </div>
  );
}

/** O que falta num grupo: a entrada se recebe, o gasto se paga (FTM-01, AC 6). */
type EmAberto = "a pagar" | "a receber";

/**
 * "12 · R$ 1.200,00 · 8 a pagar". Vencido é não pago lido pelo calendário,
 * e conta como a pagar.
 */
function resumoDoBloco(
  itens: ReadonlyArray<LancamentoDoMes>,
  competenciaCorrente: Competencia,
  emAberto: EmAberto,
): string {
  const total = itens.reduce<Cents>(
    (acumulado, item) => somar(acumulado, item.lancamento.valor),
    ZERO_CENTS,
  );
  const quantos = itens.filter((item) => situacaoDe(item, competenciaCorrente) !== "PAGO").length;
  return `${itens.length} · ${formatarBRL(total)} · ${quantos} ${emAberto}`;
}

/**
 * Um grupo de Todo mês, numa linha que leva para lá (FTM-02).
 *
 * É um link, e não um bloco que abre: as linhas dele não estão nesta página.
 * O título fica alinhado com o dos blocos de baixo, e o ícone no lugar da seta
 * deles é o de "Todo mês" no menu. No celular o resumo vai para a linha de
 * baixo, como o dos blocos, e o destino continua escrito à direita do título.
 */
function ResumoDeTodoMes({
  titulo,
  resumo,
  emAberto,
  href,
}: {
  readonly titulo: string;
  readonly resumo: ResumoDeFixos;
  readonly emAberto: EmAberto;
  /** Todo mês do mês aberto, na seção do grupo. */
  readonly href: string;
}) {
  return (
    <li>
      <Link
        href={href}
        className="group -mx-2 grid min-h-11 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-1.5 rounded-lg px-2 py-1 transition-colors max-md:py-0 duration-200 hover:bg-surface-strong md:grid-cols-[auto_auto_minmax(0,1fr)_auto] md:gap-x-3"
      >
        <ArrowsClockwiseIcon
          size={16}
          weight="bold"
          aria-hidden="true"
          className="text-ink-muted md:-mr-1.5"
        />
        <span className="text-[17px] font-medium tracking-[-0.01em] max-md:leading-6">
          {titulo}
        </span>
        {/* Os espaços são texto: sem eles o leitor de tela lê "Fixos3". A
            grade não os desenha. */}{" "}
        <span className="text-[14px] text-ink-muted max-md:col-span-2 max-md:col-start-2 max-md:row-start-2 max-md:leading-5">
          {resumo.quantidade} · {formatarBRL(resumo.total)} · {resumo.emAberto} {emAberto}
        </span>{" "}
        <span className="inline-flex items-center gap-1 justify-self-end text-[14px] text-primary-texto max-md:col-start-3 max-md:row-start-1">
          ver em Todo mês
          <CaretRightIcon
            size={14}
            weight="bold"
            aria-hidden="true"
            className="transition-transform duration-200 group-hover:translate-x-0.5"
          />
        </span>
      </Link>
    </li>
  );
}

function BlocoDeLancamentos({
  id,
  chave,
  recolhidos,
  titulo,
  emAberto,
  itens,
  categorias,
  cartoes,
  competenciaCorrente,
  alternarPagamento,
  editarValor,
  excluir,
  excluirCompra,
  opcoesDeCategoria,
  trocarCategoria,
}: {
  /** Identificador sem espaço: `aria-labelledby` é uma lista de ids. */
  readonly id: string;
  readonly chave: ChaveDeBloco;
  readonly recolhidos: ReadonlyArray<ChaveRecolhivel>;
  readonly titulo: string;
  readonly emAberto: EmAberto;
  readonly itens: ReadonlyArray<LancamentoDoMes>;
  readonly categorias: ReadonlyMap<string, string>;
  readonly cartoes: ReadonlyMap<string, string>;
  readonly competenciaCorrente: Competencia;
  readonly alternarPagamento: typeof alternarPagamentoAction;
  /** A correção do valor de avulso e parcela, na própria linha (EDV-02). */
  readonly editarValor: typeof editarValorAction;
  readonly excluir: typeof cancelarAction;
  readonly excluirCompra: typeof excluirCompraAction;
  readonly opcoesDeCategoria: SeletorDeCategoriaProps["categorias"];
  readonly trocarCategoria: typeof trocarCategoriaAction;
}) {
  /* Só o bloco do cartão diz em qual cartão a compra está (ORD-02, AC 4). */
  const mostraCartao = chave === "CARTAO";
  /* Parcela e compra avulsa em grupos, quando o bloco tem as duas (CCG-02).
     Os outros blocos, e o Cartão com um tipo só, listam numa sequência. */
  const grupos = mostraCartao ? gruposDoCartao(itens) : [];
  const linhas = (doGrupo: ReadonlyArray<LancamentoDoMes>) =>
    doGrupo.map((item) => {
      const { lancamento, parcela } = item;
      const cartao = mostraCartao ? cartoes.get(lancamento.meioPagamentoId) : undefined;
      return (
        <tr
          key={lancamento.id}
          /*
           * Uma régua só, entre as linhas, nunca acima e abaixo de cada
           * uma. Régua dupla em toda linha é o que faz uma tabela
           * parecer exportação de planilha.
           */
          className={`${LINHA_NO_CELULAR} md:table-row md:[&:not(:last-child)>td]:border-b md:[&:not(:last-child)>td]:border-line`}
        >
          <td
            className={`${CELULA} font-medium max-md:order-1 max-md:min-w-0 max-md:flex-1 max-md:wrap-anywhere`}
          >
            {lancamento.descricao}
            {/* A parcela na mesma linha, curta e apagada (DENS-01, AC 2):
                        a segunda linha de antes dobrava a altura da linha. O
                        espaço é texto, e não só margem: sem ele o leitor de tela
                        lê "Compra A1/3". */}
            {parcela === null ? null : " "}
            {parcela === null ? null : (
              <span className="ml-1 text-[13px] font-normal text-ink-muted">
                <span className="tabular">
                  {parcela.numero}/{parcela.total}
                </span>{" "}
                · {restoDaParcela(parcela.restantes)}
              </span>
            )}
          </td>
          {/* Com a coluna Cartão, quem cede largura é o seletor, e não a
                      descrição: senão a parcela vencida quebra em duas linhas
                      (DENS-01, AC 1; ORD-02, AC 7). */}
          <td
            className={`${CELULA} max-md:order-7 max-md:min-w-0 max-md:flex-1 max-md:self-center ${mostraCartao ? "xl:[&_select]:w-36" : ""}`}
          >
            {lancamento.natureza === "RECEITA" ? (
              <Chip tom="positivo">Receita</Chip>
            ) : (
              <SeletorDeCategoria
                lancamentoId={lancamento.id}
                descricao={lancamento.descricao}
                categoriaId={lancamento.categoriaId}
                categorias={opcoesDeCategoria}
                nomeDaGravada={
                  lancamento.categoriaId === null
                    ? undefined
                    : categorias.get(lancamento.categoriaId)
                }
                trocarCategoria={trocarCategoria}
              />
            )}
            {/* De 768 a 1.279 px não cabe mais uma coluna: o cartão vai
                        embaixo da categoria (ORD-02, AC 3). */}
            {cartao === undefined ? null : (
              <span className="mt-1 hidden text-[13px] text-ink-muted md:block xl:hidden">
                {cartao}
              </span>
            )}
          </td>
          {/* No celular o cartão fica ao lado da data. No
                      computador o nome comprido é cortado, e não quebra: a linha
                      continua baixa (DENS-01, AC 1). `w-0 min-w-full` tira o
                      nome da conta da largura, que é a do título da coluna. */}
          {mostraCartao ? (
            <td
              className={`${CELULA} text-ink-muted max-md:order-5 max-md:min-w-0 max-md:flex-1 max-md:text-[13px] md:max-xl:hidden!`}
            >
              <span title={cartao} className="block truncate xl:w-0 xl:min-w-full xl:text-[13px]">
                {cartao}
              </span>
            </td>
          ) : null}
          <td className={`${CELULA} tabular text-ink-muted max-md:order-4 max-md:text-[13px]`}>
            {formatarData(lancamento.dataEvento)}
          </td>
          <td className={`${CELULA} max-md:order-8 max-md:self-center`}>
            {/*
                    O menu "⋯" mora ao lado do selo, e não numa coluna
                    própria, que empurraria descrição e valor para as pontas da
                    tela. "Editar" e "Excluir" ficam dentro dele (DENS-02).
                  */}
            {/* A partir de 1.280 px, com ponteiro fino, selo, "Vencido" e
                        "⋯" numa linha só: quem cede espaço é a descrição (DENS-01,
                        AC 1). Abaixo disso eles quebram, para a tabela caber na
                        coluna estreita (LST-05, AC 3). */}
            <span className="flex flex-wrap items-center gap-2 max-md:-mr-3 max-md:flex-nowrap max-md:gap-1.5 xl:pointer-fine:flex-nowrap">
              <BotaoPago
                lancamentoId={lancamento.id}
                descricao={lancamento.descricao}
                pago={lancamento.pagoEm !== null}
                rotuloDoPago={lancamento.natureza === "RECEITA" ? "Recebido" : "Pago"}
                alternar={alternarPagamento}
              />
              {situacaoDe(item, competenciaCorrente) === "VENCIDO" ? (
                <Chip tom="negativo">Vencido</Chip>
              ) : null}
              {/* "Editar" em toda linha (EDL-02). O avulso exclui em dois
                        toques; a parcela avisa o que sai dos meses seguintes
                        antes (EXC-01, EXC-02). */}
              <MenuDaLinha lancamentoId={lancamento.id} descricao={lancamento.descricao}>
                <span className="flex flex-col items-start gap-1">
                  <BotaoEditar lancamentoId={lancamento.id} descricao={lancamento.descricao} />
                  {parcela === null ? (
                    <BotaoExcluir
                      lancamentoId={lancamento.id}
                      descricao={lancamento.descricao}
                      excluir={excluir}
                    />
                  ) : (
                    <ExcluirParcelas
                      lancamentoId={lancamento.id}
                      descricao={lancamento.descricao}
                      exclusao={parcela.exclusao}
                      excluir={excluirCompra}
                    />
                  )}
                </span>
              </MenuDaLinha>
            </span>
          </td>
          <td
            className={`${CELULA} tabular text-right whitespace-nowrap max-md:order-2 max-md:has-[input]:my-1.5 max-md:has-[input]:basis-full max-md:has-[input]:text-left ${corDaNatureza(lancamento.natureza)}`}
          >
            {/* O valor de parcela e o de avulso se corrigem na linha
                        (EDV-02). O do fixo se acerta em Todo mês (FTM-04). */}
            <ValorEditavel
              lancamentoId={lancamento.id}
              descricao={lancamento.descricao}
              natureza={lancamento.natureza}
              valor={lancamento.valor}
              parcela={parcela}
              editar={editarValor}
            />
          </td>
        </tr>
      );
    });

  return (
    <BlocoRecolhivel
      id={id}
      chave={chave}
      titulo={titulo}
      resumo={resumoDoBloco(itens, competenciaCorrente, emAberto)}
      recolhidoNoInicio={recolhidos.includes(chave)}
    >
      {itens.length === 0 ? (
        <p className="text-[15px] text-ink-muted max-md:pl-[22px]">
          Nenhum lançamento neste bloco.
        </p>
      ) : (
        /* Bordas separadas, sem vão: juntas, quem as pinta é a tabela, e elas
           ficariam paradas enquanto o grupo se move (ANI-01). */
        <table className="w-full border-separate border-spacing-0 text-[15px]">
          <caption className="sr-only">{titulo}</caption>
          <thead className="hidden md:table-header-group">
            <tr>
              <th scope="col" className={CABECALHO}>
                Descrição
              </th>
              <th scope="col" className={CABECALHO}>
                Categoria
              </th>
              {mostraCartao ? (
                <th
                  scope="col"
                  className={`${CABECALHO} hidden xl:table-cell xl:w-26 min-[102.5rem]:w-36`}
                >
                  Cartão
                </th>
              ) : null}
              <th scope="col" className={CABECALHO}>
                Data
              </th>
              <th scope="col" className={CABECALHO}>
                Situação
              </th>
              <th scope="col" className={`${CABECALHO} md:text-right`}>
                Valor
              </th>
            </tr>
          </thead>
          {grupos.length > 0 ? (
            /* Um `tbody` por grupo, e o título é o cabeçalho das linhas dele;
               as colunas continuam as mesmas, com um `thead` só. O título
               mede menos que uma linha de lançamento: no celular ele é uma
               linha a mais antes do primeiro lançamento (CEL-02, AC 11). */
            grupos.map((grupo, posicao) => (
              <GrupoRecolhivel
                key={grupo.chave}
                id={`${id}-${grupo.chave.toLowerCase()}`}
                chave={CHAVES_DE_GRUPO[grupo.chave]}
                titulo={grupo.titulo}
                resumo={`${grupo.itens.length} · ${formatarBRL(grupo.total)}`}
                recolhidoNoInicio={recolhidos.includes(CHAVES_DE_GRUPO[grupo.chave])}
                primeiro={posicao === 0}
              >
                {linhas(grupo.itens)}
              </GrupoRecolhivel>
            ))
          ) : (
            <tbody className="block max-md:border-t max-md:border-line md:table-row-group">
              {linhas(itens)}
            </tbody>
          )}
        </table>
      )}
    </BlocoRecolhivel>
  );
}
