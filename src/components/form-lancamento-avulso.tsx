"use client";

import { CheckCircleIcon, WarningCircleIcon } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import type { criarCategoria as criarCategoriaAction } from "@/app/actions/categorias";
import type {
  criarLancamentoAvulso,
  editarLancamento as editarLancamentoAction,
} from "@/app/actions/lancamentos";
import type { criarMeioDePagamento as criarMeioAction } from "@/app/actions/meios-de-pagamento";
import { jaPagoPorPadrao } from "@/application/mes/criar-lancamento-avulso/handler";
import { entradaCategoriaSchema, MAX_NOME_CATEGORIA } from "@/application/schemas/categoria.schema";
import { entradaEdicaoDeLancamentoSchema } from "@/application/schemas/edicao-de-lancamento.schema";
import {
  type EntradaLancamentoAvulsoValidada,
  entradaLancamentoAvulsoSchema,
} from "@/application/schemas/lancamento-avulso.schema";
import { parseBRL } from "@/domain";
import { formatarBRL, formatarValorParaCampo } from "@/lib/formatar";
import { CadastroDeMeioInline } from "./cadastro-de-meio-inline";
import { CadastroInline } from "./cadastro-inline";

/**
 * Cadastro de lançamento avulso: o gasto que não é parcelado nem fixo, e o
 * dinheiro que entra fora do salário.
 *
 * Três coisas mandam aqui.
 *
 * 1. **A caixa "já saiu da conta" tem padrão vindo do meio de pagamento**, pela
 *    mesma função que o servidor usa (`jaPagoPorPadrao`). Dinheiro em conta
 *    corrente se move no ato do gesto; compra no cartão só sai na fatura. Duas
 *    implementações do padrão divergiriam, e a tela proporia uma coisa enquanto
 *    o servidor assumiria outra.
 * 2. **O padrão para de se aplicar assim que a pessoa toca na caixa.** Trocar o
 *    meio depois disso não desfaz a escolha dela — um formulário que reverte o
 *    que você acabou de marcar é pior que um sem padrão nenhum.
 * 3. **Sem chave de idempotência**, ao contrário de `FormCompra`. Dois Pix de
 *    R$ 50 no mesmo dia são dois Pix; o que protege do duplo clique é o botão
 *    desabilitado enquanto grava.
 *
 * Nenhum valor monetário é manipulado como decimal: o texto digitado vira
 * centavos por `parseBRL`, do domínio (AD-001).
 *
 * **Editar é este mesmo formulário, aberto com o que está gravado** (EDL-02),
 * como em `FormRecorrencia`. Ele edita também a parcela de uma compra: os campos
 * são os mesmos, menos a natureza e a caixa, que numa parcela não se escolhem.
 */

export interface OpcaoDeCadastro {
  readonly id: string;
  readonly nome: string;
}

/** O meio precisa dizer se gera fatura: é o que decide o padrão da caixa. */
export interface OpcaoDeMeio extends OpcaoDeCadastro {
  readonly geraFatura: boolean;
  /** O que o meio é, de `descreverMeio`. Quem o recebe mostra junto do nome. */
  readonly detalhe?: string;
}

/** O que está gravado, com os nomes que o formulário mostra se saíram das listas. */
export interface LancamentoEmEdicao {
  readonly lancamentoId: string;
  readonly descricao: string;
  readonly natureza: "DESPESA" | "RECEITA";
  readonly valorCentavos: number;
  readonly dataEvento: string;
  readonly usuarioId: string;
  readonly pago: boolean;
  /** O meio e a categoria atuais podem estar arquivados, fora das opções (EDL-02, AC 6). */
  readonly meio: OpcaoDeMeio;
  readonly categoria: OpcaoDeCadastro | null;
  /** Preenchido na parcela: os campos valem para a compra, e o valor só para ela. */
  readonly parcela: { readonly numero: number; readonly total: number } | null;
}

