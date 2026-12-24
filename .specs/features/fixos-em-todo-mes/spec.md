# Fixos só em Todo mês — Specification

## Problem Statement

Os gastos fixos e as entradas fixas aparecem duas vezes: uma linha por fixo em Todo mês e de novo, linha
por linha, nos blocos "Entradas" e "Fixos" de Lançamentos. O dono viu a repetição no celular em
2026-12-24 e perguntou se faz sentido. As duas telas não são iguais: só em Lançamentos dá para marcar o
fixo como pago, ver o que venceu e acertar o valor real do mês. Por isso a repetição só pode sair se
Todo mês passar a fazer essas três coisas.

## Goals

- [ ] Cada fixo aparecer linha por linha numa tela só, Todo mês
- [ ] Marcar pago, ver o vencido e acertar o valor do mês em Todo mês
- [ ] Lançamentos continuar dizendo quanto há de fixo no mês e quanto falta pagar, numa linha
- [ ] O número clicado na Visão geral continuar batendo com o que Lançamentos mostra

## Out of Scope

| Feature | Reason |
| --- | --- |
| Busca e filtros em Todo mês | Não pedido; a tela tem uma linha por fixo |
| Cadastrar entrada avulsa em Todo mês | O dono escolheu deixá-la em Lançamentos |
| Tirar do servidor a troca de categoria e a edição que aceitam ocorrência de fixo | O caso de uso continua correto; só a tela deixa de chamar por esse caminho |
| Mudar a Visão geral | Os indicadores e a barra de composição continuam com o bloco "Fixos" |
| Abrir sozinho o bloco recolhido quando a busca acha algo nele | Pergunta ainda em aberto com o dono |

---

## Assumptions & Open Questions

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --- | --- | --- | --- |
| Onde ficam os fixos | Em Lançamentos, "Fixos" vira uma linha de resumo que leva a Todo mês; Todo mês ganha o pago, o vencido e o acerto do valor do mês | Resposta do dono, 2026-12-24 | y |
| Entradas | A entrada fixa aparece linha por linha só em Todo mês; a avulsa continua em Lançamentos, num bloco que só aparece quando existe alguma | Resposta do dono, 2026-12-24 | y |
| Linha de resumo também para as entradas fixas | Sim, "Entradas fixas", com as mesmas regras da linha "Fixos" | Sem ela, clicar em "Receitas" na Visão geral abriria uma lista cuja soma não bate com o número clicado, e a busca por um salário não acharia nada | n (decisão do autor) |
| Nome do bloco de entradas em Lançamentos | "Entradas avulsas" | O salário não está mais ali; o nome diz por quê, ao lado de "Entradas fixas" | n (decisão do autor) |
| Linha de resumo com busca ou filtro | Conta só as ocorrências que correspondem, e some quando nenhuma corresponde | É a regra dos blocos (CEL-04), e mantém a soma da tela igual à do indicador | n (decisão do autor) |
| Contagem do topo | Continua contando tudo que corresponde, inclusive o que está resumido | O número é o do mês, não o das linhas desenhadas | n (decisão do autor) |
| Total do topo | Quando o resultado mistura entradas, gastos ou investimentos, um total para cada, e não a soma | A soma de entrada com gasto não quer dizer nada; achado ao estudar a tela | n (decisão do autor) |
| "a receber" e "Recebido" | O resumo de entradas diz "a receber", e o selo da receita paga diz "Recebido" | "5 a pagar" numa lista de entradas estava errado | n (decisão do autor) |
| Onde se acerta o valor do mês | No painel do fixo aberto, em "Acertar o valor de {mês}" | A linha de Todo mês inteira abre o painel; um campo dentro dela disputaria o clique | n (decisão do autor) |
| Trocar a categoria do fixo | Só pelo "Editar" do painel, em Todo mês | O seletor da linha saiu junto com a linha | n (decisão do autor) |
| Editar o fixo pela lista de Lançamentos (EDL-03) | Sai; edita-se em Todo mês | Não há mais linha de fixo em Lançamentos | n (decisão do autor) |
| Onde se lê a previsão depois do acerto | No painel do fixo ("confirmado · previa R$ X"); a linha mostra só "confirmado" e o valor novo | É o que a linha de Todo mês já fazia (FIXCOL-02); em Lançamentos a previsão ficava na linha, e agora está a um toque | n (decisão do autor) |
| Quantidade ao lado de "Saídas fixas" | Continua contando as linhas da seção, inclusive o fixo que só começa depois; o resumo "Fixos" de Lançamentos conta as ocorrências do mês. Os dois números podem diferir | Mudar a conta de Todo mês é mexer em FIXCOL-01, AC 4, já verificado; fica para o dono decidir | n (decisão do autor) |
| Investimento | Fica onde já ficava, junto das entradas: o avulso no bloco "Entradas avulsas" e o recorrente em "Entradas fixas", com "a receber"; no topo ele tem total próprio, "Investimentos" | A fatia não muda o lugar do investimento; hoje ele entra pelo cadastro de fixo e pela planilha | n (decisão do autor) |
| Bloco "Fixos" recolhido no cookie | A chave continua aceita e não faz nada | Evita invalidar o cookie de quem já usa | n (decisão do autor) |

