import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { PreviaDeMesNovoParaATela, PreviaDeReenvioParaATela } from "@/app/actions/importacao";
import {
  addMeses,
  type Cents,
  type Competencia,
  type DecisaoDeEntrada,
  type EstadoDoReenvio,
  type EstadoParaImportacao,
  lerAba,
  lerCsv,
  planejarImportacao,
  planejarReenvio,
} from "@/domain";

/**
 * As prévias que os testes de componente da importação recebem, montadas pelo
 * mesmo `planejarImportacao` que a action usa, sobre as fixtures sintéticas
 * (AD-009). Só existe para teste: nenhum componente a importa.
 *
 * Montar a prévia à mão deixaria o teste afirmar o que o autor do teste
 * imaginou que a action devolve. Montá-la pelo domínio faz os textos da tela
 * serem conferidos contra os valores do design, que é o que a action entrega.
 *
 * O estado de novembro e de dezembro é o que outubro e novembro deixam no
 * banco (design, "Fixtures sintéticas"), com ids sintéticos.
 */

export type Mes = "Outubro" | "Novembro" | "Dezembro";

export const ID = {
  conta: "11111111-1111-4111-8111-111111111111",
  roxo: "22222222-2222-4222-8222-222222222222",
  verde: "33333333-3333-4333-8333-333333333333",
  azul: "44444444-4444-4444-8444-444444444444",
} as const;

export function conteudoDaFixture(mes: Mes): string {
  return readFileSync(
    join(__dirname, "../../domain/importacao/__fixtures__", `Planilha 2026 - ${mes}.csv`),
    "utf-8",
  );
}

function abaDe(mes: Mes) {
  const grade = lerCsv(conteudoDaFixture(mes));
  if (!grade.ok) {
    throw new Error(`fixture de ${mes} ilegível`);
  }
  const aba = lerAba(grade.value);
  if (!aba.ok) {
    throw new Error(`fixture de ${mes} sem os quatro blocos`);
  }
  return aba.value;
}

const c = (valor: number) => valor as Cents;

const MEIOS_DECIDIDOS: ReadonlyArray<readonly [string, string]> = [
  ["débito", ID.conta],
  ["cartão roxo", ID.roxo],
  ["cartão verde", ID.verde],
  ["cartão azul", ID.azul],
];

const ENTRADAS_DECIDIDAS: ReadonlyArray<readonly [string, DecisaoDeEntrada]> = [
  ["salário a", { classe: "FIXA", contaId: ID.conta }],
  ["salário b", { classe: "FIXA", contaId: ID.conta }],
  ["reembolso", { classe: "AVULSA", contaId: ID.conta }],
  ["presente", { classe: "AVULSA", contaId: ID.conta }],
];

