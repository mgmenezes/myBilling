# Reenviar a planilha de um mês já importado — Validação

## Validation: reenviar-planilha — **PASS** ✅

**Rodada vigente**: 3 (2026-12-23). As rodadas 1 e 2 ficam abaixo, com o veredito de cada época.
**Spec**: `.specs/features/reenviar-planilha/spec.md`
**Intervalo do diff**: `0ef1c3a..a871c74`, sem o `817fffd` (barra do mês, fora da spec). Com as rodadas
anteriores, a fatia inteira é `fde68b6..a871c74`.
**Verifier**: subagente independente (autor ≠ verificador)

As lacunas G1, G2, G3 e R20 estão fechadas, e nenhum mutante sobreviveu. O código cumpre a spec. Fica
**uma correção de texto a fazer antes de publicar** (H1): a saída que a spec e o guia dão para a compra
renomeada não funciona no app.

---

# Rodada 3

## O que fechou

| Lacuna | Situação | Evidência |
| --- | --- | --- |
| G1: entrada ilegível | ✅ | `src/domain/importacao/planejar-reenvio.ts:282`; teste em `src/domain/importacao/planejar-reenvio.test.ts:762`; a sonda em Postgres que dava `retirados: 1` agora dá `0` |
| G2 e S6: ordem das passadas | ✅ | `src/domain/importacao/planejar-reenvio.test.ts:326`, `:354`, `:360` e `:367`; edge case em `spec.md:274` |
| G3: categoria de item novo | ✅ | `src/application/importacao/gravar-reenvio/handler.test.ts:399`: fixo, compra e gasto, conferindo a categoria no lançamento gravado |
| R20: total negativo | ✅ | `src/infrastructure/db/restricoes.integration.test.ts:320` |
| F5: declarar a limitação | ⚠️ Declarada, com saída errada | H1 |
| Regra da linha não lida nas premissas | ✅ | `spec.md:55`, marcada como não confirmada |
| Nota do STATE | ✅ | Diz que a exclusão desde a parcela 1 também espera a `0006` |

## A ordem nova das passadas

Sonda de propriedade no plano, com 20.000 casos gerados (até quatro fixos homônimos em dois meios,
pagos, à mão ou tirados, até três linhas, com e sem linha ilegível), aplicando o plano e reenviando:

- o segundo envio não muda nada;
- toda linha da aba fica no mês, com o valor dela;
- nada pago ou feito à mão sai;
- sem linha ilegível, o que sobra no mês fora da aba está sempre em "Fica".

A sonda mantém a ordem dos fixos entre os envios, como o app faz (por início e id).

## O que fica aberto

### H1 (texto, corrigir antes de publicar): a saída indicada para F5 não funciona

- **Onde**: `spec.md:278` ("a paga se exclui à mão") e `docs/importacao.md:127` ("Exclua uma das duas").
- **Prova em Postgres, pela action**: excluir a parcela paga é recusado com `NADA_A_EXCLUIR`. Excluir a
  nova a partir daquele mês é aceito e tira também as parcelas seguintes, que já não existem na compra
  antiga: no caso testado saíram três, e dois meses ficaram sem a compra.
- **O que funciona, também provado**: desmarcar o pagamento da parcela antiga e excluí-la. Depois,
  marcar a parcela da compra nova como paga.
- **Correção**: trocar as duas frases por essa sequência. Não muda código nem pede nova verificação.

### H2 (baixo, decisão do dono): tirar e devolver uma linha pode não voltar ao ponto de partida

Há um fixo de planilha de 1200 e um homônimo, à mão ou pago, de 1000. Um reenvio tira o de 1200; outro
o devolve. A linha pega o homônimo, que passa de 1000 a 1200, e o tirado não volta: o mês fica com um
fixo em vez de dois. Provado no plano. É o preço da ordem nova e segue a premissa aprovada; a
conferência mostra a mudança de valor. Só acontece com homônimos de mesmo meio e atinge só o mês
reenviado. A ordem antiga acertava este caso e errava o S6.

### Menores

- REEN-02 AC 6 (`spec.md:125`) diz sem ressalva que a ocorrência tirada volta. O edge case abre uma
  exceção que o critério não cita.
- S10 e a janela de milissegundos em `MovimentoRepository.cancelar` continuam como na rodada 2.

## Sensor de discriminação

33 mutantes em worktree temporário, já removido: **33 mortos, nenhum vivo**.

