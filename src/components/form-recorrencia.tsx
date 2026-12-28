"use client";

import { CheckCircleIcon, WarningCircleIcon } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import type { criarCategoria as criarCategoriaAction } from "@/app/actions/categorias";
import type { criarMeioDePagamento as criarMeioAction } from "@/app/actions/meios-de-pagamento";
import type { confirmarValorDaOcorrencia as confirmarValorAction } from "@/app/actions/pagamentos";
import type {
  criarRecorrencia as criarRecorrenciaAction,
  editarRecorrencia as editarRecorrenciaAction,
} from "@/app/actions/recorrencias";
import { entradaCategoriaSchema, MAX_NOME_CATEGORIA } from "@/application/schemas/categoria.schema";
import {
  entradaMeioPagamentoSchema,
  MAX_NOME_MEIO,
  TIPOS_DE_MEIO,
} from "@/application/schemas/meio-pagamento.schema";
import {
  entradaEdicaoRecorrenciaSchema,
  entradaRecorrenciaSchema,
} from "@/application/schemas/recorrencia.schema";
import { parseBRL } from "@/domain";
import { formatarBRL, formatarCompetencia, formatarValorParaCampo } from "@/lib/formatar";
import {
  type Alcance,
  AlcanceDoValor,
  gravaNoMes,
  mensagemSemAlcance,
  type OcorrenciaDoMes,
} from "./alcance-do-valor";
import { CadastroInline } from "./cadastro-inline";

/**
 * Cadastro de gasto fixo e receita recorrente.
 *
 * **O valor é "de quanto costuma ser", não "de quanto é".** A conta de luz muda
 * todo mês, e o número aqui é a previsão que aparece antes de a conta chegar.
 * Confirmar quanto ela veio de fato é outro gesto, na lista de lançamentos — e
 * o texto de apoio diz isso, porque a pessoa que digita 180 precisa saber que
 * não está mentindo ao app.
 *
 * O mês de fim é opcional e quase sempre vazio: água e luz não acabam. Ele
 * existe para o caso que acaba, como um consórcio.
 *
 * **Editar é este mesmo formulário, aberto com o que está gravado** (EDF-01).
 * Os campos, as validações e os textos são os do cadastro; mudam o botão, os
 * dois campos travados e o "Vale a partir de", que só aparece quando o valor
 * deixa de ser o vigente no mês exibido (EDF-03 AC 1). Com ocorrência no mês, a
 * edição pergunta antes se o valor é só dele ou daqui em diante (AVF-02).
 */

interface Opcao {
  readonly id: string;
  readonly nome: string;
}

/**
 * O meio precisa dizer se gera fatura, porque **receita não cai em cartão de
 * crédito**. Sem esse dado a lista ofereceria "Cartão Azul" como destino de
 * salário, que foi o estado sem sentido que a tela permitia (ENTR-03, AC 2).
 */
interface OpcaoDeMeio extends Opcao {
  readonly geraFatura: boolean;
}

/**
 * O fixo gravado, como a edição precisa dele. `valorCentavos` é o vigente no
 * mês exibido, calculado pela página com `valorNoMesExibido`, a mesma função
 * com que o caso de uso decide se o valor mudou. Se o campo mostrasse outro
 * número, salvar sem mexer registraria uma vigência (EDF-03 AC 3).
 */
export interface FixoEmEdicao {
  readonly recorrenciaId: string;
  readonly descricao: string;
  readonly natureza: "DESPESA" | "RECEITA" | "INVESTIMENTO";
  readonly valorCentavos: number | null;
  readonly diaVencimento: number;
  readonly competenciaInicio: string;
  readonly competenciaFim: string | null;
  readonly meioPagamentoId: string;
  readonly categoriaId: string | null;
  readonly usuarioId: string;
}

/** Cadastrar ou editar: cada modo traz a sua action, e nunca as duas. */
type Modo =
  | { readonly criar: typeof criarRecorrenciaAction; readonly edicao?: undefined }
  | {
      readonly edicao: {
        readonly fixo: FixoEmEdicao;
        /** A do mês exibido; `null` quando não há o que acertar nele. */
        readonly ocorrencia: OcorrenciaDoMes | null;
        readonly editar: typeof editarRecorrenciaAction;
        readonly confirmarValor: typeof confirmarValorAction;
      };
      readonly criar?: undefined;
    };

