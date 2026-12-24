import { useEffect, useId, useRef, useState } from "react";
import type { confirmarValorDaOcorrencia as confirmarValorAction } from "@/app/actions/pagamentos";
import { CampoDeValor } from "./campo-de-valor";
import { CategoriaDoFixo, type ItemDeFixo } from "./tabela-de-fixos";
import { Chip } from "./ui";

/**
 * O fixo aberto no painel: tudo dele, sem sair da lista (FIXCOL-04, ACs 2 a 6).
 *
 * **O valor grande é o do mês aberto**, o mesmo da linha, com a previsão ao
 * lado quando a conta chegou diferente. A previsão de cada época fica em
 * "Valor ao longo dos meses": as vigências que a página já lia e jogava fora
 * depois de achar a do mês.
 *
 * **"Acertar o valor de Março" muda só a ocorrência do mês aberto** (FTM-04):
 * a conta que veio diferente. Fica logo abaixo do valor, e não entre as ações
 * do pé, porque é dele que fala; "Mudar valor", lá embaixo, é outra coisa, a
 * previsão daqui para a frente. Morava na linha de Lançamentos (FIXO-04), que
 * deixou de listar os fixos. Só existe quando o mês tem a ocorrência com a
 * previsão gravada: sem ela não há valor para acertar. O `Escape` e o
 * "Cancelar" fecham o campo, e o painel continua aberto: a tecla não sobe até
 * ele. Fechado o campo, o foco volta ao botão que o abriu.
 *
 * **"Encerrar" fica no pé, separado e em vermelho**, longe de "Mudar valor" e
 * "Editar", que são as ações de todo dia. O encerrado só oferece "Editar": é
 * por ele que se reabre, apagando o "Termina em".
 *
 * A categoria é a mesma peça da linha, e o meio troca de nome com a natureza,
 * como no formulário (AD-015).
 */

const ACAO =
  "min-h-11 rounded-pill bg-surface-strong px-4 text-[14px] font-semibold text-ink transition-colors duration-200 hover:bg-line md:pointer-fine:min-h-9";