| # | Falha injetada | Resultado |
| --- | --- | --- |
| R01 | Tirado de valor igual antes de todos | Morto |
| R02, R02b | Valor diferente: tirado antes do que está no mês, em duas formas | Mortos |
| R04 | Ordem antiga (igual tirado antes de qualquer ativo) | Morto |
| R04b, R04c | Qualquer valor antes do igual, entre ativos e entre tirados | Mortos |
| R03 | Sem as passadas de valor igual | Morto |
| N01 | Entrada volta a consultar o "Tipo" vazio | Morto |
| N02, N03 | Meio ignorado em todos os blocos; nome ignorado | Mortos |
| N04, R10, R11 | Categoria de gasto, de compra e de fixo novos não é criada | Mortos |
| N05 | Passada sem separar ativo de tirado | Morto |
| R20 | `<= 0` na `0006` | Morto |
| R05 a R09, R12 a R19, M01b, M03, M18, M27, M34 | Falhas da rodada 2 refeitas | Mortos |

**Profundidade**: P0.

## Gate em `a871c74`

| Parte | Situação |
| --- | --- |
| `next typegen` e `tsc --noEmit` | ✅ |
| `biome check` | ✅ 422 arquivos |
| Unitários, com cobertura | ✅ 2365 passaram |
| Integração (Postgres) | ✅ 463 passaram |
| Sondas das rodadas 1 e 2 | ✅ Menos as duas de F5, limitação declarada, e a S10, conforme a letra |
| Build e e2e | Não rodei: em execução pelo coordenador. Este veredito não os cobre |

Nenhum teste foi apagado, pulado ou enfraquecido. O teste do gasto novo virou três casos e confere mais.

---

# Rodada 2

**Veredito da rodada 2**: FAIL ❌

Os números de linha desta seção são os de `0ef1c3a`.

**Data**: 2026-12-23
**Spec**: `.specs/features/reenviar-planilha/spec.md`
**Intervalo do diff**: `fde68b6..0ef1c3a` (correções: `788635e..0ef1c3a`). O `817fffd`, da barra do
mês no celular, está fora da spec e fora desta verificação.
**Verifier**: subagente independente (autor ≠ verificador)

F1, F2, F3, F4 e F6 estão corrigidos, com sonda em Postgres onde o defeito era de banco. O veredito vem
do que sobrou, que é pequeno: a proteção nova da linha não lida **falha para entrada avulsa** quando
existe uma decisão gravada para "Tipo" vazio (G1), e **quatro mutantes vivos** quebram cláusulas dos
edge cases (G2 e G3). G1 é correção de uma linha; G2 e G3 são só teste.

---

## Detalhe da rodada 2

## Lacunas, em ordem

### G1 (Major, código): entrada avulsa ilegível pode sair do mês

- **Spec**: REEN-05 AC 5 (`spec.md:203-205`): item cuja linha não pôde ser lida fica sem alteração.
- **Onde**: `src/domain/importacao/planejar-reenvio.ts:279`. `temLinhaNaoLida` procura o meio por
  `decisoes.meios.get(normalizarNome(linha.tipo))`. No bloco ENTRADAS não há coluna Tipo, então a chave
  é sempre `""`. Se um gasto de qualquer mês já veio com "Tipo" vazio e foi ligado a um meio no passo 2,
  a decisão da chave `""` existe e fica lembrada. O meio dela é comparado com a conta da entrada, não
  bate, e a proteção não vale.
- **Prova**: no plano e em Postgres, pela action. Entrada avulsa importada, reenvio com o valor dela
  vazio e a decisão `""` ligada a outro meio: `retirados: 1`, esperado `0`.
- **Alcance**: raro; só entrada avulsa não paga do mês enviado. Aparece em "Sai de" na conferência.
- **Correção**: em ENTRADAS, comparar só bloco e nome. Teste: o caso acima em
  `planejar-reenvio.test.ts`, no grupo da linha que não deu para ler.

### G2 (Major, só teste): a ordem de reconhecimento dos fixos não está presa (R02 e R04 vivos)

- **Spec**: edge case dos fixos homônimos: primeiro os de valor igual e, em cada caso, o que está no
  mês antes do que um reenvio tirou.
- **Onde**: as quatro passadas em `src/domain/importacao/planejar-reenvio.ts:213-218`.
- **Teste que falta**: (a) valor diferente, um fixo ativo e um cancelado: a linha fica com o ativo;
  (b) um ativo de outro valor e um cancelado de valor igual: a linha fica com o de valor igual.
  Antes de escrever (b), ver S6 abaixo: a regra pode mudar.

### G3 (Major, só teste): categoria de fixo novo e de compra nova (R10 e R11 vivos)

- **Spec**: edge case de categoria (`spec.md:275`): item novo cria ou reativa a categoria.
- **Onde**: `chavesNovas`, `src/domain/importacao/planejar-reenvio.ts:483-485`. Só o avulso novo tem
  teste (`src/application/importacao/gravar-reenvio/handler.test.ts:380`). Sem um dos outros dois
  termos, o item seria gravado sem categoria, em silêncio.