**Open questions:** none - all resolved or logged above.

---

## User Stories

### P1: Lançamentos sem as linhas de Todo mês ⭐ MVP — FTM-01

**User Story**: Como quem abre Lançamentos, quero ver só o que lancei no mês, sem a repetição do que já
está em Todo mês.

**Why P1**: É o pedido.

**Acceptance Criteria**

1. The sistema SHALL listar em Lançamentos, linha por linha, só os lançamentos que não são ocorrência de fixo nem de entrada fixa
2. The sistema SHALL não mostrar em Lançamentos o bloco recolhível "Fixos"
3. WHEN o resultado tem alguma entrada avulsa the sistema SHALL mostrá-la no bloco "Entradas avulsas", antes de "Cartão de Crédito"
4. WHILE o resultado não tem entrada avulsa, com ou sem filtro, the sistema SHALL não mostrar o bloco "Entradas avulsas"
5. WHILE não há busca nem filtro e o mês tem algum lançamento the sistema SHALL mostrar os blocos "Cartão de Crédito" e "Gastos do Mês", inclusive vazios
6. The resumo do bloco "Entradas avulsas" SHALL dizer quantas faltam com "a receber", e o dos blocos de gasto, "a pagar"
7. WHILE o lançamento é uma receita paga the sistema SHALL escrever "Recebido" no selo de situação; nos demais pagos, "Pago"
8. IF o mês não tem lançamento nenhum, nem de Todo mês, THEN o sistema SHALL mostrar o convite para cadastrar o primeiro (VAZIO-01)

**Independent Test**: num mês com um fixo, uma entrada fixa, uma compra no cartão e um Pix recebido,
Lançamentos mostra as linhas da compra e do Pix, e nenhuma linha do fixo nem da entrada fixa.

---

### P1: Resumo de Todo mês em Lançamentos ⭐ MVP — FTM-02

**User Story**: Como quem confere o mês em Lançamentos, quero saber quanto há de fixo e quanto falta
pagar, e chegar a Todo mês num toque.

**Why P1**: Sem o resumo, a tela deixa de fechar o mês e os indicadores da Visão geral deixam de bater.

**Acceptance Criteria**

1. WHEN o resultado tem alguma ocorrência de gasto fixo the sistema SHALL mostrar, acima dos blocos, a linha "Fixos" com a quantidade, o total e quantas faltam pagar, no formato "N · R$ total · K a pagar"
2. WHEN o resultado tem alguma ocorrência de entrada fixa the sistema SHALL mostrar, acima dos blocos, a linha "Entradas fixas" com "N · R$ total · K a receber"
3. WHEN a pessoa ativa a linha "Fixos" the sistema SHALL abrir Todo mês do mesmo mês com o título da seção "Saídas fixas" dentro da janela, mesmo quando ela fica abaixo da primeira tela; WHEN ativa "Entradas fixas", com o título da seção "Entradas fixas" dentro da janela
4. WHILE há busca ou filtro the sistema SHALL contar em cada linha de resumo só as ocorrências que correspondem
5. IF nenhuma ocorrência de um dos dois grupos corresponde THEN o sistema SHALL não mostrar a linha desse grupo
6. The sistema SHALL contar no topo da lista todos os lançamentos que correspondem, inclusive os resumidos, de modo que a soma das linhas e dos resumos seja a do indicador clicado na Visão geral
7. WHILE o resultado tem mais de uma natureza the sistema SHALL mostrar no topo um total para cada uma que houver, "Entradas R$ X", "Gastos R$ Y" e "Investimentos R$ Z", e não SHALL somá-los
8. WHILE o resultado tem uma natureza só the sistema SHALL mostrar um total, "Total R$ X"
9. IF a busca ou o filtro não corresponde a nenhuma linha nem a nenhuma ocorrência resumida THEN o sistema SHALL mostrar a mensagem de nenhum resultado (LANC-03)
10. WHILE o ponteiro é de toque ou a largura é menor que 768 px the sistema SHALL dar a cada linha de resumo ao menos 44 px de altura, sem rolagem lateral em 360 px

