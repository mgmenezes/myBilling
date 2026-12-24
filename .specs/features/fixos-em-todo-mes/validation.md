# Fixos só em Todo mês — Validação

## Validation: fixos-em-todo-mes — **PASS** ✅

**Data**: 2026-12-24, rodada 2
**Spec**: `.specs/features/fixos-em-todo-mes/spec.md`
**Intervalo do diff**: `2565f17..6010242` (5 commits). Desde a rodada 1: `b51e074..6010242` (1 commit)
**Verifier**: subagente independente (autor ≠ verificador)

Os 31 critérios de aceite e os 4 edge cases têm teste que distingue o resultado que a spec define. As cinco lacunas da
rodada 1 (G1 a G5) fecharam, e conferi cada uma com a falha que a tinha aberto: todas morrem agora. Das 100 falhas
injetadas, 98 morreram. As duas que sobraram não tocam critério de aceite: uma é equivalente (M26, de novo) e a outra
é sobre uma premissa nova da spec, num comportamento que a fatia não mudou (O1). Os gates passam.

É um PASS com sete observações. Nenhuma bloqueia; a O1 é a única que eu fecharia antes de dar a fatia por encerrada, e
custa um teste de dez linhas.

---

## Observações, por gravidade

### O1 (baixa, teste): a premissa "Investimento" só tem prova pela metade

A premissa nova diz que o investimento avulso fica no bloco "Entradas avulsas", com "a receber". O app faz isso
(`src/components/tabela-lancamentos.tsx:210` e `:211`: despesa de um lado, o resto do outro). Nenhum teste afirma.
Mandar o investimento avulso para os blocos de gasto, com "a pagar" (T14), passa nos 2.611 testes unitários e de
componente, e nenhum e2e tem investimento no mês.

O que tem prova: o investimento recorrente em "Entradas fixas" (`src/application/mes/separar-todo-mes.test.ts:111`), o
total próprio no topo (`src/application/mes/separar-todo-mes.test.ts:164`,
`src/components/filtros-de-lancamentos.test.tsx:288`) e o selo "Pago" dele (`src/components/tabela-lancamentos.test.tsx:376`).

Não bloqueia porque não é critério de aceite, a premissa está marcada como decisão do autor ainda sem confirmação do
dono, e o lugar do investimento já era esse antes da fatia (em `2565f17`, as mesmas duas linhas). A fatia só trocou o
nome do bloco e a palavra.

**Correção sugerida**: em `src/components/tabela-lancamentos.test.tsx`, junto do teste de `:323`, um investimento avulso
não pago e a asserção `within(região "Entradas avulsas").getByText("1 · R$ 10,00 · 1 a receber")`, com "Gastos do Mês"
sem a linha dele.

### O2 (informativa): a linha que revalida Todo mês não muda nada no navegador

Tirar `revalidatePath("/[competencia]/fixos", "page")` de `src/app/actions/pagamentos.ts:65` ou `:106` morre no teste
de integração (`src/app/actions/pagamentos.integration.test.ts:122`, `:133` e `:160`), que confere a lista de chamadas.
No navegador, a mesma falha passa (E04 e E12): `e2e/todo-mes-colunas.spec.ts:519` e `:726` continuam verdes, porque
qualquer `revalidatePath` na action já faz o Next reler a página aberta. Medi isso no servidor de desenvolvimento, e
não num build de produção.

O critério (FTM-03, AC 6) está provado pelo e2e: sem revalidação nenhuma (E15), `:519` e `:726` falham. O teste de
integração prova a chamada, e não o efeito. Vale como registro da intenção; não é ele que sustenta o critério.

### O3 (baixa, teste): o mês do link "Fixos" só é provado de ponta a ponta

Em `src/components/tabela-lancamentos.test.tsx`, o teste do link "Fixos" (`:402`) roda com o mês aberto igual ao
corrente. Fazer o link levar ao mês corrente (A08) passa nos 81 testes do arquivo. O link "Entradas fixas" tem os dois
meses diferentes e mata a falha equivalente (T15, `:437`). No navegador a falha morre: `e2e/todo-mes-colunas.spec.ts:680`
recebe `/2026-12/fixos#secao-saidas` no lugar de `/2026-03/…` (E08).

**Correção sugerida**: no teste de `:441`, que já usa `2027-01`, conferir também o `href` de "Fixos".

### O4 (baixa, spec): a rastreabilidade de FTM-04 cita um teste que não existe

A linha de FTM-04 diz que `pagamentos.integration.test.ts` prova "zero, id vazio e falta de sessão recusados sem
revalidar". O id vazio é testado em `alternarPagamento` (`src/app/actions/pagamentos.integration.test.ts:146`), e não em
`confirmarValorDaOcorrencia`, que nem tem essa checagem (`src/app/actions/pagamentos.ts:87` a `:103`). Não medi o que o
acerto faz com id vazio.

**Correção sugerida**: tirar "id vazio" da frase, ou escrever o teste.

### O5 (sem efeito): M26 sobrevive de novo

Oferecer o acerto conferindo só a previsão, e não a ocorrência (`src/components/detalhe-do-fixo.tsx:87`), passa em
toda a suíte unitária. É equivalente: sem ocorrência a previsão é sempre nula
(`src/domain/recorrencia/fixos-do-mes.ts:63` a `:70`, provado em `src/domain/recorrencia/fixos-do-mes.test.ts:192`), e a
página não monta o outro estado. FTM-04, AC 5 está provado com o item que existe de verdade
(`src/components/detalhe-do-fixo.test.tsx:319`, `e2e/todo-mes-colunas.spec.ts:744`).

### O6 (informativa): no e2e da âncora, a metade "Entradas fixas" não distingue