- **Teste que falta**: o mesmo caso com fixo novo e com compra nova.

### Não bloqueiam

- **F5 continua, e é mais amplo do que a rodada 1 disse.** Basta **um** reenvio que renomeie ou corrija
  uma compra cuja parcela do mês não está paga e a do mês seguinte está. A antiga sai, menos a parcela
  paga; a nova nasce inteira; o mês seguinte fica com duas parcelas da mesma compra. A conferência
  mostra a que sai e a nova, mas não avisa que a parcela paga fica. Segue a letra de REEN-03 AC 3 e
  AC 5. Aceitável como limitação declarada, mas **hoje ela não está declarada** na spec, no AD-029 nem
  em `docs/importacao.md`; só neste arquivo. Lugar certo: edge cases ou Out of Scope do `spec.md`, o
  trade-off do AD-029 e a seção do reenvio em `docs/importacao.md`, com ciência do dono.
- **S6, tensão na spec.** Um fixo tirado por reenvio tem o valor da linha, e há um ativo feito à mão,
  de mesmo nome e meio, com outro valor. A linha reativa o tirado e o mês fica com os dois. É a letra
  do edge case novo, mas contraria a premissa aprovada de que o fixo feito à mão com o mesmo nome e
  meio é a mesma coisa. Decisão do dono.
- **A emenda da spec não está nas premissas.** REEN-05 AC 5, REEN-07 AC 4 e os dois edge cases são
  padrão do autor. Falta uma linha em "Assumptions" que os marque como a confirmar pelo dono.
- **R20 (baixo).** `<= 0` no lugar de `= 0` na migration 0006 passa: nenhum teste recusa total negativo.
- **S10 (conforme a letra).** Uma linha não lida protege todos os homônimos do mesmo meio, não só um.
- **CHECK do total (teórico).** Restante maior que zero e menor, em centavos, que o número de parcelas
  ainda seria recusado.
- **Por leitura, desde a rodada 1.** `MovimentoRepository.cancelar` não exige `pago_em IS NULL`: um
  pagamento entre a leitura e a gravação seria cancelado. Janela de milissegundos.
- **Nota do STATE.** Diz que até as migrations rodarem só a importação falha. Excluir uma compra
  inteira também continua falhando até a 0006.

## A rodada 1, item a item

| Item | Situação | Evidência |
| --- | --- | --- |
| F1: tirar compra `1/N` | ✅ Corrigido | `src/app/actions/importacao.integration.test.ts:807`; `src/app/actions/compras.integration.test.ts:422`; `src/application/ports/reenvio.contrato.ts:81`; `src/infrastructure/db/restricoes.integration.test.ts:320`. Sondas I1a e I1b em Postgres; a compra que sai e volta (I11) também |
| F2: homônimos | ✅ Corrigido; ordem mal coberta (G2) | `src/domain/importacao/planejar-reenvio.test.ts:308` e `:322`. Sonda I2: 12 reenvios seguidos, nada muda depois do primeiro |
| F3: linha não lida | ⚠️ Corrigido, menos G1 | `src/domain/importacao/planejar-reenvio.test.ts:682`, `:709` e `:718`; `src/application/importacao/gravar-reenvio/handler.test.ts:392`; `src/components/importacao/passo-conferencia-reenvio.test.tsx:143` |
| F4: fixo pago e à mão | ✅ Corrigido | `src/application/importacao/gravar-reenvio/handler.test.ts:320` e `:336`. Mutantes M27 e M34, vivos na rodada 1, agora morrem |
| F5: parcela paga e compra que volta | ❌ Não corrigido, por decisão do autor | Ver "Não bloqueiam" |
| F6: categoria renomeada ou arquivada | ✅ Corrigido; caso positivo parcial (G3) | `src/application/importacao/gravar-reenvio/handler.test.ts:364` e `:380` |

## Critérios tocados pela correção