**Independent Test**: num mês com dois fixos de R$ 100,00, um deles pago, a linha diz
"2 · R$ 200,00 · 1 a pagar" e leva a Todo mês.

---

### P1: Marcar pago em Todo mês ⭐ MVP — FTM-03

**User Story**: Como quem paga as contas do mês, quero marcar cada fixo como pago na tela onde eles
estão.

**Why P1**: É o que Lançamentos fazia e Todo mês não.

**Acceptance Criteria**

1. WHILE o fixo tem ocorrência no mês aberto the sistema SHALL mostrar na linha dele um selo de situação que alterna o pagamento, com "Previsto" quando não pago, "Pago" quando pago e é saída, e "Recebido" quando pago e é receita
2. WHEN a pessoa ativa o selo the sistema SHALL gravar ou desfazer o pagamento da ocorrência daquele mês, e não SHALL abrir o painel do fixo
3. WHILE o fixo não tem ocorrência no mês aberto the sistema SHALL não mostrar selo na linha dele
4. WHILE a ocorrência não está paga e o mês aberto é anterior ao mês corrente the sistema SHALL mostrar "Vencido" na linha do fixo, junto do nome
5. The sistema SHALL mostrar ao lado do título de cada seção a quantidade de linhas da seção, o total e quantas ocorrências faltam: "N · R$ total · K a pagar" em "Saídas fixas" e "N · R$ total · K a receber" em "Entradas fixas"; o fixo sem ocorrência no mês conta em N, e não no total nem em K
6. WHEN o pagamento é gravado em Todo mês the sistema SHALL refletir a mudança em Todo mês, na linha de resumo de Lançamentos e nos indicadores da Visão geral, sem recarregar à mão
7. WHILE o ponteiro é de toque ou a largura é menor que 768 px the sistema SHALL dar ao selo ao menos 44 × 44 px de área de toque, e a linha SHALL caber em 360 px sem rolagem lateral

**Independent Test**: em Todo mês, tocar em "Previsto" na linha de um fixo o deixa "Pago", o painel
não abre, e "Saídas fixas" passa a dizer uma a menos a pagar.

---

### P1: Acertar o valor do mês em Todo mês ⭐ MVP — FTM-04

**User Story**: Como quem recebe uma conta com valor diferente do previsto, quero acertar o valor só
daquele mês em Todo mês.

**Why P1**: É o que Lançamentos fazia (FIXO-04) e Todo mês não.

**Acceptance Criteria**

1. WHILE o fixo aberto tem ocorrência no mês com previsão the sistema SHALL oferecer no painel "Acertar o valor de {mês}"
2. WHEN a pessoa confirma um valor válido the sistema SHALL gravar esse valor só na ocorrência do mês aberto, e SHALL mostrar na linha o valor novo com "confirmado", e no painel o valor novo com "confirmado · previa" e a previsão de antes
3. WHEN a pessoa confirma um valor the sistema SHALL manter o valor previsto dos outros meses e as vigências do fixo
4. IF o valor digitado não é maior que zero THEN o sistema SHALL mostrar o erro, manter o campo aberto e não gravar
5. WHILE o fixo aberto não tem ocorrência no mês the sistema SHALL não oferecer o acerto
6. WHEN a pessoa desiste com Escape ou "Cancelar" the sistema SHALL fechar só o campo, e o painel SHALL continuar aberto

