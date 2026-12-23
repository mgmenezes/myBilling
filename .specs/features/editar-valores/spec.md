# Editar valores — Specification

## Problem Statement

Em Lançamentos, só o gasto fixo e a entrada fixa têm o valor editável. Quem erra o valor de uma
parcela do cartão, de um gasto do mês ou de uma entrada avulsa precisa excluir e cadastrar de novo, e
excluir uma parcela leva junto as dos meses seguintes. O dono pediu, em 2026-12-23, para editar
qualquer valor já lançado sem ter que excluir.

## Goals

- [ ] Todo valor da lista de Lançamentos pode ser corrigido na própria linha, sem excluir nada
- [ ] Corrigir a parcela de um mês não muda a de nenhum outro

## Out of Scope

| Feature | Reason |
| --- | --- |
| Editar nome, data, meio, pessoa ou situação do avulso e da compra | O pedido é o valor. O rascunho em `editar-lancamentos/context.md` continua valendo para o resto |
| Mudar o valor de uma compra em todos os meses de uma vez | Resposta do dono: muda só o mês em questão |
| Mudar como o valor do fixo é confirmado | Já existe (FIXO-04) e continua igual |
| Editar o valor nos "Últimos lançamentos" da Visão geral | Aquele quadro é resumo e leva à lista |

---

## Assumptions & Open Questions

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --- | --- | --- | --- |
| Alcance numa parcela | Só a parcela daquele mês | Resposta do dono, 2026-12-23. É o que o reenvio da planilha já faz (REEN-03 AC 2) | y |
| Onde vale | Parcela, avulso no cartão, gasto do mês e entrada avulsa | Resposta do dono, 2026-12-23 | y |
| Lançamento pago | Pode, e continua pago na mesma data | Resposta do dono, 2026-12-23. É como o fixo funciona | y |
| Gesto | Tocar no valor sublinhado, como no fixo, ou "Editar valor" no "⋯" | O "⋯" foi onde o dono procurou; o sublinhado já significa "editável" nesta lista | n (decisão do autor) |
| Campo aberto | Já preenchido com o valor atual, selecionado | É correção: a pessoa parte do que está gravado | n (decisão do autor) |
| Total da compra | Passa a ser o amortizado mais a soma das parcelas | Conservação (AD-003, AD-005) | y |
| Reenvio da planilha depois de editar | O que veio de planilha volta ao valor da planilha. O avulso feito à mão e editado deixa de ser reconhecido: a linha entra como nova, e o mês conta os dois | É a regra do reenvio (REEN-03 AC 2, REEN-04 ACs 2 e 3), que reconhece o feito à mão pelo valor igual | n (decisão do autor) |
| Parcela de mês ainda não importado, editada, e depois a aba desse mês com outro valor | Diferença acima de R$ 1,00 entra como compra nova e a antiga continua: aquele mês e os seguintes contam as duas. Até R$ 1,00, a planilha vale para essa parcela e para as seguintes, e a edição se perde | É a regra de hoje da importação (IMP-07 AC 10 e a tolerância); mudar o reconhecimento é outra fatia | n (decisão do autor) |
| Duas pessoas editando a mesma compra ao mesmo tempo | A segunda gravação falha inteira, com erro, se o total não fechar; na mesma parcela, vale a última | O assert de conservação já existe no banco | n (decisão do autor) |
| Entre 768 e uns 870 px a lista já rola na horizontal, com tudo fechado | Fica fora desta fatia | Medido em 2026-12-23: 103 px de sobra em 768 px, antes de abrir o campo | n (decisão do autor) |

**Open questions:** none - all resolved or logged above.

---

## User Stories

### P1: Gravar o valor novo ⭐ MVP — EDV-01

**User Story**: Como quem confere o mês, quero corrigir o valor de um lançamento sem mexer em mais nada.

**Why P1**: É a regra; sem ela a tela não tem o que chamar.

**Acceptance Criteria**