export function DetalheDoFixo({
  item,
  rotuloDaCompetencia,
  nomeDoMes,
  confirmarValor,
  aoMudarValor,
  aoEditar,
  aoEncerrar,
}: {
  readonly item: ItemDeFixo;
  /** "Março de 2026". */
  readonly rotuloDaCompetencia: string;
  /** "Março", para o selo "vale em Março". */
  readonly nomeDoMes: string;
  readonly confirmarValor: typeof confirmarValorAction;
  readonly aoMudarValor: () => void;
  readonly aoEditar: () => void;
  readonly aoEncerrar: () => void;
}) {
  const idDoHistorico = useId();
  const idDoAcerto = useId();
  const ehSaida = item.natureza === "DESPESA";
  const { ocorrenciaId, previstoDoMes } = item;
  const [acertando, setAcertando] = useState(false);
  const botaoDoAcerto = useRef<HTMLButtonElement>(null);
  /* Só o fechamento do campo devolve o foco: a montagem do detalhe não o pede. */
  const fechouOCampo = useRef(false);

  useEffect(() => {
    if (!acertando && fechouOCampo.current) {
      fechouOCampo.current = false;
      botaoDoAcerto.current?.focus();
    }
  }, [acertando]);

  function fecharOCampo(): void {
    fechouOCampo.current = true;
    setAcertando(false);
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <p className="tabular text-[30px] leading-[1.1] tracking-[-0.01em]">
          {item.valorDoMes ?? "—"}
        </p>
        <p className="text-[14px] text-ink-muted">
          {item.comecaDepois ? `Começa em ${item.inicio}` : `em ${rotuloDaCompetencia}`}
        </p>
        {item.confirmado ? (
          <p className="text-[13px] text-ink-muted">confirmado · previa {item.previstoDoMes}</p>
        ) : null}
        {ocorrenciaId === null || previstoDoMes === null ? null : acertando ? (
          /* O `Escape` é do campo: sem parar aqui, ele fecharia o painel
             inteiro (FTM-04, AC 6). */
          // biome-ignore lint/a11y/noStaticElementInteractions: o `div` não é controle; ele só impede que o `Escape` do campo de dentro chegue ao painel.
          <div
            className="pt-2"
            onKeyDown={(evento) => {
              if (evento.key === "Escape") {
                evento.stopPropagation();
              }
            }}
          >
            <CampoDeValor
              id={idDoAcerto}
              rotulo={`Valor real de ${item.descricao} em ${nomeDoMes}`}
              marcador={previstoDoMes}
              acao="Confirmar"
              apoio={`Muda só ${nomeDoMes}. Os outros meses continuam com a previsão.`}
              aEsquerda
              gravar={(centavos) => confirmarValor(ocorrenciaId, centavos)}
              fechar={fecharOCampo}
            />
          </div>
        ) : (
          <button
            ref={botaoDoAcerto}
            type="button"
            onClick={() => setAcertando(true)}
            className="-ml-2 min-h-11 w-fit rounded-pill px-2 text-left text-[14px] font-semibold text-primary-texto transition-colors duration-200 hover:bg-surface-strong md:pointer-fine:min-h-9"
          >
            Acertar o valor de {nomeDoMes}
          </button>
        )}
      </div>

      {item.encerrada ? (
        <p className="rounded-lg bg-surface-soft p-3 text-[14px] text-ink">
          Encerrado: vale até {item.fim}. Para reabrir, use Editar e apague o “Termina em”.
        </p>
      ) : null}

      <dl className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-2 text-[14px]">
        <dt className="text-ink-muted">Categoria</dt>
        <dd>
          <CategoriaDoFixo item={item} />
        </dd>
        <dt className="text-ink-muted">{ehSaida ? "Meio de pagamento" : "Onde o dinheiro cai"}</dt>
        <dd>{item.meio}</dd>
        <dt className="text-ink-muted">De quem é</dt>
        <dd>{item.pessoa}</dd>
        <dt className="text-ink-muted">{item.comecaDepois ? "Começa em" : "Começou em"}</dt>
        <dd>{item.inicio}</dd>
        <dt className="text-ink-muted">Termina em</dt>
        <dd>{item.fim ?? "Sem fim"}</dd>
      </dl>

      <section aria-labelledby={idDoHistorico} className="flex flex-col gap-2">
        <h3 id={idDoHistorico} className="text-[15px] font-medium">
          Valor ao longo dos meses
        </h3>
        <ol className="flex flex-col">
          {item.historico.map((vigencia) => (
            <li
              key={vigencia.desde}
              className="flex items-center justify-between gap-3 py-1.5 text-[14px] [&:not(:last-child)]:border-b [&:not(:last-child)]:border-line"
            >
              <span className="flex flex-wrap items-center gap-2">
                <span>desde {vigencia.desde}</span>
                {vigencia.valeNoMes ? <Chip>vale em {nomeDoMes}</Chip> : null}
              </span>
              <span className="tabular">{vigencia.valor}</span>
            </li>
          ))}
        </ol>
      </section>

      {item.encerrada ? (
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={aoEditar} className={ACAO}>
            Editar
          </button>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={aoMudarValor} className={ACAO}>
              Mudar valor
            </button>
            <button type="button" onClick={aoEditar} className={ACAO}>
              Editar
            </button>
          </div>
          <div className="border-t border-line pt-4">
            <button
              type="button"
              onClick={aoEncerrar}
              className="min-h-11 rounded-pill px-4 text-[14px] font-semibold text-negativo transition-colors duration-200 hover:bg-surface-strong md:pointer-fine:min-h-9"
            >
              Encerrar
            </button>
          </div>
        </>
      )}
    </div>
  );
}