**Independent Test**: abrir um fixo de R$ 180,00, acertar para R$ 192,40: a linha mostra "confirmado"
e R$ 192,40, e o mês seguinte continua com R$ 180,00.

---

## Edge Cases

- WHEN o filtro corresponde só a ocorrências de Todo mês THEN Lançamentos SHALL mostrar só as linhas de resumo, sem blocos e sem a mensagem de nenhum resultado
- WHEN o mês tem só fixos e nenhum outro lançamento, sem filtro, THEN Lançamentos SHALL mostrar os resumos e os blocos "Cartão de Crédito" e "Gastos do Mês" vazios, e não o convite de mês vazio
- WHEN o fixo encerrado tem ocorrência paga no mês THEN a linha dele em Todo mês SHALL ter o selo, como qualquer ocorrência
- WHEN o cookie de blocos recolhidos traz "FIXOS" THEN Lançamentos SHALL ignorá-lo sem erro

## O que esta fatia substitui

- UI-01 AC 5, ENTR-02 e CEL-04 AC 2: Lançamentos não tem mais quatro blocos. Sem filtro aparecem "Cartão de Crédito" e "Gastos do Mês"; "Entradas avulsas" só com conteúdo; os fixos viram linhas de resumo
- FIXO-04, na tela: o valor real do mês se confirma no painel do fixo, em Todo mês, e não na linha de Lançamentos. A regra do valor não muda
- EDL-03: o fixo não se edita mais por Lançamentos. Edita-se pelo "Editar" do painel (EDF-01 a 04)
- TRC-03 e TRC-04, na tela: a categoria do fixo se troca pelo "Editar" do painel, e não por um seletor na linha
- LST-02 e DENS-04, para "Fixos": o bloco não existe mais para recolher nem para prender o título
- DENS-01 AC 5, LST-05 AC 3 e CEL-03 AC 6, na parte da nota "previsto" e "confirmado · previa": a nota não existe mais em Lançamentos
- EXC-01 AC 3 e DENS-02 AC 6, na parte do "⋯" do fixo: não há mais linha de fixo com menu
- FIXCOL-01, na parte "a linha não tem botão de ação": a linha de Todo mês ganha o selo de situação. "Mudar valor", "Editar" e "Encerrar" continuam só no painel