`e2e/todo-mes-colunas.spec.ts:687` espera o título "Entradas fixas" na janela, mas ele é o primeiro da tela e estaria
lá sem âncora nenhuma. Quem prova a âncora das entradas é o par `src/components/tabela-de-fixos.test.tsx:222` (o `id`)
e `src/components/tabela-lancamentos.test.tsx:437` (o `href`), com o mecanismo provado em "Saídas fixas" (`:676` fora
da janela sem âncora, `:681` inteiro na janela depois do clique).

### O7 (cosmética): o commit `6010242` é `test(...)` e leva código de produção

Ele extrai `src/application/recorrencias/fixo-vencido.ts` e `src/components/secoes-de-todo-mes.ts` e muda três
componentes. `check_commit.py` aceita a mensagem. Fora da fatia: `src/app/actions/pagamentos.ts` não valida o payload
com Zod, como o `AGENTS.md` pede; já era assim antes de `2565f17`.

---

## O que mudou em relação à rodada 1

| Rodada 1 | O que o autor fez | Conferido como | Situação |
| --- | --- | --- | --- |
| G1: nada provava a seção (FTM-02, AC 3; M34) | Âncora em constante partilhada (`src/components/secoes-de-todo-mes.ts:8` e `:9`), teste do `id` e e2e em 390 × 844 com dez entradas acima | M34 de novo morre no componente (A01, `src/components/tabela-de-fixos.test.tsx:221`) e no navegador (E07, `e2e/todo-mes-colunas.spec.ts:681`, "viewport ratio 0") | ✅ Fechada |
| G2: "Vencido" sem prova no mês futuro | Regra em função pura, com seis testes; o e2e olha o mês seguinte | `<` por `!==` morre na função (V02, `src/application/recorrencias/fixo-vencido.test.ts:21`) e na página (E02, `e2e/todo-mes-colunas.spec.ts:646`, 5 "Vencido" no lugar de 0) | ✅ Fechada |
| G3: os dois resumos com números iguais (M32) | Teste com 3 fixos de R$ 39,00 e 1 entrada de R$ 900,00 | M32 de novo morre (T01, `src/components/tabela-lancamentos.test.tsx:471`); o inverso também (T02, `:473`) | ✅ Fechada |
| G4: linha de resumo sem medida com toque em tela larga | Asserção em 1.920 px com toque | 44 px só abaixo de 768 px morre (E09, `e2e/lancamentos-densos.spec.ts:427`, 33,5 px) | ✅ Fechada |
| G5: "Ainda não pago" não era clicado | Clique e conferência com linhas e resumo | `e2e/todo-mes-colunas.spec.ts:591` a `:598`: indicador 15500, "2 lançamentos com 2 filtros. Total R$ 155,00", resumo "2 · R$ 155,00 · 2 a pagar", zero linhas | ✅ Fechada |
| S1: a linha mostra a previsão? (FTM-04, AC 2) | Critério reescrito e premissa nova | A redação bate com `e2e/todo-mes-colunas.spec.ts:726` (painel) e `:727` (linha, texto exato) | ✅ Resolvida |
| S2: N conta linhas ou ocorrências? (FTM-03, AC 5) | Critério reescrito e premissa nova | A redação bate com `e2e/todo-mes-colunas.spec.ts:401` (4 em Todo mês) e `:358` (3 em Lançamentos), no mesmo mês | ✅ Resolvida |
| S3: onde fica o investimento | Premissa nova | Bate com o app; os testes afirmam só metade (O1) | ⚠️ Resolvida na spec, com O1 |
| S4: "na seção" não dizia o que se observa (FTM-02, AC 3) | Critério reescrito: o título dentro da janela | A redação é o que `e2e/todo-mes-colunas.spec.ts:681` mede | ✅ Resolvida |
| M26 sobrevivente | Nada | Sobrevive de novo, equivalente (O5) | ⚪ Igual |
| "Não sei dizer" se tirar a revalidação de Todo mês quebraria | Teste de integração das duas actions | Medido: morre na integração, passa no navegador (O2) | ✅ Respondida |

**As três premissas novas, contra o app e os testes**

| Premissa | O app faz? | Os testes afirmam? |
| --- | --- | --- |
| A previsão depois do acerto se lê no painel; a linha mostra só "confirmado" e o valor novo | Sim | Sim: `e2e/todo-mes-colunas.spec.ts:727` exige a célula como `confirmado R$ 55,00`, sem mais nada, e `:726` o painel com "confirmado · previa R$ 50,00"; `src/components/detalhe-do-fixo.test.tsx:128` |
| "Saídas fixas" conta as linhas, inclusive o fixo que só começa depois; "Fixos" de Lançamentos conta as ocorrências | Sim | Sim: `src/components/tabela-de-fixos.test.tsx:230` (4 linhas, uma sem ocorrência), `e2e/todo-mes-colunas.spec.ts:401` e `:358`; contar só as linhas com ocorrência morre (F08) |
| Investimento junto das entradas: avulso em "Entradas avulsas", recorrente em "Entradas fixas", com "a receber"; total próprio no topo | Sim | Em parte: o recorrente e o topo, sim; o avulso, não (O1) |

---

## Critérios de aceite

`tabela.test` é `src/components/tabela-lancamentos.test.tsx`, `separar.test` é
`src/application/mes/separar-todo-mes.test.ts`, `fixos.test` é `src/components/tabela-de-fixos.test.tsx`, `detalhe.test`
é `src/components/detalhe-do-fixo.test.tsx`, `dominio.test` é `src/domain/recorrencia/fixos-do-mes.test.ts`,
`vencido.test` é `src/application/recorrencias/fixo-vencido.test.ts`, `pagamentos.int` é
`src/app/actions/pagamentos.integration.test.ts`, `todo-mes.e2e` é `e2e/todo-mes-colunas.spec.ts` e `celular.e2e` é
`e2e/lancamentos-no-celular.spec.ts`.

### FTM-01: Lançamentos sem as linhas de Todo mês