const TRAVADO = "Para mudar, encerre este e cadastre de novo.";

const ROTULO = "text-[14px] font-medium text-ink";
const CAMPO =
  "w-full rounded-md border border-line bg-surface px-4 py-2.5 text-[15px] text-ink " +
  "transition-colors duration-200 hover:border-line-strong " +
  "aria-[invalid=true]:border-negativo aria-[invalid=true]:border-2";
const ERRO = "flex items-center gap-1.5 text-[14px] font-medium text-negativo";

export function FormRecorrencia({
  competencia,
  meios,
  categorias,
  usuarios,
  criarCategoria,
  criarMeioDePagamento,
  ...modo
}: {
  /** O mês exibido: início sugerido no cadastro, mês do valor na edição. */
  readonly competencia: string;
  readonly meios: ReadonlyArray<OpcaoDeMeio>;
  readonly categorias: ReadonlyArray<Opcao>;
  readonly usuarios: ReadonlyArray<Opcao>;
  readonly criarCategoria: typeof criarCategoriaAction;
  readonly criarMeioDePagamento: typeof criarMeioAction;
} & Modo) {
  const id = useId();
  const router = useRouter();
  const [pendente, iniciar] = useTransition();
  const fixo = modo.edicao?.fixo;
  const editando = fixo !== undefined;

  const [descricao, setDescricao] = useState(fixo?.descricao ?? "");
  const [naturezaEscolhida, setNatureza] = useState<"DESPESA" | "RECEITA">("DESPESA");
  /* Na edição a natureza é a gravada e não muda (EDF-05 AC 1). */
  const natureza = fixo?.natureza ?? naturezaEscolhida;
  const ehReceita = natureza === "RECEITA";

  /*
   * O vocabulário do formulário sai daqui, e não de ternários espalhados.
   * Um formulário que diz "Cadastrar gasto fixo" com "Um dinheiro que entra"
   * marcado contradiz a escolha de quem o preenche (ENTR-03, AC 3).
   */

  const palavras = ehReceita
    ? {
        botao: "Cadastrar entrada",
        valor: "De quanto costuma ser (R$)",
        dia: "Dia que costuma cair",
        meio: "Onde o dinheiro cai",
        ajudaDoMeio: "Só contas: dinheiro não entra em cartão de crédito.",
      }
    : {
        botao: "Cadastrar gasto fixo",
        valor: "De quanto costuma ser (R$)",
        dia: "Dia de vencimento",
        meio: "Meio de pagamento",
        ajudaDoMeio: "Ele passa a valer para todos os meses, inclusive os que ainda não chegaram.",
      };
  const [valor, setValor] = useState(
    fixo === undefined || fixo.valorCentavos === null
      ? ""
      : formatarValorParaCampo(fixo.valorCentavos),
  );
  const [diaVencimento, setDiaVencimento] = useState(
    fixo === undefined ? "10" : String(fixo.diaVencimento),
  );
  const [inicio, setInicio] = useState(fixo?.competenciaInicio ?? competencia);
  const [fim, setFim] = useState(fixo?.competenciaFim ?? "");
  const [categoriaId, setCategoriaId] = useState(fixo?.categoriaId ?? "");
  const [usuarioId, setUsuarioId] = useState(fixo?.usuarioId ?? usuarios[0]?.id ?? "");
  const [meioPagamentoId, setMeioPagamentoId] = useState(
    fixo?.meioPagamentoId ?? meios[0]?.id ?? "",
  );
  const [vigenteDesde, setVigenteDesde] = useState(competencia);
  /* Só neste mês ou daqui em diante: a edição também pergunta (AVF-02). */
  const [escolha, setEscolha] = useState<Alcance | null>(null);
  const ocorrencia = modo.edicao?.ocorrencia ?? null;
  const alcance = ocorrencia === null ? "EM_DIANTE" : escolha;
  const refDoAlcance = useRef<HTMLFieldSetElement>(null);
  /*
   * "Daqui em diante" num mês pago ou acertado são duas gravações. Quando a
   * segunda é recusada, a página relida já traz o valor novo como vigente, e
   * nada na tela diria que falta o mês: este valor diz, e salvar de novo
   * completa sem perguntar outra vez (AVF-02, AC 5).
   */
  const [faltaNoMes, setFaltaNoMes] = useState<number | null>(null);

  /*
   * O valor mudou quando o campo deixa de valer o vigente no mês exibido. A
   * comparação é em centavos, e não em texto: "1234,56" é o mesmo valor que
   * "1.234,56" e não abre vigência nova (EDF-03 AC 1 e 3).
   */
  const valorDigitado = parseBRL(valor);
  const valorMudou =
    fixo !== undefined && !(valorDigitado.ok && valorDigitado.value === fixo.valorCentavos);
  const completaOMes =
    faltaNoMes !== null && valorDigitado.ok && valorDigitado.value === faltaNoMes;
  const pergunta = valorMudou && !completaOMes;

  /* As listas crescem localmente quando um cadastro nasce aqui dentro, para o
     item novo já vir selecionado sem esperar o round-trip. */
  const [listaCategorias, setListaCategorias] = useState(categorias);
  const [listaMeios, setListaMeios] = useState<ReadonlyArray<OpcaoDeMeio>>(meios);

  /*
   * Receita só aceita meio sem fatura. Filtrar na exibição não basta: se a
   * pessoa já tinha um cartão escolhido e depois marcou receita, a seleção
   * continuaria apontando para ele. `trocarNatureza` reposiciona (AC 5).
   */
  const meiosDisponiveis = ehReceita ? listaMeios.filter((m) => !m.geraFatura) : listaMeios;

  function trocarNatureza(nova: "DESPESA" | "RECEITA"): void {
    setNatureza(nova);
    if (nova !== "RECEITA") {
      return;
    }
    const atual = listaMeios.find((m) => m.id === meioPagamentoId);
    if (atual?.geraFatura !== true) {
      return;
    }
    /* O cartão escolhido deixou de ser oferecido: cai para a primeira conta. */
    setMeioPagamentoId(listaMeios.find((m) => !m.geraFatura)?.id ?? "");
  }
  const [nomeCategoria, setNomeCategoria] = useState("");
  const [nomeMeio, setNomeMeio] = useState("");
  const [tipoMeio, setTipoMeio] =
    useState<(typeof TIPOS_DE_MEIO)[number]["valor"]>("CONTA_CORRENTE");
  const [diaFechamento, setDiaFechamento] = useState("");
  const [diaVencimentoCartao, setDiaVencimentoCartao] = useState("");

  const [campos, setCampos] = useState<Record<string, string>>({});
  const [erroGeral, setErroGeral] = useState("");
  const [confirmacao, setConfirmacao] = useState("");
  /* A confirmação recebe o foco quando aparece: fica à vista, logo antes do
     botão que a pessoa clicou, e o próximo `Tab` volta a ele (FIXCOL-05, AC 5;
     FIXCOL-06, AC 3). Enquanto gravava, o painel segurou o foco no título sem
     rolar a tela; se a confirmação nascer fora da janela, o `focus()` a traz. */
  const refDaConfirmacao = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (confirmacao !== "") {
      refDaConfirmacao.current?.focus();
    }
  }, [confirmacao]);

  function payloadDeCategoria() {
    return entradaCategoriaSchema.safeParse({ nome: nomeCategoria });
  }

  function payloadDeMeio() {
    return entradaMeioPagamentoSchema.safeParse(
      tipoMeio === "CARTAO_CREDITO"
        ? {
            nome: nomeMeio,
            tipo: tipoMeio,
            diaFechamento: Number.parseInt(diaFechamento, 10),
            diaVencimento: Number.parseInt(diaVencimentoCartao, 10),
          }
        : { nome: nomeMeio, tipo: tipoMeio },
    );
  }

  function primeiroErro(resultado: {
    success: boolean;
    error?: { issues: { message: string }[] };
  }) {
    return resultado.success ? null : (resultado.error?.issues[0]?.message ?? "Dado inválido.");
  }

  function erroDe(campo: string) {
    const mensagem = campos[campo];
    return {
      props: mensagem === undefined ? {} : { "aria-invalid": true as const },
      no:
        mensagem === undefined ? null : (
          <p role="alert" className={ERRO}>
            <WarningCircleIcon size={15} weight="fill" aria-hidden="true" className="shrink-0" />
            {mensagem}
          </p>
        ),
    };
  }

  /** Valida no navegador com o schema do servidor; `false` se algum campo reprovou. */
  function aprovado(validado: {
    success: boolean;
    error?: { issues: ReadonlyArray<{ path: PropertyKey[]; message: string }> };
  }): boolean {
    if (validado.success) {
      setCampos({});
      return true;
    }
    const novos: Record<string, string> = {};
    for (const issue of validado.error?.issues ?? []) {
      novos[issue.path.join(".")] ??= issue.message;
    }
    setCampos(novos);
    return false;
  }

  function mostrarRecusa(erro: {
    readonly mensagem: string;
    readonly campos?: Record<string, string>;
  }): void {
    setCampos(erro.campos ?? {});
    if (erro.campos === undefined) {
      setErroGeral(erro.mensagem);
    }
  }

  function enviar(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setErroGeral("");
    setConfirmacao("");

    const centavos = parseBRL(valor);
    const comuns = {
      descricao,
      // Texto que não é valor em reais entra como zero: o schema o rejeita com
      // a mesma mensagem de "valor não positivo", em vez de um NaN que viraria
      // erro de tipo em vez de erro de campo.
      valorCentavos: centavos.ok ? centavos.value : 0,
      diaVencimento: Number.parseInt(diaVencimento, 10),
      competenciaFim: fim === "" ? null : fim,
      categoriaId: categoriaId === "" ? null : categoriaId,
      usuarioId,
      meioPagamentoId,
    };

    if (modo.edicao !== undefined) {
      const { fixo: gravado, editar, confirmarValor } = modo.edicao;
      /* Natureza e início ficam fora: o schema da edição os recusa (EDF-05 AC 2).
         `vigenteDesde` vai sempre e só conta quando o valor muda. Fora de
         "daqui em diante" o campo dele não está na tela, e vai o mês exibido:
         um campo escondido e vazio reprovaria sem ninguém ver (AVF-02, AC 3). */
      const payload = {
        recorrenciaId: gravado.recorrenciaId,
        ...comuns,
        vigenteDesde: pergunta && alcance === "EM_DIANTE" ? vigenteDesde : competencia,
        competenciaExibida: competencia,
      };
      if (!aprovado(entradaEdicaoRecorrenciaSchema.safeParse(payload))) {
        return;
      }
      if (pergunta && alcance === null) {
        setCampos({ alcance: mensagemSemAlcance(formatarCompetencia(competencia)) });
        /* No celular a pergunta fica acima da janela de quem tocou em salvar. */
        refDoAlcance.current?.querySelector("input")?.focus();
        return;
      }
      /* Só neste mês: a série é salva com o valor que já tinha, e o novo vai
         para a ocorrência. */
      const soNoMes = pergunta && alcance === "MES" && gravado.valorCentavos !== null;
      const enviado = soNoMes ? { ...payload, valorCentavos: gravado.valorCentavos } : payload;
      iniciar(async () => {
        const resposta = await editar(enviado);
        if (!resposta.ok) {
          mostrarRecusa(resposta.erro);
          return;
        }
        const noMes =
          completaOMes ||
          (pergunta &&
            alcance !== null &&
            ocorrencia !== null &&
            gravaNoMes(ocorrencia, alcance, payload.vigenteDesde, competencia));
        if (noMes && ocorrencia !== null) {
          const acerto = await confirmarValor(ocorrencia.id, payload.valorCentavos);
          if (!acerto.ok) {
            if (!soNoMes) {
              setFaltaNoMes(payload.valorCentavos);
              setEscolha(null);
            }
            mostrarRecusa(acerto.erro);
            return;
          }
        }
        /* A próxima mudança de valor pergunta de novo, sem opção marcada. */
        setFaltaNoMes(null);
        setEscolha(null);
        if (ocorrencia !== null) {
          /* Sem ocorrência o fixo ainda não começou, e o mês exibido seria
             recusado como vigência: lá o mês escolhido fica. */
          setVigenteDesde(competencia);
        }
        if (soNoMes && gravado.valorCentavos !== null) {
          /* O campo volta ao valor do fixo, que não mudou: com o do mês nele,
             salvar de novo perguntaria outra vez. */
          setValor(formatarValorParaCampo(gravado.valorCentavos));
          setConfirmacao(
            `Alterações salvas. Só ${formatarCompetencia(competencia)} ficou com ${formatarBRL(payload.valorCentavos)}.`,
          );
          router.refresh();
          return;
        }
        if (
          pergunta &&
          ocorrencia !== null &&
          gravado.valorCentavos !== null &&
          payload.vigenteDesde > competencia
        ) {
          /* O mês exibido segue com o valor de antes, e o campo mostra o dele. */
          setValor(formatarValorParaCampo(gravado.valorCentavos));
          setConfirmacao(
            `Alterações salvas. ${formatarBRL(payload.valorCentavos)} vale a partir de ${formatarCompetencia(payload.vigenteDesde)}.`,
          );
          router.refresh();
          return;
        }
        /* Os campos ficam como estão: agora são o que está gravado. */
        setConfirmacao(
          resposta.data.mudou || noMes ? "Alterações salvas." : "Nada mudou: já estava tudo assim.",
        );
        router.refresh();
      });
      return;
    }

    const criar = modo.criar;
    const payload = { ...comuns, natureza: naturezaEscolhida, competenciaInicio: inicio };
    if (!aprovado(entradaRecorrenciaSchema.safeParse(payload))) {
      return;
    }

    iniciar(async () => {
      const resposta = await criar(payload);
      if (!resposta.ok) {
        mostrarRecusa(resposta.erro);
        return;
      }
      setConfirmacao(`${resposta.data.descricao} passa a aparecer em todo mês.`);
      setDescricao("");
      setValor("");
      setFim("");
      router.refresh();
    });
  }

  const erroDescricao = erroDe("descricao");
  const erroValor = erroDe("valorCentavos");
  const erroDia = erroDe("diaVencimento");
  const erroFim = erroDe("competenciaFim");
  const erroVigencia = erroDe("vigenteDesde");
  const erroMeio = erroDe("meioPagamentoId");
  const erroCategoria = erroDe("categoriaId");

  return (
    <form
      onSubmit={enviar}
      /* Sem `<h2>` próprio: o painel do fixo que o envolve já titula ("Novo
         gasto fixo ou entrada", ou "Editar gasto fixo" na edição), e o título
         daqui era dinâmico — ter os dois faria o leitor de tela anunciar duas
         vezes, com textos diferentes. O sinal de qual dos dois é continua no
         rádio e no botão de envio, que dizem "Cadastrar entrada". */
      aria-label="Gasto fixo ou entrada"
      /* Os pares de campos ficam lado a lado pela largura do formulário, e
         não pela da janela: na coluna de 384 px ele tem uns 336 px, e cada
         campo do par ficaria com 160. Lado a lado só a partir de 448 px
         (`@md`; FIXCOL-07, ACs 7 e 8). */
      className="@container flex w-full flex-col gap-5"
    >
      <div className="flex flex-col gap-1">
        <label className={ROTULO} htmlFor={`${id}-descricao`}>
          Descrição
        </label>
        <input
          id={`${id}-descricao`}
          className={CAMPO}
          value={descricao}
          onChange={(e) => setDescricao(e.target.value)}
          placeholder="Conta de luz"
          {...erroDescricao.props}
        />
        {erroDescricao.no}
      </div>

      <fieldset
        className="flex flex-col gap-1"
        aria-describedby={editando ? `${id}-natureza-travada` : undefined}
      >
        <legend className={ROTULO}>O que é</legend>
        <div className="mt-1 flex flex-wrap gap-4">
          {(
            [
              ["DESPESA", "Uma conta a pagar"],
              ["RECEITA", "Um dinheiro que entra"],
            ] as const
          ).map(([valorOpcao, rotulo]) => (
            <label key={valorOpcao} className="flex items-center gap-2 text-[15px]">
              <input
                type="radio"
                name={`${id}-natureza`}
                checked={natureza === valorOpcao}
                disabled={editando}
                onChange={() => trocarNatureza(valorOpcao)}
              />
              {rotulo}
            </label>
          ))}
        </div>
        {editando ? (
          <p id={`${id}-natureza-travada`} className="text-[13px] text-ink-muted">
            {TRAVADO}
          </p>
        ) : null}
      </fieldset>

      <div className="flex flex-col gap-4 @md:flex-row">
        <div className="flex w-full flex-col gap-1">
          <label className={ROTULO} htmlFor={`${id}-valor`}>
            {palavras.valor}
          </label>
          <input
            id={`${id}-valor`}
            className={CAMPO}
            inputMode="decimal"
            value={valor}
            onChange={(e) => setValor(e.target.value)}
            placeholder="180,00"
            {...erroValor.props}
          />
          <p className="text-[13px] text-ink-muted">
            É a previsão. Quando a conta chegar, você confirma o valor real na lista do mês.
          </p>
          {erroValor.no}
        </div>
        <div className="flex w-full flex-col gap-1">
          <label className={ROTULO} htmlFor={`${id}-dia`}>
            {palavras.dia}
          </label>
          <input
            id={`${id}-dia`}
            className={CAMPO}
            inputMode="numeric"
            value={diaVencimento}
            onChange={(e) => setDiaVencimento(e.target.value)}
            {...erroDia.props}
          />
          {erroDia.no}
        </div>
      </div>

      {pergunta && ocorrencia !== null ? (
        <div className="flex flex-col gap-1">
          <AlcanceDoValor
            ref={refDoAlcance}
            alcance={escolha}
            aoEscolher={setEscolha}
            rotuloDaCompetencia={formatarCompetencia(competencia)}
          />
          {erroDe("alcance").no}
        </div>
      ) : null}

      {pergunta && alcance === "EM_DIANTE" ? (
        <div className="flex w-full flex-col gap-1 @md:w-1/2 @md:pr-2">
          <label className={ROTULO} htmlFor={`${id}-vigencia`}>
            Vale a partir de
          </label>
          <input
            id={`${id}-vigencia`}
            className={`${CAMPO} tabular`}
            type="month"
            value={vigenteDesde}
            onChange={(e) => setVigenteDesde(e.target.value)}
            {...erroVigencia.props}
          />
          <p className="text-[13px] text-ink-muted">
            Vem preenchido com {formatarCompetencia(competencia)}, o mês que você está vendo. Os
            meses anteriores continuam com o valor que tinham.
          </p>
          {erroVigencia.no}
        </div>
      ) : null}

      <div className="flex flex-col gap-4 @md:flex-row">
        <div className="flex w-full flex-col gap-1">
          <label className={ROTULO} htmlFor={`${id}-inicio`}>
            Começa em
          </label>
          <input
            id={`${id}-inicio`}
            className={`${CAMPO} tabular`}
            type="month"
            value={inicio}
            disabled={editando}
            aria-describedby={editando ? `${id}-inicio-travado` : undefined}
            onChange={(e) => setInicio(e.target.value)}
          />
          {editando ? (
            <p id={`${id}-inicio-travado`} className="text-[13px] text-ink-muted">
              {TRAVADO}
            </p>
          ) : null}
        </div>
        <div className="flex w-full flex-col gap-1">
          <label className={ROTULO} htmlFor={`${id}-fim`}>
            Termina em (opcional)
          </label>
          <input
            id={`${id}-fim`}
            className={`${CAMPO} tabular`}
            type="month"
            value={fim}
            onChange={(e) => setFim(e.target.value)}
            {...erroFim.props}
          />
          <p className="text-[13px] text-ink-muted">Deixe vazio para algo que não tem fim.</p>
          {erroFim.no}
        </div>
      </div>

      {/* Mesmo padrão do formulário de compra: cadastrar sem sair daqui. Quem
          percebe que falta a categoria "Moradia" enquanto cadastra a conta de
          luz não deveria precisar ir para outra área e voltar. */}
      <div className="flex flex-col gap-4 @md:flex-row">
        <CadastroInline
          rotulo={palavras.meio}
          idDoControle={`${id}-meio`}
          rotuloDoAtalho="+ novo"
          descricaoDoGrupo="Novo meio de pagamento"
          validar={() => primeiroErro(payloadDeMeio())}
          aoCriar={async () => {
            const validado = payloadDeMeio();
            if (!validado.success) {
              throw new Error("payload inválido chegou ao envio");
            }
            return criarMeioDePagamento(validado.data);
          }}
          aoCriado={(criado) => {
            setListaMeios((atual) =>
              atual.some((m) => m.id === criado.id) ? atual : [...atual, criado],
            );
            setMeioPagamentoId(criado.id);
          }}
          aoLimpar={() => {
            setNomeMeio("");
            setTipoMeio("CONTA_CORRENTE");
            setDiaFechamento("");
            setDiaVencimentoCartao("");
          }}
          ajuda="Ele passa a valer para todos os meses, inclusive os que ainda não chegaram."
          campos={(idCadastro) => (
            <>
              <div className="flex flex-col gap-1">
                <label className={ROTULO} htmlFor={`${idCadastro}-nome-meio`}>
                  Nome do novo meio de pagamento
                </label>
                <input
                  id={`${idCadastro}-nome-meio`}
                  className={CAMPO}
                  value={nomeMeio}
                  onChange={(e) => setNomeMeio(e.target.value)}
                  maxLength={MAX_NOME_MEIO}
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className={ROTULO} htmlFor={`${idCadastro}-tipo-meio`}>
                  Tipo
                </label>
                <select
                  id={`${idCadastro}-tipo-meio`}
                  className={CAMPO}
                  value={tipoMeio}
                  onChange={(e) => setTipoMeio(e.target.value as typeof tipoMeio)}
                >
                  {TIPOS_DE_MEIO.map((opcao) => (
                    <option key={opcao.valor} value={opcao.valor}>
                      {opcao.rotulo}
                    </option>
                  ))}
                </select>
              </div>
              {tipoMeio === "CARTAO_CREDITO" ? (
                <div className="flex flex-col gap-2 @md:flex-row">
                  <div className="flex w-full flex-col gap-1">
                    <label className={ROTULO} htmlFor={`${idCadastro}-fechamento`}>
                      Dia de fechamento
                    </label>
                    <input
                      id={`${idCadastro}-fechamento`}
                      className={CAMPO}
                      inputMode="numeric"
                      value={diaFechamento}
                      onChange={(e) => setDiaFechamento(e.target.value)}
                      placeholder="25"
                    />
                  </div>
                  <div className="flex w-full flex-col gap-1">
                    <label className={ROTULO} htmlFor={`${idCadastro}-vencimento-cartao`}>
                      Dia de vencimento
                    </label>
                    <input
                      id={`${idCadastro}-vencimento-cartao`}
                      className={CAMPO}
                      inputMode="numeric"
                      value={diaVencimentoCartao}
                      onChange={(e) => setDiaVencimentoCartao(e.target.value)}
                      placeholder="5"
                    />
                  </div>
                </div>
              ) : null}
            </>
          )}
        >
          <select
            id={`${id}-meio`}
            className={CAMPO}
            value={meioPagamentoId}
            onChange={(e) => setMeioPagamentoId(e.target.value)}
            {...erroMeio.props}
          >
            {meiosDisponiveis.map((meio) => (
              <option key={meio.id} value={meio.id}>
                {meio.nome}
              </option>
            ))}
          </select>
          {erroMeio.no}
        </CadastroInline>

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
              <label className={ROTULO} htmlFor={`${idCadastro}-nome-categoria`}>
                Nome da nova categoria
              </label>
              <input
                id={`${idCadastro}-nome-categoria`}
                className={CAMPO}
                value={nomeCategoria}
                onChange={(e) => setNomeCategoria(e.target.value)}
                maxLength={MAX_NOME_CATEGORIA}
              />
            </div>
          )}
        >
          <select
            id={`${id}-categoria`}
            className={CAMPO}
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

      <div className="flex w-full flex-col gap-1 @md:w-1/2 @md:pr-2">
        <label className={ROTULO} htmlFor={`${id}-usuario`}>
          De quem é
        </label>
        <select
          id={`${id}-usuario`}
          className={CAMPO}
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

      {erroGeral === "" ? null : (
        <p role="alert" className={`${ERRO} rounded-lg border border-negativo px-4 py-3`}>
          <WarningCircleIcon size={18} weight="fill" aria-hidden="true" className="shrink-0" />
          {erroGeral}
        </p>
      )}

      {confirmacao === "" ? null : (
        <p
          ref={refDaConfirmacao}
          role="status"
          tabIndex={-1}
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
        {pendente ? "Gravando…" : editando ? "Salvar alterações" : palavras.botao}
      </button>
    </form>
  );
}