function estadoDe(mes: Mes): EstadoParaImportacao {
  if (mes === "Outubro") {
    return {
      competencia: "2026-10" as Competencia,
      despesasFixasVigentes: [],
      receitasFixasVigentes: [],
      comprasEmCurso: [],
      categorias: [],
    };
  }
  if (mes === "Novembro") {
    return {
      competencia: "2026-11" as Competencia,
      despesasFixasVigentes: [
        { id: "r-aluguel", descricao: "Aluguel", meioPagamentoId: ID.conta, valorEmM: c(150000) },
        { id: "r-internet", descricao: "Internet", meioPagamentoId: ID.roxo, valorEmM: c(10000) },
        {
          id: "r-academia-d",
          descricao: "Academia",
          meioPagamentoId: ID.conta,
          valorEmM: c(12000),
        },
        { id: "r-academia-r", descricao: "Academia", meioPagamentoId: ID.roxo, valorEmM: c(12000) },
      ],
      receitasFixasVigentes: [
        {
          id: "r-salario-a",
          descricao: "Salário A",
          meioPagamentoId: ID.conta,
          valorEmM: c(600000),
        },
        {
          id: "r-salario-b",
          descricao: "Salário B",
          meioPagamentoId: ID.conta,
          valorEmM: c(400000),
        },
      ],
      comprasEmCurso: [
        compra("c-sofa", "Sofá", ID.roxo, 10, 8, 21000),
        compra("c-fone", "Fone", ID.roxo, 3, 2, 3334),
        compra("c-oculos", "Óculos", ID.conta, 5, 3, 8000),
        compra("c-livro-20", "Livro", ID.roxo, 2, 2, 2000),
        compra("c-livro-30", "Livro", ID.roxo, 2, 2, 3000),
      ],
      categorias: [],
    };
  }
  return {
    competencia: "2026-12" as Competencia,
    despesasFixasVigentes: [
      { id: "r-aluguel", descricao: "Aluguel", meioPagamentoId: ID.conta, valorEmM: c(150000) },
      { id: "r-internet", descricao: "Internet", meioPagamentoId: ID.roxo, valorEmM: c(11000) },
      { id: "r-academia-d", descricao: "Academia", meioPagamentoId: ID.conta, valorEmM: c(12000) },
      { id: "r-streaming", descricao: "Streaming", meioPagamentoId: ID.azul, valorEmM: c(3000) },
    ],
    receitasFixasVigentes: [
      { id: "r-salario-a", descricao: "Salário A", meioPagamentoId: ID.conta, valorEmM: c(600000) },
      { id: "r-salario-b", descricao: "Salário B", meioPagamentoId: ID.conta, valorEmM: c(420000) },
    ],
    comprasEmCurso: [
      compra("c-sofa", "Sofá", ID.roxo, 10, 9, 21000),
      compra("c-fone", "Fone", ID.roxo, 3, 3, 3333),
      compra("c-oculos", "Óculos", ID.conta, 5, 4, 8000),
      compra("c-tenis", "Tênis", ID.roxo, 2, 2, 15000),
    ],
    categorias: [],
  };
}

function compra(
  compraId: string,
  descricao: string,
  meioPagamentoId: string,
  qtdParcelas: number,
  numeroEmM: number,
  valorEmM: number,
) {
  return { compraId, descricao, meioPagamentoId, qtdParcelas, numeroEmM, valorEmM: c(valorEmM) };
}

/**
 * A prévia de um mês como a action a devolve. `comDecisoes: false` é a prévia
 * de quem ainda não passou pelo passo 2: em outubro, tudo pendente.
 */
export function previaDe(
  mes: Mes,
  opcoes: { readonly comDecisoes?: boolean; readonly competenciaEsperada?: string | null } = {},
): PreviaDeMesNovoParaATela {
  const comDecisoes = opcoes.comDecisoes ?? true;
  const plano = planejarImportacao({
    aba: abaDe(mes),
    estado: estadoDe(mes),
    decisoes: comDecisoes
      ? { meios: new Map(MEIOS_DECIDIDOS), entradas: new Map(ENTRADAS_DECIDIDAS) }
      : { meios: new Map(), entradas: new Map() },
  });
  return {
    tipo: "IMPORTACAO",
    competencia: plano.competencia,
    competenciaEsperada: (opcoes.competenciaEsperada ?? null) as Competencia | null,
    conferencia: plano.conferencia,
    pendencias: plano.pendencias,
    linhas: plano.linhas,
    naoLidas: plano.naoLidas,
    deixamDeValer: plano.deixamDeValer,
    naoAparecem: plano.naoAparecem,
    quantidadeAImportar: plano.quantidadeAImportar,
  };
}

/**
 * Outubro reenviado sobre um estado montado para mostrar cada situação da
 * conferência (REEN-07): há linha igual, com valor novo, nova e já lançada à
 * mão, e há o que sai e o que fica. `iguais: true` é o mês que já está como a
 * planilha.
 */