| AC | Resultado definido na spec | `arquivo:linha` e asserção | Resultado |
| --- | --- | --- | --- |
| 1 | Só linha do que não é ocorrência de fixo nem de entrada fixa | `src/application/mes/separar-todo-mes.test.ts:50` `["avulso", "parcela", "pix"]`; `src/components/tabela-lancamentos.test.tsx:226` a `:232`, seis linhas; sem "⋯", "Editar" nem "Excluir" `:1047` a `:1049`; `src/components/itens-editaveis.test.ts:102`; `e2e/excluir-compra.spec.ts:218`, `e2e/editar-lancamentos.spec.ts:303` | ✅ |
| 2 | Sem o bloco "Fixos" | tabela.test `:238` e `:239`; `e2e/editar-lancamentos.spec.ts:305` | ✅ |
| 3 | "Entradas avulsas" quando há alguma, antes do Cartão | tabela.test `:238`, ordem exata; `e2e/lancamento-avulso.spec.ts:254` | ✅ |
| 4 | Sem entrada avulsa, com ou sem filtro, o bloco não aparece | tabela.test `:245` e `:246` sem filtro, `:268` e `:270` com filtro; `e2e/lancamento-avulso.spec.ts:237` e `:238` | ✅ |
| 5 | Sem filtro, Cartão e Gastos do Mês, inclusive vazios | tabela.test `:252` a `:256`; `e2e/lancamento-avulso.spec.ts:242`; celular.e2e `:718` | ✅ |
| 6 | "a receber" nas entradas, "a pagar" nos gastos | tabela.test `:346` "2 · R$ 1,10 · 1 a receber", `:347`, `:349`, `:351`; `e2e/lancamento-avulso.spec.ts:256` | ✅ |
| 7 | "Recebido" na receita paga; "Pago" nos demais | tabela.test `:373` a `:376`; `e2e/editar-valores.spec.ts:144` | ✅ |
| 8 | Mês sem nada, nem de Todo mês: o convite | tabela.test `:771` e `:1348` com lista vazia; o contrário, mês só com fixos sem o convite, `:532` | ✅ |

### FTM-02: resumo de Todo mês em Lançamentos

| AC | Resultado definido na spec | `arquivo:linha` e asserção | Resultado |
| --- | --- | --- | --- |
| 1 | "Fixos", "N · R$ total · K a pagar", acima dos blocos | separar.test `:66` `{ quantidade: 3, total: 111, emAberto: 2 }`; tabela.test `:400` "3 · R$ 1,11 · 2 a pagar", `:471` "3 · R$ 39,00 · 2 a pagar" ao lado de outro grupo, `:480` a `:489` antes dos blocos; todo-mes.e2e `:358` | ✅ |
| 2 | "Entradas fixas", "N · R$ total · K a receber" | separar.test `:103`; tabela.test `:436` "2 · R$ 110,00 · 1 a receber", `:473` "1 · R$ 900,00 · 1 a receber"; todo-mes.e2e `:359`; `e2e/recorrencias.spec.ts:337` | ✅ |
| 3 | Abre Todo mês do mesmo mês com o título da seção dentro da janela, mesmo abaixo da primeira tela | O link: tabela.test `:402` `/2026-03/fixos#secao-saidas`, `:437` `/2027-01/fixos#secao-entradas`. A âncora: fixos.test `:221` e `:222`. Na tela, em 390 × 844: todo-mes.e2e `:676` "Saídas fixas" fora da janela sem âncora, `:680` o endereço, `:681` `toBeInViewport({ ratio: 1 })`, `:686` a `:688` para as entradas | ✅ Fechou G1; ver O3 e O6 |
| 4 | Com busca ou filtro, conta só o que corresponde | tabela.test `:502`; todo-mes.e2e `:570`, `:597` e `:602`; celular.e2e `:729` | ✅ |
| 5 | Grupo sem ocorrência correspondente não tem linha | separar.test `:81` e `:116` nulo; tabela.test `:509`; todo-mes.e2e `:571` e `:584`; celular.e2e `:723` | ✅ |
| 6 | O topo conta tudo, inclusive o resumido; soma igual à do indicador | todo-mes.e2e `:362` "4 lançamentos…" com zero linhas (`:365`); Despesas `:564` 20500 e `:569` "Total R$ 205,00"; Receitas `:577` e `:580`; "Ainda não pago" `:591` 15500 e `:596` "Total R$ 155,00" | ✅ Fechou G5 |
| 7 | Mais de uma natureza: um total para cada, sem somar | separar.test `:130` e `:164`; `src/components/filtros-de-lancamentos.test.tsx:273` a `:275`; todo-mes.e2e `:362` | ✅ |
| 8 | Uma natureza só: "Total R$ X" | separar.test `:137`, `:143`, `:147`; `src/components/filtros-de-lancamentos.test.tsx:260`; todo-mes.e2e `:569` e `:580` | ✅ |
| 9 | Nada corresponde, nem linha nem ocorrência: mensagem de nenhum resultado | celular.e2e `:733` a `:735`; o contrário, só o fixo corresponde e não há mensagem, `:730` e todo-mes.e2e `:586` | ✅ |
| 10 | Toque ou menos de 768 px: 44 px de altura, sem rolagem em 360 px | celular.e2e `:600` e `:608` em 360 e 390 px, `:633` com toque em 390 px; com toque em 1.920 px, `e2e/lancamentos-densos.spec.ts:427` | ✅ Fechou G4 |

### FTM-03: marcar pago em Todo mês

