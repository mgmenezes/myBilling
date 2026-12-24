# Editar lançamentos — Specification

## Problem Statement

Um nome, uma data ou um cartão errado em Lançamentos só se corrige excluindo e lançando de novo. O valor
já se corrige na linha desde 2026-12-23 (`editar-valores`). O dono pediu, no mesmo dia, para editar
também nome, data e cartão.

## Goals

- [x] Corrigir qualquer campo de um lançamento sem excluir
- [x] Usar para isso a mesma janela do cadastro, já preenchida

## Out of Scope

| Feature | Reason |
| --- | --- |
| Mudar o mês de um lançamento | Decisão do dono (`context.md`): a data é um campo livre, sem vínculo com o mês |
| Mudar a quantidade de parcelas ou a parcela inicial | Não pedido agora; as regras estão no rascunho de `context.md` |
| Continuar reconhecendo na planilha o item renomeado ou de outro cartão | O dono não vai mais subir planilha (2026-12-23) |
| Editar vários de uma vez, histórico e desfazer | Não pedido |
| Mudar natureza, início ou dia de uma só ocorrência de fixo | A edição do fixo é a de Todo mês (`editar-fixos`) |

---

## Assumptions & Open Questions

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --- | --- | --- | --- |
| Gesto | "Editar" no "⋯" abre a janela do cadastro preenchida; tocar no valor continua valendo | Resposta do dono, 2026-12-23 | y |
| Fixo em Lançamentos | A linha ganha "Editar", com a mesma edição de Todo mês, e a janela diz que vale para todos os meses | Resposta do dono, 2026-12-23 | y |
| Planilha depois de editar | Sem proteção extra | Resposta do dono, 2026-12-23: não vai mais subir | y |
| Alcance numa parcela: nome, cartão, categoria e pessoa | A compra e todas as parcelas, pagas inclusive | Decisão do dono (`context.md`, 2026-10-26) | y |
| Alcance numa parcela: valor | Só a parcela daquele mês | Decisão do dono (`editar-valores`, 2026-12-23) | y |
| Alcance numa parcela: data | Todas as parcelas: é a data da compra, e o cadastro grava a mesma em todas | Mudar em uma só criaria uma compra com duas datas | n (decisão do autor) |
| Pagamento | O que está pago continua pago, na mesma data. No avulso, a janela tem a caixa "Já saiu da conta", como o cadastro; na parcela, o pagamento fica no selo da linha | Decisão do dono (`context.md`) | y |
| Avulso marcado como pago pela janela | A data do pagamento é a data do lançamento, como no cadastro | Mesma regra do cadastro (AVUL-02 AC 4) | n (decisão do autor) |
| "Editar valor" no "⋯" | Sai: "Editar" traz o valor junto, e tocar no valor continua | Dois itens para a mesma coisa; o valor da linha já é um botão, também para teclado | n (decisão do autor) |
| Item em cartão ou categoria arquivados | A janela mostra o atual, com "(arquivado)", e aceita salvar sem trocá-lo. Trocar **para** um arquivado é recusado | Corrigir o nome não pode obrigar a trocar o cartão | n (decisão do autor) |
| Entrada em cartão de crédito | Recusada no servidor também | AD-015 | y |
| Depois de salvar | A janela fica aberta com "Alterações salvas." | AD-014 e a edição de fixo | y |
| Duas pessoas editando o mesmo item | Vale a última gravação, só nos campos que cada uma mudou | Duas pessoas usam o app ao mesmo tempo, e ninguém pode perder o que o outro fez (`context.md`) | n (decisão do autor) |
| Duas pessoas editando o mesmo **fixo** | Fica como já é em Todo mês: vale a tela inteira de quem salvou por último, e o que o outro mudou volta ao valor antigo. Falha conhecida, no Handoff do `STATE.md` | O contrato da edição do fixo é de `editar-fixos`, já verificado; mudar isso é outra fatia | n (decisão do autor) |
| Fixo com cartão ou categoria arquivados | Fica como já é em Todo mês: o seletor mostra outro meio, o servidor recusa, e nem o nome se corrige. Falha conhecida: o dono já decidiu em 2026-10-29 que a edição precisa oferecer os arquivados (`docs/roadmap.md`) | EDL-03 AC 2 pede a mesma edição; o app não tem ação que arquive, então ainda não acontece | n (decisão do autor) |
| Investimento avulso | Não oferece "Editar" | Não tem formulário no app; só existe no seed | n (decisão do autor) |