/** Cadastrar ou editar: cada modo traz a sua action, e nunca as duas. */
type Modo =
  | {
      readonly competencia: string;
      /**
       * A data que o campo propõe: hoje, quando hoje pertence ao mês aberto; dia 1
       * quando não (CAD-04, AC 10). Vem pronta do servidor porque quem conhece o
       * relógio é a borda, nunca o domínio nem este componente.
       */
      readonly dataPadrao: string;
      readonly enviar: typeof criarLancamentoAvulso;
      readonly edicao?: undefined;
    }
  | {
      readonly edicao: {
        readonly lancamento: LancamentoEmEdicao;
        /** "Março de 2027": o mês em que ele continua, qualquer que seja a data. */
        readonly rotuloDaCompetencia: string;
        readonly editar: typeof editarLancamentoAction;
      };
    };

export type FormLancamentoAvulsoProps = Modo & {
  readonly meios: ReadonlyArray<OpcaoDeMeio>;
  readonly categorias: ReadonlyArray<OpcaoDeCadastro>;
  readonly usuarios: ReadonlyArray<OpcaoDeCadastro>;
  readonly criarCategoria: typeof criarCategoriaAction;
  readonly criarMeioDePagamento: typeof criarMeioAction;
};

type Campos = Record<string, string>;

/** O que os dois modos mandam; só o cadastro manda também o mês. */
type Editaveis = Omit<EntradaLancamentoAvulsoValidada, "competencia">;

function soOQueMudou(base: Editaveis | null, agora: Editaveis): Partial<Editaveis> {
  return Object.fromEntries(
    Object.entries(agora).filter(([campo, valor]) => base?.[campo as keyof Editaveis] !== valor),
  );
}

/** As opções mais a atual, quando ela já saiu das listas por ter sido arquivada. */
function comAAtual<T extends OpcaoDeCadastro>(
  opcoes: ReadonlyArray<T>,
  atual: T | null | undefined,
  marca: string,
): ReadonlyArray<T> {
  if (!atual || opcoes.some((opcao) => opcao.id === atual.id)) {
    return opcoes;
  }
  return [...opcoes, { ...atual, nome: `${atual.nome} (${marca})` }];
}

const ROTULO_CLASSE = "text-[14px] font-medium text-ink";
const CONTROLE_CLASSE =
  "w-full rounded-md border border-line bg-surface px-4 py-2.5 text-[15px] text-ink " +
  "transition-colors duration-200 hover:border-line-strong " +
  "aria-[invalid=true]:border-negativo aria-[invalid=true]:border-2";
const ERRO_CLASSE = "flex items-center gap-1.5 text-[14px] font-medium text-negativo";