| AC | Resultado definido na spec | `arquivo:linha` e asserção | Resultado |
| --- | --- | --- | --- |
| 1 | Selo "Previsto", "Pago" na saída, "Recebido" na receita | `src/domain/recorrencia/fixos-do-mes.test.ts:427`; fixos.test `:321` "Previsto, Fixo B", `:331`, `:332`, `:338`; todo-mes.e2e `:509`, `:511`, `:531` | ✅ |
| 2 | O selo grava ou desfaz o pagamento da ocorrência do mês, sem abrir o painel | dominio.test `:417`, id da ocorrência de março; fixos.test `:355` `("mov-b", true)`, `:356`, `:364` `("mov-b", false)`; `src/components/todo-mes.test.tsx:482` a `:484`; no banco, pagamentos.int `:121` e `:132`; todo-mes.e2e `:521`, `:527`, `:547` | ✅ |
| 3 | Sem ocorrência, sem selo | dominio.test `:433`; fixos.test `:395` a `:397`; todo-mes.e2e `:513` e `:514`; `e2e/recorrencias.spec.ts:166` | ✅ |
| 4 | "Vencido" junto do nome, no não pago de mês anterior ao corrente | A regra: vencido.test `:13` passado, `:17` corrente, `:21` futuro, `:25` e `:26` virada do ano, `:30` pago, `:34` sem ocorrência. A linha: fixos.test `:403` dentro do botão do nome, `:404`. A página: todo-mes.e2e `:617` mês passado, `:623` pago e sem ocorrência, `:628` depois de pagar, `:637` mês corrente, `:646` mês seguinte | ✅ Fechou G2 |
| 5 | "N · R$ total · K a pagar" e "… a receber"; o fixo sem ocorrência conta em N, e não no total nem em K | dominio.test `:444` a `:446` (3 linhas, 1 a pagar, uma sem ocorrência), `:385` total zero sem ocorrência, `:466`; fixos.test `:230` a `:232`; todo-mes.e2e `:401` "4 · R$ 185,00 · 2 a pagar" e `:402` | ✅ |
| 6 | Todo mês, Lançamentos e Visão geral acompanham, sem recarregar | todo-mes.e2e `:519` na seção, `:536` a `:539` em Lançamentos, `:542` "Ainda não pago" com 50,00 a menos; pagamentos.int `:122` e `:133`, as três rotas | ✅ Ver O2 |
| 7 | Selo com 44 × 44 no toque ou abaixo de 768 px; linha cabe em 360 px | todo-mes.e2e `:1060` sem rolagem em 360 px, `:1062` com os selos em `:996` a `:998` medidos em `:1010` e `:1011`, selo na faixa de baixo `:1125`; com toque em 1.280 px, `:1184` | ✅ |

### FTM-04: acertar o valor do mês em Todo mês

| AC | Resultado definido na spec | `arquivo:linha` e asserção | Resultado |
| --- | --- | --- | --- |
| 1 | Com ocorrência e previsão, "Acertar o valor de {mês}" no painel | detalhe.test `:312`; sem previsão, não oferece, `:325`; todo-mes.e2e `:698` a `:704` | ✅ |
| 2 | Grava só na ocorrência do mês; a linha com o valor novo e "confirmado"; o painel com o valor novo, "confirmado · previa" e a previsão de antes | detalhe.test `:357` `("mov-a", 19240)`, `:128`; `src/components/painel-do-fixo.test.tsx:643`; no banco, pagamentos.int `:159` `{ pago: false, valor: 10550, previsto: 10000 }`; todo-mes.e2e `:726` painel "confirmado · previa R$ 50,00", `:727` linha `confirmado R$ 55,00`, `:729` total R$ 190,00 | ✅ A redação nova bate |
| 3 | Os outros meses e as vigências ficam como estavam | pagamentos.int `:167` e `:169`; todo-mes.e2e `:736` uma vigência de 5000, `:738` abril em R$ 50,00 | ✅ |
| 4 | Valor que não é maior que zero: erro, campo aberto, nada gravado | detalhe.test `:383` a `:385` com "0", vazio e "abc"; pagamentos.int `:175` a `:177`; todo-mes.e2e `:719` a `:721` | ✅ |
| 5 | Sem ocorrência, não oferece | detalhe.test `:319`; todo-mes.e2e `:744` | ✅ Ver O5 |
| 6 | Escape ou "Cancelar" fecham só o campo | detalhe.test `:409` a `:412`, `:421`; `src/components/painel-do-fixo.test.tsx:657`; todo-mes.e2e `:706` a `:713` | ✅ |

### Edge cases

| Caso | Evidência | Resultado |
| --- | --- | --- |
| Filtro que só acha ocorrências de Todo mês: só os resumos, sem blocos e sem "nenhum resultado" | tabela.test `:522` a `:524`; todo-mes.e2e `:581` a `:586`; celular.e2e `:728` a `:730` | ✅ |
| Mês só com fixos, sem filtro: resumos, os dois blocos vazios, sem o convite | tabela.test `:530` a `:532` | ✅ |
| Fixo encerrado com ocorrência paga tem o selo | todo-mes.e2e `:511` e `:512` (Fixo C, encerrado e pago); `src/domain/recorrencia/fixos-do-mes.test.ts:217` | ✅ |
| Cookie com "FIXOS" é ignorado sem erro | tabela.test `:536` a `:546`; `src/lib/blocos-recolhidos.test.ts:24` | ✅ |

**Situação**: 31 de 31 critérios com teste que distingue o resultado da spec, e os 4 edge cases. Nenhuma lacuna de
precisão em aberto: as quatro da rodada 1 viraram redação nova ou premissa.

---

## Sensor de discriminação: 100 falhas, 98 mortas

Uma por vez, numa cópia descartável (`git worktree` no scratchpad, em `6010242`, com `pnpm install --offline`), já
removida. Antes de injetar, os 333 testes dos doze arquivos usados passaram na cópia limpa, e o e2e de "Vencido"
também. As falhas de página, de CSS e de revalidação rodaram com Playwright na cópia, uma execução por vez, sem nada
rodando no worktree real.

O `git status --porcelain` do worktree real no fim é o do começo: ` M next-env.d.ts`, que o `next` regenera, e
`?? .specs/features/fixos-em-todo-mes/validation.md`.