**Open questions:** none - all resolved or logged above.

---

## User Stories

### P1: Gravar a edição ⭐ MVP — EDL-01

**User Story**: Como quem confere o mês, quero corrigir os dados de um lançamento sem perder o resto dele.

**Why P1**: É a regra; sem ela a janela não tem o que chamar.

**Acceptance Criteria**

1. WHEN um avulso é editado THEN o sistema SHALL gravar nele nome, natureza, valor, data, cartão ou conta, categoria e pessoa, sem mudar nenhum outro lançamento
2. WHEN a data de um lançamento é editada para outro mês THEN o sistema SHALL mantê-lo no mês em que está
3. WHEN nome, cartão, categoria, pessoa ou data de uma parcela é editado THEN o sistema SHALL gravar a mudança na compra e em todas as parcelas dela, pagas inclusive, sem tocar em outra compra
4. WHEN o valor de uma parcela é editado pela janela THEN o sistema SHALL gravá-lo só nela e recalcular o total da compra (EDV-01 ACs 2 e 3)
5. WHEN um lançamento pago é editado e continua marcado como pago THEN o sistema SHALL manter a data de pagamento
6. WHEN um avulso não pago é marcado como pago na edição THEN o sistema SHALL gravar a data do lançamento como data de pagamento, e WHEN é desmarcado SHALL apagá-la
7. WHEN nenhum campo mudou THEN o sistema SHALL não gravar nada e dizer que nada mudou
8. IF um dado é inválido, pelas mesmas regras do cadastro, THEN o sistema SHALL recusar sem gravar e apontar o campo
9. IF o cartão ou a categoria escolhidos não existem, ou estão arquivados e não eram os do lançamento, THEN o sistema SHALL recusar sem gravar
10. IF o lançamento é entrada e o meio é cartão de crédito THEN o sistema SHALL recusar sem gravar
11. IF o lançamento não existe, foi excluído ou é ocorrência de fixo THEN o sistema SHALL recusar sem gravar
12. IF uma das gravações falha THEN o sistema SHALL desfazer todas
13. IF não há sessão THEN o sistema SHALL recusar sem gravar
14. WHEN a gravação termina THEN o sistema SHALL revalidar Lançamentos, a Visão geral, Simular, Cadastros e a home do ano
15. WHEN a pessoa salva um avulso ou uma parcela THEN o sistema SHALL gravar só os campos em que ela mexeu, e manter nos outros o que está no banco, inclusive o que mudou depois que a janela abriu

**Independent Test**: compra em 4 parcelas no Cartão Roxo, a 1ª paga; editar a 2ª com outro nome, Cartão Preto e R$ 12,34 muda nome e cartão nas quatro, o valor só na 2ª, e a 1ª continua paga na mesma data.

---

### P1: A janela de edição ⭐ MVP — EDL-02

**User Story**: Como quem lê a lista, quero abrir o lançamento já preenchido e mudar só o que está errado.

**Why P1**: É o gesto pedido.

**Acceptance Criteria**

1. WHEN o "⋯" de um avulso ou de uma parcela abre THEN o sistema SHALL oferecer "Editar" antes de "Excluir"
2. WHEN "Editar" é acionado THEN o sistema SHALL fechar o menu e abrir uma janela com os campos do cadastro preenchidos com o que está gravado
3. The sistema SHALL dizer no título da janela o que está sendo editado: "Editar gasto: <nome>", "Editar entrada: <nome>" ou "Editar compra: <nome>, <n> parcelas" ("1 parcela" quando é uma só)
4. WHILE a janela é de uma parcela the sistema SHALL dizer que nome, cartão, categoria, pessoa e data mudam na compra inteira, inclusive nas parcelas pagas, e que o valor muda só naquela parcela, e não SHALL oferecer natureza nem a caixa de pagamento
5. WHILE a janela está aberta the sistema SHALL dizer junto da data que o lançamento continua no mês aberto
6. WHEN o cartão ou a categoria atuais estão arquivados THEN o sistema SHALL mostrá-los escolhidos, com "(arquivado)" ou "(arquivada)"
7. WHEN a pessoa salva THEN o sistema SHALL manter a janela aberta com "Alterações salvas.", ou "Nada mudou: já estava tudo assim.", e a lista SHALL mostrar os dados novos
8. IF um campo é recusado, na tela ou no servidor, THEN o sistema SHALL mostrar a mensagem e manter o que foi digitado
9. WHEN a janela fecha THEN o sistema SHALL devolver o foco ao "⋯" da linha, inclusive se ela mudou de bloco; se a linha saiu da lista por um filtro, ou está num bloco recolhido, não há "⋯" à vista e o foco fica onde o navegador o deixar
10. WHEN a janela é aberta de novo THEN o sistema SHALL mostrar o que está gravado, e não o que foi digitado e não salvo
11. WHILE a largura é de 360, 1.024 ou 1.280 px, com a janela aberta, the sistema SHALL não rolar a página na horizontal