| Critério | Evidência | Resultado |
| --- | --- | --- |
| REEN-02 AC 4: fixo sem linha sai só do mês | `src/domain/importacao/planejar-reenvio.test.ts:251` | ✅ |
| REEN-02 AC 7: fixo com valor ilegível fica | `src/domain/importacao/planejar-reenvio.test.ts:277` | ✅ |
| REEN-03 AC 1: homônimas, a igual primeiro | `src/domain/importacao/planejar-reenvio.test.ts:378` | ✅ |
| REEN-03 AC 5: compra sai do mês em diante | `src/domain/importacao/planejar-reenvio.test.ts:477`; `src/application/importacao/gravar-reenvio/handler.test.ts:488` | ✅ |
| REEN-05 AC 1 e 2: à mão e pago ficam | `src/domain/importacao/planejar-reenvio.test.ts:627` e `:653` | ✅ |
| REEN-05 AC 5: linha não lida fica | `src/domain/importacao/planejar-reenvio.test.ts:682` | ❌ G1 |
| REEN-06 AC 2: reenviar outra vez não muda nada | `src/app/actions/importacao.integration.test.ts:746`; `src/application/importacao/gravar-reenvio/handler.test.ts:140` | ✅ |
| REEN-07 AC 4: a conferência diz por que fica | `src/components/importacao/passo-conferencia-reenvio.test.tsx:134` e `:143` | ✅ |
| Edge: fixos homônimos | `src/domain/importacao/planejar-reenvio.test.ts:308` e `:322` | ⚠️ G2 |
| Edge: categoria | `src/application/importacao/gravar-reenvio/handler.test.ts:364` e `:380` | ⚠️ G3 |

**A emenda da spec é coerente e não afrouxa.** A AC 5 só acrescenta proteção: é exceção às retiradas de
REEN-02 AC 4, REEN-03 AC 5 e REEN-04 AC 5, na linha da REEN-02 AC 7, que já valia para fixo. Uma linha
com valor zero também protege; uma linha sem nome não protege nada. Nenhum teste foi apagado, pulado ou
enfraquecido na correção.

## Migration 0006 sobre banco com dados

Banco criado com 0000 a 0004 e dados sintéticos, depois 0005 e 0006:

- a 0005 marcou como de planilha a compra e o fixo certos, e só eles;
- a 0006 aplicou sem alterar as compras; aplicar de novo não faz nada;
- depois dela, total zero é aceito; 2 centavos em 3 parcelas e valor negativo continuam recusados.

A regra está igual em `drizzle/0006_compra_inteira_excluida.sql:2` e `src/infrastructure/db/schema.ts:175`.

## Sensor de discriminação

Mutantes em worktree temporário, já removido. 25 falhas injetadas.

| # | Falha injetada | Resultado |
| --- | --- | --- |
| R01 | Cancelado de valor igual antes do ativo de valor igual | Morto |
| R02 | Cancelado antes do ativo, quando o valor é diferente | **Vivo** (G2) |
| R03 | Sem as passadas de valor igual | Morto |
| R04 | Ativo de qualquer valor antes do cancelado de valor igual | **Vivo** (G2) |
| R05, R06 | Linha não lida sem comparar bloco; sem comparar meio | Mortos |
| R07 | Tipo desconhecido deixa de proteger | Morto |
| R08, R14, R15 | Bloco errado para entrada avulsa, compra e fixo | Mortos |
| R09 | Sem o filtro de categoria | Morto |
| R10 | Categoria de compra nova não é criada | **Vivo** (G3) |
| R11 | Categoria de fixo novo não é criada | **Vivo** (G3) |
| R12, R13 | Linha pareada segue nas passadas; fixo sem par some | Mortos |
| R16 | Leitura do total recusa zero | Morto |
| R17, R18 | 0006 sem o zero; CHECK sempre verdadeiro | Mortos |
| R19 | Texto do motivo na tela | Morto |
| R20 | `<= 0` na 0006 | **Vivo** (baixo) |
| M01b, M03, M18, M27, M34 | Falhas da rodada 1 refeitas | Mortos |

**Profundidade**: P0. **Placar do sensor**: 20 mortos, 5 vivos.

## Gate

| Parte | Situação |
| --- | --- |
| `tsc --noEmit` | ✅ |
| `biome check` | ✅ 421 arquivos |
| Unitários, com cobertura | ✅ 2359 passaram |
| Integração (Postgres) | ✅ 462 passaram |
| Pacote do site (`site/simulador.js`) | ✅ Regenerado sem diferença |
| Build e e2e | Não rodei: o coordenador estava com os dois em execução. O resultado é o dele |

## Para fechar

1. G1: uma linha no domínio e um teste.
2. G2 e G3: quatro testes, sem tocar em código de produto (salvo decisão sobre S6).
3. Declarar F5 e a emenda na spec, no AD-029 e em `docs/importacao.md`, e levar F5 e S6 ao dono.

---

# Rodada 1

**Veredito da rodada 1**: FAIL ❌

Os números de linha desta seção são os de `788635e`; a correção deslocou vários deles.

**Data**: 2026-12-23
**Spec**: `.specs/features/reenviar-planilha/spec.md`
**Intervalo do diff**: `fde68b6..788635e`
**Verifier**: subagente independente (autor ≠ verificador)

O gate está verde, mas o reenvio **falha inteiro em Postgres real** quando a planilha nova tira uma
compra que começou no próprio mês (`1/N`), que é o caso do pedido, e **não é idempotente** com dois
fixos ou duas entradas fixas de mesmo nome e meio. Os dois foram provados por teste no scratch. Nenhum
dos dois perde dado em silêncio: o primeiro desfaz tudo e mostra erro; o segundo aparece na conferência.