1. WHEN o valor de um avulso, gasto ou entrada, é editado THEN o sistema SHALL gravar o valor novo só nele
2. WHEN o valor de uma parcela é editado THEN o sistema SHALL gravar o valor novo só nessa parcela, sem mudar o valor de nenhuma outra da compra
3. WHEN o valor de uma parcela é editado THEN o sistema SHALL gravar o total da compra como o amortizado anterior mais a soma das parcelas não canceladas
4. WHEN o lançamento editado está pago THEN o sistema SHALL mantê-lo pago, com a mesma data de pagamento
5. IF o valor informado não é um inteiro de centavos maior que zero THEN o sistema SHALL recusar sem gravar
6. IF o lançamento não existe ou foi excluído THEN o sistema SHALL recusar com "Esse lançamento não existe mais.", sem gravar
7. IF o lançamento é ocorrência de fixo THEN o sistema SHALL recusar sem gravar, porque o fixo tem a confirmação própria, que preserva o previsto
8. IF não há sessão THEN o sistema SHALL recusar sem gravar
9. WHEN a gravação termina THEN o sistema SHALL revalidar Lançamentos, a Visão geral, Simular e a home do ano

**Independent Test**: compra em 4x de R$ 10,00; editar a 2/4 para R$ 12,34 grava 12,34 nela, 10,00 nas outras e R$ 42,34 no total.

---

### P1: Editar na linha ⭐ MVP — EDV-02

**User Story**: Como quem lê a lista, quero corrigir o valor ali mesmo, no computador e no celular.

**Why P1**: É onde o dono procurou o gesto.

**Acceptance Criteria**

1. The sistema SHALL mostrar o valor de parcela, gasto avulso e entrada avulsa como um botão sublinhado, com o sinal e o nome acessível "editar o valor de <descrição>"
2. WHEN o valor é acionado THEN o sistema SHALL abrir na célula um campo com o valor atual, com o foco e o texto selecionado
3. WHILE o campo de uma parcela está aberto the sistema SHALL dizer "Muda só a parcela n/t"
4. WHEN a pessoa aciona "Salvar" ou Enter com um valor válido e diferente THEN o sistema SHALL gravar e fechar o campo
5. WHEN a pessoa salva o mesmo valor THEN o sistema SHALL fechar o campo sem gravar
6. WHEN a pessoa aciona "Cancelar" ou Escape THEN o sistema SHALL fechar o campo sem gravar
7. WHEN o campo fecha THEN o sistema SHALL devolver o foco ao valor da linha
8. IF o texto não é um valor maior que zero THEN o sistema SHALL dizer "Informe um valor maior que zero." e manter o campo aberto, sem chamar o servidor
9. IF o servidor recusa THEN o sistema SHALL mostrar a mensagem dele e manter o campo aberto com o que foi digitado
10. WHEN o "⋯" de uma parcela ou de um avulso abre THEN o sistema SHALL oferecer "Editar valor" antes de "Excluir" (substituído por EDL-02 AC 1: o item é "Editar" e abre a janela com todos os campos)
11. WHEN "Editar valor" é acionado THEN o sistema SHALL fechar o menu e abrir o campo do valor daquela linha, com o foco nele (substituído por EDL-02 AC 2; tocar no valor continua abrindo o campo)
12. The sistema SHALL manter a ocorrência de fixo como hoje, com "Confirmar" e sem "⋯" (substituído em parte por EDL-03 AC 1: "Confirmar" continua, e o fixo ganha "⋯" com "Editar")
13. WHILE a largura é de 360, 1.024 ou 1.280 px, com o campo ou o menu aberto, the sistema SHALL não rolar a página na horizontal

**Independent Test**: na linha da parcela 2/4, "⋯", "Editar valor", digitar 12,34 e Enter: a linha mostra R$ 12,34, o total do bloco sobe R$ 2,34 e fevereiro continua com R$ 10,00.

---

## Edge Cases

- WHEN uma parcela anterior ou seguinte foi excluída THEN o sistema SHALL deixá-la fora do total da compra
- WHILE uma gravação está em andamento the sistema SHALL ignorar outro Enter, Escape, "Salvar" e "Cancelar" daquele campo
- WHEN a compra entrou em andamento THEN o sistema SHALL manter o amortizado anterior como está

---

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| --- | --- | --- | --- |
| EDV-01 | P1: Gravar o valor novo | Execute | Verified |
| EDV-02 | P1: Editar na linha | Execute | Verified |

**Coverage:** 2 total, 2 mapeados nos passos abaixo, 0 sem mapa.

## Passos

1. Caso de uso, schema e action (`src/application/mes/editar-valor/`, `src/app/actions/lancamentos.ts`): EDV-01
2. Campo na linha e "Editar valor" no menu (`src/components/`), e2e: EDV-02

---

## Success Criteria

- [ ] Corrigir o valor de uma parcela leva um toque, a digitação e Enter
- [ ] Nenhum valor da lista de Lançamentos exige excluir para corrigir