**Independent Test**: na parcela 2/4, "⋯", "Editar", trocar nome, data e cartão e salvar: a linha mostra os três, e o mês seguinte também.

---

### P1: Editar o fixo pela lista ⭐ MVP — EDL-03

> **Substituído por FTM-01** (`fixos-em-todo-mes`, AD-032), em 2026-12-24: o fixo não tem mais linha em
> Lançamentos. Edita-se pelo "Editar" do painel, em Todo mês (EDF-01 a 04).

**User Story**: Como quem confere o mês, quero corrigir o fixo de onde o vejo, sem ir a Todo mês.

**Why P1**: O dono escolheu.

**Acceptance Criteria**

1. The sistema SHALL mostrar o "⋯" também na linha de fixo, gasto ou entrada, com "Editar" e sem "Excluir"
2. WHEN "Editar" é acionado num fixo THEN o sistema SHALL abrir na janela a mesma edição de Todo mês, preenchida, com o título "Editar gasto fixo: <nome>" ou "Editar entrada fixa: <nome>"
3. WHILE a janela é de um fixo the sistema SHALL dizer que as mudanças valem para todos os meses, inclusive os que já passaram, e que o valor muda a partir do mês escolhido
4. WHEN a pessoa salva o fixo sem mudar nada THEN o sistema SHALL não registrar vigência nova (EDF-03 AC 3)
5. The sistema SHALL manter o "Confirmar" do valor do mês na linha do fixo
6. WHILE a largura é de 1.280 px ou mais, com ponteiro fino, THE linha do fixo SHALL medir até 48 px, inclusive vencida e com valor confirmado (DENS-01 AC 1)
7. WHILE a largura é de 1.024, 1.280 ou 1.440 px THE tabela de Fixos SHALL caber na coluna de conteúdo (LST-05 AC 3)

**Independent Test**: na linha de um fixo, "⋯", "Editar", trocar o nome: a linha muda neste mês e no seguinte.

---

## Edge Cases

- WHEN o cartão de uma compra vira uma conta THEN a linha SHALL passar para Gastos do Mês, e o contrário também (AD-012)
- WHEN a entrada passa a gasto na edição THEN a linha SHALL mudar de bloco
- WHEN as parcelas têm datas diferentes e a data não foi mexida THEN o sistema SHALL deixá-las como estão
- WHILE a gravação está em andamento the sistema SHALL manter "Salvar" desligado

## O que esta fatia substitui

- EDV-02 ACs 10 e 11: "Editar valor" sai do "⋯" e dá lugar a "Editar"
- EDV-02 AC 12: a ocorrência de fixo passa a ter "⋯"; "Confirmar" continua
- DENS-02: o "⋯" deixa de ser só do avulso e da parcela
- `context.md`: era rascunho; valem as decisões do dono, e esta spec diz quais do autor ficaram

---

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| --- | --- | --- | --- |
| EDL-01 | P1: Gravar a edição | Execute | Verified: `validation.md`, rodada 2 |
| EDL-02 | P1: A janela de edição | Execute | Verified: `validation.md`, rodada 2 |
| EDL-03 | P1: Editar o fixo pela lista | Execute | Verified: `validation.md`, rodada 2 |

**Coverage:** 3 total, 3 mapeados nos passos abaixo, 0 sem mapa.

## Passos

1. Regra no domínio, repositórios, caso de uso, schema e action: EDL-01
2. Janela, formulário em modo de edição e "Editar" no "⋯" de avulso e parcela, com e2e: EDL-02
3. "Editar" na linha do fixo, com e2e: EDL-03

---

## Success Criteria

- [x] Nenhum dado de um lançamento exige excluir para corrigir, menos o mês e o número de parcelas
- [x] Quem edita uma parcela sabe, antes de salvar, o que muda na compra inteira