---

## Tasks

T1 a T8 marcadas como feitas em `tasks.md`. T3 e T5 ficam parciais por causa de F1 e F2.

---

## Checagem ancorada na spec

`PR` = `src/domain/importacao/planejar-reenvio.test.ts`; `GR` =
`src/application/importacao/gravar-reenvio/handler.test.ts`; `PV` =
`src/application/importacao/prever-importacao/handler.test.ts`; `AI` =
`src/app/actions/importacao.integration.test.ts`; `CT` = `src/application/ports/reenvio.contrato.ts`
(fake e Postgres); `CR` = `src/components/importacao/passo-conferencia-reenvio.test.tsx`. A linha é a do
início do teste.

| Critério | Resultado definido na spec | Evidência | Resultado |
| --- | --- | --- | --- |
| REEN-01 AC 1 | texto "Você também pode reenviar…" | `src/components/importacao/passo-arquivo.test.tsx:175` `getByText(PODE_REENVIAR)` | ✅ |
| REEN-01 AC 2 | aviso com o mês, e continua | `src/components/importacao/passo-arquivo.test.tsx:187` `getByText(JA_IMPORTADO)`, `aoContinuar` com `2026-10` | ✅ |
| REEN-01 AC 3 | importado é reenvio | `PV:174` e `PV:182` `tipo` = `"REENVIO"` | ✅ |
| REEN-01 AC 4 | `IMPORTACAO_FORA_DE_ORDEM` com a esperada e a frase do reenvio, sem gravar | `PV:197` `{ esperada: "2026-12" }`; `AI:527` mensagem exata e `fotografia()` igual | ✅ |
| REEN-02 AC 1 | reconhece, não cria | `PR:194` `escritas` = `{}` | ✅ (sem homônimos; ver F2) |
| REEN-02 AC 2 | valor só na ocorrência de M | `PR:222` `valoresDoMes`; `GR:189` novembro igual; `GR:207` versões | ✅ |
| REEN-02 AC 3 | início e fim em M | `GR:207` `inicio` e `fim` = `2026-10` | ✅ |
| REEN-02 AC 4 | cancela só a de M, não recria | `PR:251` `foraDoMes`; `CT:81` | ✅ |
| REEN-02 AC 5 | vigência, sem fim, encerramento | `PR:290`; `GR:259` `fim` = `2026-09` | ✅ |
| REEN-02 AC 6 | reativa com o valor da linha | `PR:259`; `GR:223` `12500`; `CT:106` | ✅ |
| REEN-02 AC 7 | mantém e lista como não lida | `PR:277` `escritas` = `{}`, `naoLidas` | ✅ |
| REEN-03 AC 1 | reconhece com qualquer diferença, a mais próxima | `PR:319`, `PR:329` | ✅ |
| REEN-03 AC 2 | só a parcela `n`; total refeito | `GR:355` `total: 215000` | ✅ |
| REEN-03 AC 3 | parcelas de `n` a `t` | `GR:331` três parcelas de 7000 | ✅ |
| REEN-03 AC 4 | junta-se à compra de M + 1, até 100 centavos | `PR:377` (diferença de 100), `PR:413`; `GR:376`; `CT:154` | ✅ |
| REEN-03 AC 5 | cancela a de M e as seguintes não pagas | `PR:428`, `GR:398` (fake, compra `2/5`); `AI:695` (Postgres, `2/5`). **Com `1/N`, em Postgres, dá `ERRO_INESPERADO`** | ❌ **F1** |
| REEN-03 AC 6 | conservação violada desfaz tudo | `CT:184` `CONSERVACAO_VIOLADA`; `AI:732` | ✅ |
| REEN-04 AC 1 | igual de planilha: sem alteração | `PR:460` | ✅ |
| REEN-04 AC 2 | igual à mão: não cria, marca | `PR:475` `JA_LANCADO_A_MAO`; `GR:496` | ✅ |
| REEN-04 AC 3 | grava no avulso de planilha | `PR:487`; `GR:455` mesmo id, `9000` | ✅ |
| REEN-04 AC 4 | cria avulso com origem de planilha | `PR:497`; `GR:470` `fonte` = `PLANILHA` | ✅ |
| REEN-04 AC 5 | cancela o não reconhecido | `PR:534`; `GR:455` | ✅ |
| REEN-04 AC 6 | um avulso por linha | `PR:541`; `GR:482` três avulsos | ✅ |
| REEN-05 AC 1 | pago fora da planilha fica | plano: `PR:578`; compra `GR:407`; avulso `GR:508`. **Fixo: a carga não é testada (M27 vivo)** | ⚠️ **F4** |
| REEN-05 AC 2 | feito à mão fica | plano: `PR:578`, `PR:604`; compra `GR:417`; avulso `GR:508`. **Fixo: idem (M34 vivo)** | ⚠️ **F4** |
| REEN-05 AC 3 | preserva a data de pagamento | `GR:278`, `GR:520` | ✅ |
| REEN-05 AC 4 | nada antes de M | `GR:302` outubro igual | ✅ |
| REEN-06 AC 1 | falha desfaz tudo | `AI:782` `fotografia()` igual | ✅ |
| REEN-06 AC 2 | mesmo arquivo: zero, zero, zero | `GR:140`, `AI:746`, sem fixos homônimos. **Com homônimos: 2 alterados** | ❌ **F2** |
| REEN-06 AC 3 | um depois do outro | `AI:764` `[[0,0],[3,3]]`; `AI:590` | ✅ |
| REEN-06 AC 4 | próximo continua o mesmo | `GR:140` `proxima: "2026-12"` | ✅ |
| REEN-06 AC 5 | meses atualizados sem recarga | `AI:798` `revalidatePath("/", "layout")`; `e2e/reenviar-planilha.spec.ts:118` | ✅ |
| REEN-07 AC 1 | título, totais, confirmação | `CR:56`, `CR:65`; `GR:542` | ✅ |
| REEN-07 AC 2 | os oito destinos | `CR:77`, `CR:88`, `CR:99`, `CR:112` textos exatos | ✅ |
| REEN-07 AC 3 | "Sai de", com parcelas e último mês | `CR:124` | ✅ |
| REEN-07 AC 4 | "Fica…", com o motivo | `CR:133` | ✅ |
| REEN-07 AC 5 | "Atualizar <mês>" | `CR:65` | ✅ |
| REEN-07 AC 6 | "Nada mudou…", desabilitado | `CR:151` | ✅ |
| REEN-07 AC 7 | "<mês> atualizado" e as três contagens | `src/components/importacao/dialogo-importacao.test.tsx:415` | ✅ |