**Sobreviventes**: X02 (M26 de novo, equivalente, O5) e T14 (investimento avulso, O1).
**Os três da rodada 1**: M32 morreu (T01), M34 morreu (A01 e E07), M26 sobreviveu.

### Âncora das seções (FTM-02, AC 3)

| # | Arquivo:linha | Falha injetada | Resultado |
| --- | --- | --- | --- |
| A01 | `src/components/tabela-de-fixos.tsx:210` e `:214` | M34 de novo: o `id` do título muda de nome | ✅ fixos.test `:221`; no navegador (E07), todo-mes.e2e `:681` |
| A02 | `src/components/tabela-de-fixos.tsx:214` | O título perde o `id` | ✅ fixos.test `:221` e mais oito |
| A03 | `src/components/tabela-de-fixos.tsx:146` e `:160` | As âncoras trocadas entre as seções | ✅ fixos.test `:221` |
| A04 | `src/components/tabela-lancamentos.tsx:236` | M10 de novo: "Fixos" leva à âncora das entradas | ✅ tabela.test `:402`, `:485` |
| A05 | `src/components/tabela-lancamentos.tsx:236` | "Fixos" sem âncora | ✅ tabela.test `:402`, `:485` |
| A06 | `src/components/tabela-lancamentos.tsx:228` | "Entradas fixas" sem âncora | ✅ tabela.test `:437`, `:485` |
| A07 | `src/components/secoes-de-todo-mes.ts:9` | A constante muda de valor (link e título juntos) | ✅ fixos.test `:221`, tabela.test `:402` |
| A08 | `src/components/tabela-lancamentos.tsx:236` | M14 em "Fixos": o link leva ao mês corrente | ✅ só no navegador (E08), todo-mes.e2e `:680`; passa nos testes de componente (O3) |
| T15 | `src/components/tabela-lancamentos.tsx:228` | O mesmo em "Entradas fixas" | ✅ tabela.test `:437` |

### "Vencido" (FTM-03, AC 4)

| # | Arquivo:linha | Falha injetada | Resultado |
| --- | --- | --- | --- |
| V01 | `src/application/recorrencias/fixo-vencido.ts:16` | `<` vira `<=`: vence no mês corrente | ✅ vencido.test `:17` |
| V02 | `src/application/recorrencias/fixo-vencido.ts:16` | `<` vira `!==`: vence no futuro (G2) | ✅ vencido.test `:21`, `:26` |
| V03 | `src/application/recorrencias/fixo-vencido.ts:16` | `<` vira `>` | ✅ vencido.test `:13`, `:21`, `:25` |
| V04 | `src/application/recorrencias/fixo-vencido.ts:16` | O pago também vence | ✅ vencido.test `:30` |
| V05 | `src/application/recorrencias/fixo-vencido.ts:16` | O fixo sem ocorrência vence | ✅ vencido.test `:34` |
| V06 | `src/application/recorrencias/fixo-vencido.ts:16` | Nunca vence | ✅ vencido.test `:13`, `:25` |
| V07 | `src/application/recorrencias/fixo-vencido.ts:16` | Compara o mês sem o ano | ✅ vencido.test `:25` |
| E01 | `src/app/(app)/[competencia]/fixos/page.tsx:151` | Os dois meses trocados na chamada | ✅ todo-mes.e2e `:619` |
| E02 | `src/app/(app)/[competencia]/fixos/page.tsx:151` | G2 na página: `!==`, sem passar pela função | ✅ todo-mes.e2e `:646` |
| E03 | `src/app/(app)/[competencia]/fixos/page.tsx:83` | O mês corrente é o aberto: nunca vence | ✅ todo-mes.e2e `:619` |
| F05 | `src/components/tabela-de-fixos.tsx:312` | M21 de novo: "Vencido" em todo não pago | ✅ fixos.test `:404` |
| F06 | `src/components/tabela-de-fixos.tsx:312` | M50 de novo: "Vencido" some | ✅ fixos.test `:403` |

### Revalidação e gravação (`src/app/actions/pagamentos.ts`)

| # | Arquivo:linha | Falha injetada | Resultado |
| --- | --- | --- | --- |
| R01 | `src/app/actions/pagamentos.ts:65` | Pagar não revalida Todo mês | ✅ pagamentos.int `:122`, `:133`; no navegador (E04) passa (O2) |
| R02 | `src/app/actions/pagamentos.ts:106` | Acertar não revalida Todo mês | ✅ pagamentos.int `:160`; no navegador (E12) passa (O2) |
| R03 | `src/app/actions/pagamentos.ts:65` | Revalida como `layout` | ✅ pagamentos.int `:122` |
| R04 | `src/app/actions/pagamentos.ts:101` a `:107` | Acertar revalida mesmo com o valor recusado | ✅ pagamentos.int `:177` |
| R05 | `src/app/actions/pagamentos.ts:49` | Desfazer grava a data de hoje | ✅ pagamentos.int `:132` |
| R06 | `src/app/actions/pagamentos.ts:66` | Pagar não revalida a Visão geral | ✅ pagamentos.int `:122` |
| R07 | `src/app/actions/pagamentos.ts:105` | Acertar não revalida Lançamentos | ✅ pagamentos.int `:160` |
| R08 | `src/app/actions/pagamentos.ts:38` e `:92` | As duas actions seguem sem sessão | ✅ pagamentos.int `:141`, `:185` |
| R09 | `src/app/actions/pagamentos.ts:65` | Rota de Todo mês errada (`/fixos`) | ✅ pagamentos.int `:122` |
| R10 | `src/app/actions/pagamentos.ts:99` | O acerto grava em dobro | ✅ pagamentos.int `:158` |
| R11 | `src/app/actions/pagamentos.ts:64` | Pagar não revalida nada; só desfazer revalida | ✅ pagamentos.int `:122` |
| E15 | `src/app/actions/pagamentos.ts:64` a `:66` e `:105` a `:107` | Nenhuma das duas revalida tela nenhuma | ✅ todo-mes.e2e `:519` e `:726` |