export function previaDeReenvio(
  opcoes: { readonly ultimoMes?: boolean; readonly iguais?: boolean } = {},
): PreviaDeReenvioParaATela {
  const marcas = { paga: false, daPlanilha: true };
  const fixo = (
    recorrenciaId: string,
    descricao: string,
    meioPagamentoId: string,
    valor: number,
    natureza: "DESPESA" | "RECEITA" = "DESPESA",
  ) => ({
    ...marcas,
    recorrenciaId,
    natureza,
    descricao,
    meioPagamentoId,
    valor: c(valor),
    cancelada: false,
  });
  const comprada = (
    id: string,
    nome: string,
    meio: string,
    n: number,
    total: number,
    valor: number,
  ) => ({
    ...compra(id, nome, meio, total, n, valor),
    ...marcas,
    vigente: {
      valorAmortizadoAnterior: c(valor * (n - 1)),
      parcelas: Array.from({ length: total - n + 1 }, (_, i) => ({
        numero: n + i,
        competencia: addMeses("2026-10" as Competencia, i),
        valor: c(valor),
        paga: false,
      })),
    },
  });
  const avulso = (
    id: string,
    descricao: string,
    meioPagamentoId: string,
    valor: number,
    natureza: "DESPESA" | "RECEITA" = "DESPESA",
  ) => ({ ...marcas, id, natureza, descricao, meioPagamentoId, valor: c(valor) });

  const igual: EstadoDoReenvio = {
    competencia: "2026-10" as Competencia,
    temMesSeguinte: !opcoes.ultimoMes,
    fixos: [
      fixo("r-aluguel", "Aluguel", ID.conta, 150000),
      fixo("r-internet", "Internet", ID.roxo, 10000),
      fixo("r-academia-d", "Academia", ID.conta, 12000),
      fixo("r-academia-r", "Academia", ID.roxo, 12000),
      fixo("r-salario-a", "Salário A", ID.conta, 600000, "RECEITA"),
      fixo("r-salario-b", "Salário B", ID.conta, 400000, "RECEITA"),
    ],
    compras: [
      comprada("c-sofa", "Sofá", ID.roxo, 7, 10, 21000),
      comprada("c-fone", "Fone", ID.roxo, 1, 3, 3334),
      comprada("c-curso", "Curso", ID.verde, 3, 3, 5000),
      comprada("c-oculos", "Óculos", ID.conta, 2, 5, 8000),
      comprada("c-livro-20", "Livro", ID.roxo, 1, 2, 2000),
      comprada("c-livro-30", "Livro", ID.roxo, 1, 2, 3000),
    ],
    comecamNoMesSeguinte: [],
    avulsos: [
      avulso("a-feira", "Feira", ID.conta, 8740),
      avulso("a-farmacia", "Farmácia", ID.roxo, 2510),
      avulso("a-padaria", "Padaria", ID.roxo, 1200),
      avulso("a-reembolso", "Reembolso", ID.conta, 15000, "RECEITA"),
    ],
    categorias: [],
  };
  const sofaDepois = comprada("c-sofa", "Sofá", ID.roxo, 8, 10, 21000);
  const comDiferencas: EstadoDoReenvio = {
    ...igual,
    // Internet mudou de valor; Academia no Roxo é nova; Natação saiu da planilha.
    fixos: [
      ...igual.fixos
        .filter((f) => f.recorrenciaId !== "r-academia-r")
        .map((f) => (f.recorrenciaId === "r-internet" ? { ...f, valor: c(9000) } : f)),
      fixo("r-natacao", "Natação", ID.roxo, 7000),
      { ...fixo("r-luz", "Luz", ID.conta, 8000), daPlanilha: false },
    ],
    // Sofá começa em novembro; Curso é compra nova; Mesa saiu; Cama está paga.
    compras: [
      ...igual.compras.filter((x) => !["c-sofa", "c-curso"].includes(x.compraId)),
      comprada("c-mesa", "Mesa", ID.roxo, 1, 4, 5000),
      { ...comprada("c-cama", "Cama", ID.roxo, 2, 3, 6000), paga: true },
    ],
    comecamNoMesSeguinte: [
      {
        compraId: "c-sofa",
        descricao: "Sofá",
        meioPagamentoId: ID.roxo,
        qtdParcelas: 10,
        parcelaInicial: 8,
        valor: c(21000),
        vigente: sofaDepois.vigente,
      },
    ],
    // A Farmácia foi lançada à mão; a Padaria é nova.
    avulsos: igual.avulsos
      .filter((a) => a.id !== "a-padaria")
      .map((a) => (a.id === "a-farmacia" ? { ...a, daPlanilha: false } : a)),
  };

  const { operacoes: _doServidor, ...plano } = planejarReenvio({
    aba: abaDe("Outubro"),
    estado: opcoes.iguais ? igual : comDiferencas,
    decisoes: { meios: new Map(MEIOS_DECIDIDOS), entradas: new Map(ENTRADAS_DECIDIDAS) },
  });
  return { tipo: "REENVIO", competenciaEsperada: "2026-12" as Competencia, ...plano };
}