**Total**: 39 ACs; 35 ✅, 2 com defeito (REEN-03 AC 5, REEN-06 AC 2), 2 com lacuna de teste (REEN-05
AC 1 e 2, no caso do fixo).

### Edge cases

- [x] Banco com lançamentos e sem importação: `PV:79` `IMPORTACAO_BANCO_NAO_VAZIO`
- [x] Ocorrência não materializada: `GR:241`, resumo e mês iguais
- [x] "Tipo" desconhecido: `PR:653`, `GR:555`. O diálogo leva ao passo 2 pelo caminho comum aos dois
      tipos de prévia; não há teste de tela com prévia de reenvio pendente
- [ ] Linhas em outra ordem: `PR:625` passa, mas seus fixos têm nomes diferentes. Com homônimos,
      altera (**F2**)

---

## Defeitos de comportamento

### F1 (Blocker): tirar uma compra `1/N` derruba o reenvio inteiro

- **Onde**: `src/application/importacao/gravar-reenvio/handler.ts:73` chama `excluirParcelas`, que grava
  o total em `src/infrastructure/db/repositories/compra.repository.ts:245`.
- **Causa**: sem parcela paga e sem amortizado, o total novo é 0. O `CHECK`
  `compra_parcelada_parcela_min_um_centavo` (`drizzle/0000_init.sql:32`, `src/infrastructure/db/schema.ts:170`)
  exige `qtd_parcelas <= valor_total_centavos`. O fake não tem o `CHECK`, e o teste em Postgres só tira
  uma compra `2/5`, que tem amortizado.
- **Reproduzir**: importar outubro (com ou sem novembro) e reenviar outubro sem a linha `Fone 1/3`.
  Resultado: `ERRO_INESPERADO`, nada gravado. O mesmo vale para renomear, trocar o meio ou corrigir o
  `n/t` de qualquer compra que começou no mês. A conferência mostra a mudança normalmente; o erro só vem
  ao gravar.
- **Já existe em produção**: "excluir desta em diante" a partir da parcela 1 (fatia `excluir-compra`,
  na `main`) falha igual. Provado em Postgres com `excluirCompraDestaParcela` na 1/4.
- **Pronto quando**: há teste em Postgres da retirada de `1/N` nas duas portas (reenvio e exclusão).

### F2 (Major): fixos ou entradas fixas homônimos quebram a idempotência

- **Onde**: `src/domain/importacao/planejar-reenvio.ts:253` usa `reconhecerRecorrencias` numa passada só,
  sem olhar o valor. A ordem dos gravados é início e `id` (`src/application/importacao/carregar-estado.ts:19`),
  e o `id` é UUID aleatório. Compras e avulsos têm a passada de valor igual; os fixos não.