### `separarTodoMes` e `totaisDoTopo`

| # | Arquivo:linha | Falha injetada | Resultado |
| --- | --- | --- | --- |
| S01 | `src/application/mes/separar-todo-mes.ts:55` | M01 de novo: as ocorrências de fixo continuam nas linhas | ✅ separar.test `:50`, tabela.test `:227` |
| S02 | `src/application/mes/separar-todo-mes.ts:47` | M07 de novo: conta as pagas como em aberto | ✅ separar.test `:66`, `:77`, `:90` |
| S03 | `src/application/mes/separar-todo-mes.ts:56` | M13 de novo: investimento fixo fora de "Entradas fixas" | ✅ separar.test `:111` |
| S04 | `src/application/mes/separar-todo-mes.ts:57` | M47 de novo: investimento fixo entra em "Fixos" | ✅ separar.test `:112` |
| S05 | `src/application/mes/separar-todo-mes.ts:88` | M09 de novo: com uma natureza só, o total leva o nome dela | ✅ separar.test `:137`, `:143`, `:147` |
| S06 | `src/application/mes/separar-todo-mes.ts:88` | Com duas naturezas, o topo soma | ✅ separar.test `:130`, `:174` |
| S07 | `src/application/mes/separar-todo-mes.ts:41` | Grupo sem ocorrência devolve resumo zerado, e não nulo | ✅ separar.test `:54`, `:81`, `:116` |
| S08 | `src/application/mes/separar-todo-mes.ts:45` | A quantidade com um a menos | ✅ separar.test `:66`, `:103` |
| S09 | `src/application/mes/separar-todo-mes.ts:52` | A parcela entra no resumo | ✅ separar.test `:77` |
| S10 | `src/application/mes/separar-todo-mes.ts:46` | O total soma só as não pagas | ✅ separar.test `:66`, `:90`, `:103` |
| S11 | `src/application/mes/separar-todo-mes.ts:84` | "Gastos" do topo inclui o investimento | ✅ separar.test `:147`, `:164`, `:174` |

### Lançamentos: a tabela, o topo e a página

| # | Arquivo:linha | Falha injetada | Resultado |
| --- | --- | --- | --- |
| T01 | `src/components/tabela-lancamentos.tsx:234` | M32 de novo: "Fixos" mostra o resumo das entradas | ✅ tabela.test `:471` |
| T02 | `src/components/tabela-lancamentos.tsx:226` | "Entradas fixas" mostra o resumo dos fixos | ✅ tabela.test `:473` |
| T03 | `src/components/tabela-lancamentos.tsx:227` | M11 de novo: "Entradas fixas" diz "a pagar" | ✅ tabela.test `:436`, `:473` |
| T04 | `src/components/tabela-lancamentos.tsx:235` | "Fixos" diz "a receber" | ✅ tabela.test `:400`, `:471` |
| T05 | `src/components/tabela-lancamentos.tsx:241` | M02 de novo: "Entradas avulsas" aparece vazio | ✅ tabela.test `:245`, `:268` |
| T06 | `src/components/tabela-lancamentos.tsx:215` | M03 de novo: sem filtro, bloco de gasto vazio some | ✅ tabela.test `:252`, `:531` |
| T07 | `src/components/tabela-lancamentos.tsx:215` | M46 de novo: com filtro, bloco de gasto vazio aparece | ✅ tabela.test `:268`, `:523` |
| T08 | `src/components/tabela-lancamentos.tsx:197` | M12 de novo: mês só com fixos mostra o convite | ✅ tabela.test `:471`, `:530` |
| T09 | `src/components/tabela-lancamentos.tsx:342` | M33 de novo: o resumo mostra as pagas | ✅ tabela.test `:400`, `:471` |
| T10 | `src/components/tabela-lancamentos.tsx:535` | M04 de novo: receita paga diz "Pago" | ✅ tabela.test `:373` |
| T11 | `src/components/tabela-lancamentos.tsx:535` | M43 de novo: investimento pago diz "Recebido" | ✅ tabela.test `:376` |
| T12 | `src/components/tabela-lancamentos.tsx:247` | M05 de novo: "Entradas avulsas" diz "a pagar" | ✅ tabela.test `:346` |
| T13 | `src/components/tabela-lancamentos.tsx:342` | O resumo mostra o total em dobro | ✅ tabela.test `:400`, `:436`, `:471` |
| T14 | `src/components/tabela-lancamentos.tsx:210` e `:211` | O investimento avulso vai para os blocos de gasto, com "a pagar" | ❌ **Sobreviveu** à suíte unitária inteira (2.611); nenhum e2e tem investimento (O1) |
| T16 | `src/components/tabela-lancamentos.tsx:219` | Com busca ou filtro, os resumos somem | ✅ tabela.test `:502`, `:508`, `:522` |
| T17 | `src/components/tabela-lancamentos.tsx:211` | O investimento avulso some da lista | ✅ tabela.test `:376`, `:958` |
| T18 | `src/components/tabela-lancamentos.tsx:241` | M41 de novo: "Entradas avulsas" depois dos blocos de gasto | ✅ tabela.test `:238`, `:252` |
| T19 | `src/components/tabela-lancamentos.tsx:219` | M42 de novo: os resumos depois dos blocos | ✅ tabela.test `:489` |
| L05 | `src/components/itens-editaveis.ts:22` | M06 de novo: a ocorrência de fixo volta a ser editável pela lista | ✅ `src/components/itens-editaveis.test.ts:102` |
| L06 | `src/components/filtros-de-lancamentos.tsx:224` | M15 de novo: os totais do topo sem o nome | ✅ `src/components/filtros-de-lancamentos.test.tsx:254`, `:273` |
| FL2 | `src/components/filtros-de-lancamentos.tsx:224` | Com um total só, "Gastos" no lugar de "Total" | ✅ `src/components/filtros-de-lancamentos.test.tsx:254`, `:260` |
| E05 | `src/app/(app)/[competencia]/lancamentos/page.tsx:155` | Os totais do topo são do mês inteiro | ✅ todo-mes.e2e `:569` |
| E06 | `src/app/(app)/[competencia]/lancamentos/page.tsx:267` | A contagem do topo sem as ocorrências resumidas | ✅ todo-mes.e2e `:362` ("0 lançamentos") |
| E10 | `src/app/(app)/[competencia]/lancamentos/page.tsx:303` | A tabela recebe o mês inteiro mesmo com filtro | ✅ todo-mes.e2e `:571` |
| E09 | `src/components/tabela-lancamentos.tsx:328` | G4: 44 px só abaixo de 768 px | ✅ `e2e/lancamentos-densos.spec.ts:427` (33,5 px) |
| E13 | `src/components/tabela-lancamentos.tsx:328` | A linha de resumo sem altura mínima nenhuma | ✅ `e2e/lancamentos-densos.spec.ts:427`. Em 360 e 390 px passa (celular.e2e `:600`): o conteúdo já mede 44 px, e o critério continua cumprido |