export function FormLancamentoAvulso({
  meios,
  categorias,
  usuarios,
  criarCategoria,
  criarMeioDePagamento,
  ...modo
}: FormLancamentoAvulsoProps) {
  const router = useRouter();
  const id = useId();
  const [pendente, iniciarEnvio] = useTransition();

  const gravado = modo.edicao?.lancamento;
  const parcela = gravado?.parcela ?? null;

  const [descricao, setDescricao] = useState(gravado?.descricao ?? "");
  const [natureza, setNatureza] = useState<"DESPESA" | "RECEITA">(gravado?.natureza ?? "DESPESA");
  const [valor, setValor] = useState(
    gravado === undefined ? "" : formatarValorParaCampo(gravado.valorCentavos),
  );
  const [dataEvento, setDataEvento] = useState(
    modo.edicao === undefined ? modo.dataPadrao : modo.edicao.lancamento.dataEvento,
  );
  const [categoriaId, setCategoriaId] = useState(gravado?.categoria?.id ?? "");
  const [usuarioId, setUsuarioId] = useState(gravado?.usuarioId ?? usuarios[0]?.id ?? "");
  const [meioPagamentoId, setMeioPagamentoId] = useState(gravado?.meio.id ?? meios[0]?.id ?? "");

  /*
   * A caixa e a marca de que a pessoa já a tocou. Enquanto ela não tocou, o
   * meio de pagamento manda; depois, a escolha dela manda. Na edição, o que
   * está gravado já é a escolha: trocar o cartão não pode desmarcar um pago.
   */
  const [jaPago, setJaPago] = useState(
    () => gravado?.pago ?? jaPagoPorPadrao(meios[0]?.geraFatura ?? false),
  );
  const [jaPagoTocado, setJaPagoTocado] = useState(gravado !== undefined);

  const [listaCategorias, setListaCategorias] = useState(() =>
    comAAtual(categorias, gravado?.categoria, "arquivada"),
  );
  const [nomeCategoria, setNomeCategoria] = useState("");

  const [listaMeios, setListaMeios] = useState<ReadonlyArray<OpcaoDeMeio>>(() =>
    comAAtual(meios, gravado?.meio, "arquivado"),
  );

  /* Na edição, o que cada campo tinha ao abrir, ou da última vez que foi salvo: só
     vai para o servidor o que difere disso (EDL-01, AC 15). */
  const base = useRef<Editaveis | null>(
    gravado === undefined
      ? null
      : {
          descricao: gravado.descricao,
          natureza: gravado.natureza,
          valorCentavos: gravado.valorCentavos,
          dataEvento: gravado.dataEvento,
          categoriaId: gravado.categoria?.id ?? null,
          usuarioId: gravado.usuarioId,
          meioPagamentoId: gravado.meio.id,
          jaPago: gravado.pago,
        },
  );

  const [campos, setCampos] = useState<Campos>({});
  const [erroGeral, setErroGeral] = useState("");
  const [confirmacao, setConfirmacao] = useState("");
  /* Na edição a confirmação recebe o foco, como a do fixo: o botão que a pessoa
     acionou se desligou enquanto gravava, e o foco cairia fora do formulário. */
  const refDaConfirmacao = useRef<HTMLParagraphElement>(null);
  const editando = gravado !== undefined;

  useEffect(() => {
    if (editando && confirmacao !== "") {
      refDaConfirmacao.current?.focus();
    }
  }, [editando, confirmacao]);

  const valorEmCentavos = parseBRL(valor);
  const meioEscolhido = listaMeios.find((m) => m.id === meioPagamentoId);
  const ehReceita = natureza === "RECEITA";

  /*
   * Receita só aceita meio sem fatura: ninguém recebe dinheiro num cartão de
   * crédito. Filtrar a exibição não basta — se a pessoa já tinha um cartão
   * escolhido e depois marcou receita, a seleção continuaria nele e o
   * formulário enviaria o que a lista não oferece mais (ENTR-03, AC 2 e 5).
   */
  const meiosDisponiveis = ehReceita ? listaMeios.filter((m) => !m.geraFatura) : listaMeios;
  const rotuloDoMeio = ehReceita ? "Onde o dinheiro cai" : "Meio de pagamento";

  function trocarNatureza(nova: "DESPESA" | "RECEITA"): void {
    setNatureza(nova);
    if (nova !== "RECEITA") {
      return;
    }
    const atual = listaMeios.find((m) => m.id === meioPagamentoId);
    if (atual?.geraFatura !== true) {
      return;
    }
    /* Cai para a primeira conta — e o padrão da caixa acompanha, senão ele
       ficaria descrevendo o cartão que já não está selecionado. */
    const conta = listaMeios.find((m) => !m.geraFatura);
    setMeioPagamentoId(conta?.id ?? "");
    if (!jaPagoTocado) {
      setJaPago(jaPagoPorPadrao(conta?.geraFatura ?? false));
    }
  }

  function trocarMeio(novoId: string): void {
    setMeioPagamentoId(novoId);
    if (jaPagoTocado) {
      return;
    }
    const meio = listaMeios.find((m) => m.id === novoId);
    setJaPago(jaPagoPorPadrao(meio?.geraFatura ?? false));
  }

  function payloadDeCategoria() {
    return entradaCategoriaSchema.safeParse({ nome: nomeCategoria });
  }

  function primeiroErro(resultado: {
    success: boolean;
    error?: { issues: { message: string }[] };
  }) {
    return resultado.success ? null : (resultado.error?.issues[0]?.message ?? "Dado inválido.");
  }

  // O cliente valida para dar retorno imediato; o servidor revalida, porque
  // quem manda é o servidor (AUTH-02, AC 4).
  function aprovado(local: {
    success: boolean;
    error?: { issues: ReadonlyArray<{ path: PropertyKey[]; message: string }> };
  }): boolean {
    const encontrados: Campos = {};
    for (const issue of local.error?.issues ?? []) {
      encontrados[issue.path.join(".")] ??= issue.message;
    }
    setCampos(encontrados);
    return local.success;
  }

  function mostrarRecusa(erro: {
    readonly mensagem: string;
    readonly campos?: Record<string, string>;
  }): void {
    setCampos(erro.campos ?? {});
    setErroGeral(erro.campos ? "" : erro.mensagem);
  }

  function enviarFormulario(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setErroGeral("");
    setConfirmacao("");

    const comuns: Editaveis = {
      descricao,
      natureza,
      // Texto que não é valor em reais entra como zero, e o schema o rejeita
      // com a mensagem de campo, em vez de um `NaN` que viraria erro de tipo.
      valorCentavos: valorEmCentavos.ok ? valorEmCentavos.value : 0,
      dataEvento,
      categoriaId: categoriaId === "" ? null : categoriaId,
      usuarioId,
      meioPagamentoId,
      jaPago,
    };

    if (modo.edicao !== undefined) {
      const { lancamento, editar } = modo.edicao;
      const payload = {
        ...soOQueMudou(base.current, comuns),
        lancamentoId: lancamento.lancamentoId,
      };
      if (!aprovado(entradaEdicaoDeLancamentoSchema.safeParse(payload))) {
        return;
      }
      iniciarEnvio(async () => {
        const resposta = await editar(payload);
        if (!resposta.ok) {
          mostrarRecusa(resposta.erro);
          return;
        }
        /* Os campos ficam como estão: agora são o que está gravado. */
        base.current = comuns;
        setConfirmacao(
          resposta.data.mudou ? "Alterações salvas." : "Nada mudou: já estava tudo assim.",
        );
        router.refresh();
      });
      return;
    }

    const { competencia, enviar } = modo;
    const payload = { ...comuns, competencia };
    if (!aprovado(entradaLancamentoAvulsoSchema.safeParse(payload))) {
      return;
    }

    iniciarEnvio(async () => {
      const resposta = await enviar(payload);
      if (!resposta.ok) {
        mostrarRecusa(resposta.erro);
        return;
      }
      const { data } = resposta;
      setConfirmacao(
        `${data.natureza === "RECEITA" ? "Entrada" : "Gasto"} ${data.descricao} de ${formatarBRL(data.valorCentavos)} gravado.`,
      );
      setDescricao("");
      setValor("");
      router.refresh();
    });
  }

  function erroDe(campo: string) {
    const mensagem = campos[campo];
    if (!mensagem) {
      return { props: {}, no: null };
    }
    return {
      props: { "aria-invalid": true, "aria-describedby": `${id}-${campo}-erro` },
      no: (
        <p id={`${id}-${campo}-erro`} className={ERRO_CLASSE}>
          <WarningCircleIcon
            size={16}
            weight="fill"
            aria-hidden="true"
            className="shrink-0 text-negativo"
          />
          {mensagem}
        </p>
      ),
    };
  }

  const erroDescricao = erroDe("descricao");
  const erroValor = erroDe("valorCentavos");
  const erroMeio = erroDe("meioPagamentoId");
  const erroCategoria = erroDe("categoriaId");
  const erroData = erroDe("dataEvento");

  const rotuloDaCaixa = natureza === "RECEITA" ? "Já caiu na conta" : "Já saiu da conta";

  return (
    <form
      onSubmit={enviarFormulario}
      /* Sem `<h2>` próprio: o diálogo que o envolve já carrega o título, e a
         aba já diz qual dos dois formulários é. Três níveis dizendo quase a
         mesma coisa é o leitor de tela anunciando redundância. O nome acessível
         fica, porque é o que distingue este formulário do outro na mesma tela. */
      aria-label={editando ? "Editar lançamento" : "Lançamento avulso"}
      className="@container flex w-full flex-col gap-5"
    >
      {parcela === null ? (
        <fieldset className="flex flex-col gap-2">
          <legend className={ROTULO_CLASSE}>O que é</legend>
          <div className="flex flex-wrap gap-4">
            {(
              [
                ["DESPESA", "Um dinheiro que sai"],
                ["RECEITA", "Um dinheiro que entra"],
              ] as const
            ).map(([valorOpcao, rotulo]) => (
              <label key={valorOpcao} className="flex items-center gap-2 text-[15px] text-ink">
                <input
                  type="radio"
                  name={`${id}-natureza`}
                  value={valorOpcao}
                  checked={natureza === valorOpcao}
                  onChange={() => trocarNatureza(valorOpcao)}
                />
                {rotulo}
              </label>
            ))}
          </div>
        </fieldset>
      ) : null}

      <div className="flex flex-col gap-1">
        <label className={ROTULO_CLASSE} htmlFor={`${id}-descricao`}>
          Descrição
        </label>
        <input
          id={`${id}-descricao`}
          className={CONTROLE_CLASSE}
          value={descricao}
          onChange={(e) => setDescricao(e.target.value)}
          {...erroDescricao.props}
        />
        {erroDescricao.no}
      </div>

      <div className="flex flex-col gap-1">
        <label className={ROTULO_CLASSE} htmlFor={`${id}-valor`}>
          {parcela === null
            ? "Valor (R$)"
            : `Valor da parcela ${parcela.numero}/${parcela.total} (R$)`}
        </label>
        <input
          id={`${id}-valor`}
          className={CONTROLE_CLASSE}
          inputMode="decimal"
          placeholder="32,50"
          value={valor}
          onChange={(e) => setValor(e.target.value)}
          {...erroValor.props}
        />
        {erroValor.no}
      </div>

      <div className="flex flex-col gap-4 @md:flex-row">
        <CadastroDeMeioInline
          diasPelaLargura
          rotulo={rotuloDoMeio}
          idDoControle={`${id}-meio`}
          criarMeioDePagamento={criarMeioDePagamento}
          aoCriado={(criado) => {
            const novo: OpcaoDeMeio = {
              id: criado.id,
              nome: criado.nome,
              geraFatura: criado.geraFatura,
            };
            setListaMeios((atual) =>
              atual.some((m) => m.id === novo.id) ? atual : [...atual, novo],
            );
            setMeioPagamentoId(novo.id);
            if (!jaPagoTocado) {
              setJaPago(jaPagoPorPadrao(novo.geraFatura));
            }
          }}
          ajuda={ehReceita ? "Só contas: dinheiro não entra em cartão de crédito." : undefined}
        >
          <select
            id={`${id}-meio`}
            className={CONTROLE_CLASSE}
            value={meioPagamentoId}
            onChange={(e) => trocarMeio(e.target.value)}
            {...erroMeio.props}
          >
            {meiosDisponiveis.map((meio) => (
              <option key={meio.id} value={meio.id}>
                {meio.nome}
              </option>
            ))}
          </select>
          {erroMeio.no}
        </CadastroDeMeioInline>

        <CadastroInline
          rotulo="Categoria"
          idDoControle={`${id}-categoria`}
          rotuloDoAtalho="+ nova"
          descricaoDoGrupo="Nova categoria"
          validar={() => primeiroErro(payloadDeCategoria())}
          aoCriar={async () => {
            const validado = payloadDeCategoria();
            if (!validado.success) {
              throw new Error("payload inválido chegou ao envio");
            }
            return criarCategoria(validado.data);
          }}
          aoCriado={(criada) => {
            setListaCategorias((atual) =>
              atual.some((c) => c.id === criada.id)
                ? atual
                : [...atual, { id: criada.id, nome: criada.nome }].sort((a, b) =>
                    a.nome.localeCompare(b.nome, "pt-BR"),
                  ),
            );
            setCategoriaId(criada.id);
          }}
          aoLimpar={() => setNomeCategoria("")}
          ajuda="Ela passa a valer para todos os meses, inclusive os que ainda não chegaram."
          campos={(idCadastro) => (
            <div className="flex flex-col gap-1">
              <label className={ROTULO_CLASSE} htmlFor={`${idCadastro}-nome-categoria`}>
                Nome da nova categoria
              </label>
              <input
                id={`${idCadastro}-nome-categoria`}
                className={CONTROLE_CLASSE}
                value={nomeCategoria}
                onChange={(e) => setNomeCategoria(e.target.value)}
                maxLength={MAX_NOME_CATEGORIA}
              />
            </div>
          )}
        >
          <select
            id={`${id}-categoria`}
            className={CONTROLE_CLASSE}
            value={categoriaId}
            onChange={(e) => setCategoriaId(e.target.value)}
            {...erroCategoria.props}
          >
            <option value="">Sem categoria</option>
            {listaCategorias.map((categoria) => (
              <option key={categoria.id} value={categoria.id}>
                {categoria.nome}
              </option>
            ))}
          </select>
          {erroCategoria.no}
        </CadastroInline>
      </div>

      <div className="flex flex-col gap-4 @md:flex-row">
        <div className="flex w-full flex-col gap-1">
          <label className={ROTULO_CLASSE} htmlFor={`${id}-usuario`}>
            De quem é o lançamento
          </label>
          <select
            id={`${id}-usuario`}
            className={CONTROLE_CLASSE}
            value={usuarioId}
            onChange={(e) => setUsuarioId(e.target.value)}
          >
            {usuarios.map((usuario) => (
              <option key={usuario.id} value={usuario.id}>
                {usuario.nome}
              </option>
            ))}
          </select>
        </div>
        <div className="flex w-full flex-col gap-1">
          <label className={ROTULO_CLASSE} htmlFor={`${id}-data`}>
            Data
          </label>
          <input
            id={`${id}-data`}
            className={CONTROLE_CLASSE}
            type="date"
            value={dataEvento}
            onChange={(e) => setDataEvento(e.target.value)}
            {...erroData.props}
          />
          {erroData.no}
          {modo.edicao === undefined ? null : (
            <p className="text-[14px] text-ink-muted">
              Muda só a data: o lançamento continua em {modo.edicao.rotuloDaCompetencia}.
            </p>
          )}
        </div>
      </div>

      {parcela === null ? (
        <div className="flex flex-col gap-1.5">
          <label className="flex items-center gap-2.5 text-[15px] text-ink">
            <input
              type="checkbox"
              checked={jaPago}
              onChange={(e) => {
                setJaPago(e.target.checked);
                setJaPagoTocado(true);
              }}
            />
            {rotuloDaCaixa}
          </label>
          {editando ? null : (
            <p className="text-[14px] text-ink-muted">
              {meioEscolhido?.geraFatura === true
                ? "Compra no cartão só sai da conta quando a fatura é paga, então a marca vem desligada."
                : "Dinheiro em conta se move na hora, então a marca já vem ligada. Desmarque se ainda não aconteceu."}
            </p>
          )}
        </div>
      ) : null}

      {erroGeral === "" ? null : (
        <p role="alert" className={`${ERRO_CLASSE} rounded-lg border border-negativo px-4 py-3`}>
          <WarningCircleIcon
            size={18}
            weight="fill"
            aria-hidden="true"
            className="shrink-0 text-negativo"
          />
          {erroGeral}
        </p>
      )}

      {confirmacao === "" ? null : (
        <p
          ref={refDaConfirmacao}
          tabIndex={-1}
          role="status"
          className="flex items-center gap-2 rounded-lg border border-line bg-surface-soft px-4 py-3 text-[15px] font-medium text-positivo"
        >
          <CheckCircleIcon size={18} weight="fill" aria-hidden="true" className="shrink-0" />
          {confirmacao}
        </p>
      )}

      <button
        type="submit"
        disabled={pendente}
        aria-busy={pendente}
        className="inline-flex min-h-14 items-center justify-center rounded-pill bg-primary px-8 text-[16px] font-semibold text-on-primary transition-[transform,background-color] duration-200 hover:bg-primary-ativo active:scale-[0.97] disabled:pointer-events-none disabled:bg-primary-inativo"
      >
        {pendente ? "Gravando…" : editando ? "Salvar alterações" : "Cadastrar lançamento"}
      </button>
    </form>
  );
}