- **Reproduzir**: dois "Academia" no Débito, de R$ 120,00 e R$ 130,00; importar e reenviar o mesmo arquivo.
  Em 12 bancos novos, 7 reenvios alteraram 2 fixos cada.
- **Consequências**: viola REEN-06 AC 2 e o edge case da ordem; no último mês, as vigências dos dois se
  invertem. Pior: com o de 1000 pago e só a linha de 2000 na aba, o plano muda o **pago** para 2000 e tira
  o de 2000, em vez de manter o pago e reconhecer o outro (provado no plano).
- **Mesma raiz, menor**: um fixo cancelado por reenvio ganha de um ativo feito à mão de mesmo nome e meio;
  a linha reativa o cancelado e o mês fica com os dois (provado no plano).
- **Pronto quando**: o plano reconhece primeiro valor igual, e o ativo antes do cancelado.

### F3 (Major, lacuna da spec; decisão do dono): célula de valor ilegível tira compra e gasto

- **Onde**: `src/domain/importacao/resolver-linhas.ts:172` só devolve ao plano as não lidas de Fixos e de
  entrada fixa. Compra, gasto e entrada avulsa com valor vazio, zero ou parcela malformada somem.
- **Reproduzir**: reenviar outubro com o valor de `Óculos 2/5` vazio. A linha está na aba, mas as quatro
  parcelas (outubro a janeiro) são canceladas, provado em Postgres.
- **Leitura da spec**: REEN-02 AC 7 protege só o fixo; REEN-03 AC 5 e REEN-04 AC 5 dizem "nenhuma linha",
  sem falar da ilegível. A conferência mostra o item em "Linhas não lidas" e em "Sai de", então há aviso.
- **Sugestão**: manter o item reconhecido pela linha ilegível, como nos fixos.

### Menores, provados

- **F5**: compra com a parcela de M não paga e a seguinte **paga**: sai de M, e quando a linha volta nasce
  outra compra inteira; novembro fica com duas parcelas 3 de "Óculos". REEN-03 AC 3 permite pela letra.
- **F6**: categoria arquivada no Jano é reativada por um reenvio que mude qualquer outra coisa, porque
  `planejarCategorias` lê também a tabela e as linhas sem mudança (`planejar-reenvio.ts:421`). A
  conferência não avisa, e o Out of Scope diz que a categoria da planilha só vale para linha nova.

### Por leitura, não provado

- `MovimentoRepository.cancelar` não exige `pago_em IS NULL`. Um gasto marcado como pago entre o cálculo
  do plano e a retirada, na mesma transação, seria cancelado. Janela de milissegundos.

### Verificado e correto

Compra excluída no Jano de novembro em diante não volta nem impede a troca de valor em outubro; valor
confirmado à mão em novembro sobrevive; fixo pago e encerrado no último mês recebe valor novo sem erro. O
layout só lê `importacao`, então o app não depende da migration `0005`; até ela rodar, uma importação falha
com rollback.

---

## Sensor de discriminação

35 mutações, uma por vez, em `git worktree` separado, com banco próprio.