### Todo mês: a tabela, o domínio e as ligações

| # | Arquivo:linha | Falha injetada | Resultado |
| --- | --- | --- | --- |
| F01 | `src/components/tabela-de-fixos.tsx:362` | M16 de novo: selo na linha sem ocorrência | ✅ fixos.test `:395` |
| F02 | `src/components/tabela-de-fixos.tsx:360` | M17 de novo: o clique no selo abre o painel | ✅ fixos.test `:356`, `:365`, `:375`, `:387` |
| F03 | `src/components/tabela-de-fixos.tsx:367` | M18 de novo: receita paga diz "Pago" | ✅ fixos.test `:332` |
| F04 | `src/components/tabela-de-fixos.tsx:367` | M44 de novo: investimento fixo pago diz "Recebido" | ✅ fixos.test `:338` |
| F07 | `src/components/tabela-de-fixos.tsx:153` e `:167` | M22 de novo: "a pagar" e "a receber" trocados | ✅ fixos.test `:230`, `:238` |
| F08 | `src/components/tabela-de-fixos.tsx:218` | M51 de novo: a seção conta só as linhas com ocorrência | ✅ fixos.test `:230`, `:238` |
| F09 | `src/components/tabela-de-fixos.tsx:152` e `:166` | Os totais das duas seções trocados | ✅ fixos.test `:230`, `:238` |
| F10 | `src/components/tabela-de-fixos.tsx:347` | M53 de novo: a linha não mostra "confirmado" | ✅ fixos.test `:273` |
| F11 | `src/components/tabela-de-fixos.tsx:153` e `:167` | O que falta nas duas seções trocado | ✅ fixos.test `:230`, `:238` |
| F12 | `src/components/botao-pago.tsx:86` | O selo ignora o rótulo: sempre "Pago" | ✅ fixos.test `:332`, tabela.test `:373` |
| D01 | `src/domain/recorrencia/fixos-do-mes.ts:83` | M19 de novo: linha sem ocorrência conta como a pagar | ✅ dominio.test `:445` |
| D02 | `src/domain/recorrencia/fixos-do-mes.ts:77` | M20 de novo: pago e não pago trocados | ✅ dominio.test `:427`, `:466` |
| D03 | `src/domain/recorrencia/fixos-do-mes.ts:138` | M23 de novo: contagens das seções trocadas | ✅ dominio.test `:445`, `:466` |
| D04 | `src/domain/recorrencia/fixos-do-mes.ts:76` | M24 de novo: o selo paga pelo id do fixo | ✅ dominio.test `:417` |
| D05 | `src/domain/recorrencia/fixos-do-mes.ts:83` | O que falta conta também as pagas | ✅ dominio.test `:445`, `:466` |
| L01 | `src/components/todo-mes.tsx:224` | M31 de novo: a action de pagar não chega à tabela | ✅ `src/components/todo-mes.test.tsx:481`, `:492` |
| L02 | `src/components/todo-mes.tsx:219` | As contagens chegam trocadas à tabela | ✅ `src/components/todo-mes.test.tsx:500` |
| E11 | `src/app/(app)/[competencia]/fixos/page.tsx:186` e `:187` | As contagens chegam trocadas da página | ✅ todo-mes.e2e `:401` |

### Acerto do valor do mês (FTM-04)

| # | Arquivo:linha | Falha injetada | Resultado |
| --- | --- | --- | --- |
| X01 | `src/components/detalhe-do-fixo.tsx:87` | M25 de novo: o acerto é oferecido sempre | ✅ detalhe.test `:319`, `:325` |
| X02 | `src/components/detalhe-do-fixo.tsx:87` | M26 de novo: não confere a ocorrência, só a previsão | ⚪ **Sobreviveu** à suíte unitária inteira; equivalente (O5) |
| X03 | `src/components/detalhe-do-fixo.tsx:87` | M27 de novo: não confere a previsão | ✅ detalhe.test `:325` |
| X04 | `src/components/detalhe-do-fixo.tsx:106` | M28 de novo: grava pelo id do fixo | ✅ detalhe.test `:357`, `src/components/painel-do-fixo.test.tsx:643` |
| X05 | `src/components/detalhe-do-fixo.tsx:95` | M29 de novo: o Escape do campo fecha o painel | ✅ detalhe.test `:410`, `src/components/painel-do-fixo.test.tsx:657` |
| X06 | `src/components/detalhe-do-fixo.tsx:84` | M52 de novo: o painel não mostra "confirmado · previa" | ✅ detalhe.test `:128` |
| X07 | `src/components/campo-de-valor.tsx:54` | M30 de novo: valor inválido fecha o campo sem erro | ✅ detalhe.test `:383` |
| X08 | `src/components/campo-de-valor.tsx:61` | A recusa do servidor fecha o campo | ✅ detalhe.test `:399` |
| X09 | `src/components/detalhe-do-fixo.tsx:85` | "confirmado · previa" com o valor novo no lugar da previsão | ✅ detalhe.test `:128` |
| X10 | `src/components/detalhe-do-fixo.tsx:72` | Escape e "Cancelar" não fecham o campo | ✅ detalhe.test `:358`, `:409`, `:421` |
| L03 | `src/components/todo-mes.tsx:209` | A action do acerto não chega ao painel | ✅ `src/components/todo-mes.test.tsx:533` |
| L04 | `src/components/painel-do-fixo.tsx:205` e `:266` | A action do acerto não chega ao detalhe | ✅ `src/components/painel-do-fixo.test.tsx:642` |