---

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| --- | --- | --- | --- |
| FTM-01 | P1: Lançamentos sem as linhas de Todo mês | Execute | Verified (`validation.md`, rodada 2, 2026-12-24): `separar-todo-mes.test.ts` prova que a ocorrência de fixo e a de entrada fixa saem das linhas; `tabela-lancamentos.test.tsx`, a lista sem elas e sem o bloco "Fixos", "Entradas avulsas" só com conteúdo e antes do Cartão, os dois blocos de gasto mesmo vazios, "a receber" e "Recebido", e o convite do mês sem nada; `itens-editaveis.test.ts` e `edicao-na-lista.test.tsx`, a janela "Editar" sem o fixo; de ponta a ponta, `editar-lancamentos.spec.ts` e `excluir-compra.spec.ts` provam o fixo sem linha e sem "⋯", `lancamento-avulso.spec.ts`, "Entradas avulsas" só quando há alguma e no topo, `editar-valores.spec.ts`, "Recebido", e `lancamentos-no-celular.spec.ts`, a busca que deixa só os blocos com resultado. Depois da segunda verificação: `tabela-lancamentos.test.tsx` prova o investimento avulso em "Entradas avulsas", com "a receber" e fora dos blocos de gasto. |
| FTM-02 | P1: Resumo de Todo mês em Lançamentos | Execute | Verified (`validation.md`, rodada 2, 2026-12-24): `separar-todo-mes.test.ts` prova a quantidade, o total e o que falta de cada grupo, e um total por natureza no topo; `tabela-lancamentos.test.tsx`, as linhas "Entradas fixas" e "Fixos" com o texto e o destino em Todo mês, contando só o que corresponde ao filtro e sumindo sem ocorrência; `filtros-de-lancamentos.test.tsx`, "Total" com uma natureza e "Entradas · Gastos · Investimentos" com mais de uma; de ponta a ponta, `todo-mes-colunas.spec.ts` prova o resumo com os números de Todo mês, o total por natureza, e o indicador clicado na Visão geral batendo com a soma de linhas e resumos; `recorrencias.spec.ts`, o resumo levando à seção certa; `lancamentos-no-celular.spec.ts`, a linha de resumo com 44 px, numa linha de texto e sem rolagem em 360 e 390 px, e o primeiro lançamento ainda nos primeiros 640 px. Depois da primeira verificação: `tabela-lancamentos.test.tsx` passou a provar cada resumo com os números do seu grupo; `tabela-de-fixos.test.tsx`, o título de cada seção com a âncora que o resumo usa (`secoes-de-todo-mes.ts`); `todo-mes-colunas.spec.ts`, em 390 × 844 e com Todo mês mais alto que a janela, o título "Saídas fixas" inteiro dentro da janela depois do toque, e "Ainda não pago" clicado batendo com linhas e resumo; `lancamentos-densos.spec.ts`, a linha de resumo com 44 px de altura em tela de toque de 1920 px. Depois da segunda verificação: `tabela-lancamentos.test.tsx` confere o destino de "Fixos" num mês que não é o corrente. |
| FTM-03 | P1: Marcar pago em Todo mês | Execute | Verified (`validation.md`, rodada 2, 2026-12-24): `fixos-do-mes.test.ts` prova o pagamento lido da ocorrência do mês e as contagens "a pagar" e "a receber"; `tabela-de-fixos.test.tsx`, o selo na linha, "Recebido" na receita, a linha sem ocorrência sem selo, o clique que não abre o painel e "Vencido" junto do nome; `todo-mes.test.tsx`, as ações chegando à tabela; de ponta a ponta, `todo-mes-colunas.spec.ts` prova o selo pagando sem abrir o painel, a seção, Lançamentos e a Visão geral acompanhando, "Vencido" só no não pago de mês que passou, e em 360 px o cartão sem rolagem, com o selo de 44 × 44 na faixa de baixo; `editar-fixo.spec.ts` e `trocar-categoria.spec.ts`, o mês pago continuando pago depois de editar. Depois da primeira verificação: `fixo-vencido.test.ts` prova "Vencido" só com ocorrência, sem pagamento e em mês anterior ao corrente, e `todo-mes-colunas.spec.ts`, o mês seguinte sem "Vencido"; `pagamentos.integration.test.ts`, o pagamento gravado na ocorrência do fixo com Todo mês, Lançamentos e Visão geral revalidados, e a recusa sem sessão sem revalidar nada. |
| FTM-04 | P1: Acertar o valor do mês em Todo mês | Execute | Verified (`validation.md`, rodada 2, 2026-12-24): `detalhe-do-fixo.test.tsx` prova "Acertar o valor de {mês}" só com ocorrência e previsão, a gravação com o id da ocorrência, o erro com o campo aberto, e Escape e "Cancelar" fechando só o campo; `painel-do-fixo.test.tsx`, a ação chegando ao detalhe; de ponta a ponta, `todo-mes-colunas.spec.ts` prova o acerto gravando só março, com a linha, o painel e o total acompanhando, abril com a previsão, zero recusado, e Escape e "Cancelar" fechando só o campo; `recorrencias.spec.ts`, o indicador da Visão geral e o resumo de Lançamentos com o valor acertado. Depois da primeira verificação: `pagamentos.integration.test.ts` prova o valor confirmado gravado só na ocorrência, com a previsão guardada, as três telas revalidadas, e zero, id vazio e falta de sessão recusados sem revalidar. Depois da segunda verificação: o id vazio no acerto ganhou o teste que esta linha já citava. |

**Coverage:** 4 requisitos, todos com teste previsto.

---

## Success Criteria

- [ ] Nenhum fixo aparece linha por linha em Lançamentos
- [ ] Tudo o que se fazia com a linha do fixo em Lançamentos se faz em Todo mês: pagar, ver o vencido, acertar o valor, editar
- [ ] "Receitas", "Despesas" e "Ainda não pago" da Visão geral levam a uma lista cuja soma, com os resumos, é o número clicado
- [ ] A suíte inteira passa, com os testes das telas antigas reescritos para o lugar novo de cada comportamento