| # | Alvo | Falha injetada | Resultado |
| --- | --- | --- | --- |
| M01 | `planejar-reenvio.ts` | pago deixa de proteger | ✅ morto |
| M02 | `planejar-reenvio.ts` | sempre encerra, mesmo com mês seguinte | ✅ morto |
| M03 | `planejar-reenvio.ts` | primeira passada de compras sem exigir valor igual | ✅ morto |
| M04 | `planejar-reenvio.ts` | compra seguinte aceita duas linhas | ✅ morto |
| M05 | `planejar-reenvio.ts` | tolerância `<=` vira `<` | ✅ morto |
| M06 | `planejar-reenvio.ts` | amortizado com `n` em vez de `n − 1` | ✅ morto |
| M07 | `reconhecer-avulsos.ts` | valor novo atinge o feito à mão | ✅ morto |
| M08 | `gravar-reenvio/handler.ts` | reajuste não grava a ocorrência paga | ✅ morto |
| M09 | `gravar-reenvio/handler.ts` | chave de origem sem o instante | ✅ morto |
| M10 | `gravar-reenvio/handler.ts` | fixo novo sem fim | ✅ morto |
| M11 | `carregar-estado-do-reenvio.ts:43` | cancelada conta em fixo encerrado | ❌ vivo, sem efeito alcançável: encerrar apaga as não pagas, inclusive a cancelada |
| M12 | `carregar-estado-do-reenvio.ts` | valor da vigência, não da ocorrência | ✅ morto |
| M13 | `prever-importacao/handler.ts` | sempre há mês seguinte | ✅ morto |
| M14 | `reprecificar-parcelas.ts` | altera as seguintes também | ✅ morto |
| M15 | `gravacao.ts` | não marca a origem das compras | ✅ morto |
| M16 | `gravacao.ts` | não marca a origem dos fixos | ✅ morto |
| M17 | `gravar-reenvio/handler.ts` | não materializa antes | ✅ morto |
| M18 | `planejar-reenvio.ts` | `mudancas` ignora o que sai | ✅ morto |
| M19 | `planejar-reenvio.ts` | cancelado sai outra vez | ✅ morto |
| M20 | `planejar-reenvio.ts` | exclusão a partir da parcela 1 | ✅ morto |
| M21 | `movimento.repository.ts` | cancela ocorrência paga | ✅ morto |
| M22 | `compra.repository.ts` | `comecamEm` aceita cancelada | ✅ morto |
| M23 | `compra.repository.ts` | sem conferir a conservação | ✅ morto |
| M24 | `transacao-da-importacao.ts` | sem a trava | ✅ morto |
| M25 | `app/actions/importacao.ts` | revalida só o mês | ✅ morto |
| M26 | `0005_origem_da_planilha.sql` | backfill sem o dia 1 | ✅ morto |
| M27 | `carregar-estado-do-reenvio.ts:54` | fixo pago carregado como não pago | ❌ **vivo → F4** |
| M28 | `carregar-estado-do-reenvio.ts` | procura a compra em M + 2 | ✅ morto |
| M29 | `0005_origem_da_planilha.sql` | backfill marca toda compra | ✅ morto |
| M30 | `importacao.repository.ts` | origem de avulso de qualquer mês | ✅ morto |
| M31 | `carregar-estado-do-reenvio.ts` | compra paga como não paga | ✅ morto |
| M32 | `carregar-estado-do-reenvio.ts` | avulso pago como não pago | ✅ morto |
| M33 | `carregar-estado-do-reenvio.ts` | cancelada como ativa | ✅ morto |
| M34 | `carregar-estado-do-reenvio.ts:56` | fixo à mão como de planilha | ❌ **vivo → F4** |
| M35 | `carregar-estado-do-reenvio.ts` | compra à mão como de planilha | ✅ morto |

**Profundidade**: P0. **Resultado do sensor**: 32 mortos, 3 vivos (1 sem efeito alcançável).

### F4 (Major, só teste): fixo pago e fixo feito à mão, da carga à gravação

Com M27 ou M34, no último mês importado, o reenvio encerraria um fixo pago ou apagaria um feito à mão, e a
suíte passaria. O código está certo hoje; falta em `GR` um teste de cada, com o fixo fora da planilha e o
mês sendo o último.

---

## Gate

| Parte | Resultado |
| --- | --- |
| `pnpm typecheck`, `pnpm lint` | ✅ |
| `pnpm test:unit` | ✅ 2345, cobertura dentro do limite. Na primeira rodada, junto com o resto e com carga 34 na máquina, 19 testes de tela estouraram 5 s; sozinha, passou inteira |
| Integração (3 bancos) | ✅ 458 (149 + 150 + 159) |
| `pnpm build` | ✅ |
| e2e `reenviar-planilha` e `importacao` | ✅ 3 |
| Testes de Node do site | ✅ 59 |

Nenhum teste apagado, pulado ou enfraquecido. Os trocados ("repetir outubro é recusado" virou "dezembro é
recusado"; a gravação simultânea agora termina em reenvio sem mudança) seguem REEN-01 AC 3 e REEN-06 AC 3, e
as notas em IMP-02 AC 5 e 7 são coerentes. AD-009: só nomes e valores sintéticos no diff.

**Não rodado aqui**: a suíte e2e inteira e `site/verificar-navegador.mjs` (o autor relatou verdes), e o
backfill sobre uma cópia dos dados de produção.

---

## Qualidade de código

| Princípio | Status |
| --- | --- |
| Mínimo, cirúrgico, no padrão do projeto | ✅ |
| `AGENTS.md`: centavos, competência, domínio puro, sessão e Zod nas actions | ✅ |
| Fake fiel ao banco | ❌ não reproduz o `CHECK` do total (F1) |
| Valor asserido igual ao da spec | ✅ |

---

## Ordem de correção

1. **F1**, com teste em Postgres para reenvio e para `excluir-compra`.
2. **F2**.
3. **F4** (teste).
4. **F3**, depois da decisão do dono.
5. **F5** e **F6**, a critério do dono.

`spec.md` não foi alterado: REEN-02, REEN-03, REEN-05 e REEN-06 precisam de correção; REEN-01, REEN-04 e
REEN-07 estão verificados.