**Por requisito**: FTM-01, 12 falhas, 11 mortas (T14). FTM-02, 34 falhas, 34 mortas. FTM-03, 37 falhas, 37 mortas.
FTM-04, 17 falhas, 16 mortas (X02, sem efeito).

**Profundidade**: completa. Quatro das falhas foram medidas duas vezes, no teste de componente ou de integração e no
navegador (A01 e E07, A08 e E08, R01 e E04, R02 e E12); contam uma vez só.

---

## Gates, no worktree real, em `6010242`

| Verificação | Resultado |
| --- | --- |
| `pnpm typecheck` | ✅ sem erro |
| `pnpm lint` | ✅ 456 arquivos, sem correção |
| `pnpm test:unit` | ✅ 2.611 passaram em 159 arquivos, 0 falharam, 0 pulados; domínio com 996 de 996 instruções e 521 de 521 ramos |
| `pnpm test:integration` | ✅ 497 passaram em 28 arquivos, 0 falharam |
| `pnpm build` | ✅ compilou; 11 rotas |
| e2e de 8 arquivos (`todo-mes-colunas`, `lancamentos-densos`, `lancamentos-no-celular`, `recorrencias`, `lancamento-avulso`, `editar-lancamentos`, `excluir-compra`, `editar-valores`) | ✅ 148 passaram, 0 falharam (3,3 min) |
| Suíte e2e completa | Não rodei: o autor relata 373 passando em `6010242`. `playwright test --list` confirma 373 testes em 27 arquivos |

**Contagem, da rodada 1 para cá**: unitários de 2.603 para 2.611 (+8: seis de `fixo-vencido`, um em `tabela-de-fixos`,
um em `tabela-lancamentos`); integração de 489 para 497 (+8, o arquivo novo); e2e de 372 para 373 (+1, o da âncora).
Nenhum teste saiu e nenhuma asserção foi trocada por outra mais fraca: a única linha de teste removida em
`b51e074..6010242` é o título do teste de `e2e/lancamentos-densos.spec.ts:420`, reescrito para citar a linha de resumo.
Nenhum `skip`, `only` ou `fixme` novo no intervalo inteiro.

Não há `tasks.md`; os passos estão nos cinco commits do intervalo.

## Qualidade do código

| Princípio | Situação |
| --- | --- |
| Mudança cirúrgica, segue os padrões | ✅ `6010242` mexe em cinco arquivos de produção, 47 linhas a mais e 9 a menos: a função `fixoVencido`, as duas constantes e o uso delas |
| Sem dado real (AGENTS.md, regra 1) | ✅ "Fixo A", "Entrada 1" a "Entrada 9", "Pessoa A", `example.com`; valores escolhidos pela conta |
| Dinheiro em centavos, competência como texto (regras 2 e 3) | ✅ `fixoVencido` compara `'YYYY-MM'` como texto, sem `Date`; o teste cobre a virada do ano (`src/application/recorrencias/fixo-vencido.test.ts:25`) |
| `src/domain` puro, 100% de ramos (regra 4) | ✅ 521 de 521; `fixoVencido` fica em `src/application`, e só importa o tipo do domínio |
| Só `movimento` soma (regra 5) | ✅ Nada novo soma vigência |
| Integração com Postgres real (AD-010) | ✅ `pagamentos.integration.test.ts` troca por dublê só `next/cache` e a sessão |
| Regra repetida | ✅ Fechou: "Vencido" de Todo mês agora tem um lugar só, com teste |
| Teste enfraquecido | ✅ Nenhum |
| Mensagem de commit | ⚠️ `test(...)` com código de produção (O7) |

## Rastreabilidade

| Requisito | Rodada 1 | Rodada 2 |
| --- | --- | --- |
| FTM-01 | Verified | ✅ Verified, com O1 |
| FTM-02 | Needs Fix | ✅ Verified, com O3 |
| FTM-03 | Verified, com G2 por fechar | ✅ Verified |
| FTM-04 | Verified, com S1 pendente | ✅ Verified, com O4 |

Não alterei `spec.md`: a coluna Status continua "Implemented", e quem a passa para "Verified" é o autor.

## `validate_state.py`

`python3 .claude/skills/tlc-spec-driven/scripts/validate_state.py fixos-em-todo-mes --root .` saiu com código 0:
"0 error(s) across [fixos-em-todo-mes]".

## Lições que valem registrar

Não rodei `lessons.py`. Ficam aqui, para quem for registrar:

- Premissa nova na spec entra com o teste que a afirma, inteira: a do investimento ganhou prova para o recorrente e
  para o topo, e ficou sem para o avulso (O1, T14).
- Teste de integração que confere a lista de `revalidatePath` prova a chamada, e não o efeito. Quem prova "a tela
  acompanha" é o e2e, e a falha que ele mata é "nenhuma revalidação", não "falta uma rota" (O2, E04, E12, E15).
- Em teste de link para outro mês, o mês aberto é diferente do corrente em todos os links, e não só num deles (O3, A08).
- A frase de rastreabilidade cita o teste que existe: conferir cada item dela contra o arquivo antes do commit (O4).
