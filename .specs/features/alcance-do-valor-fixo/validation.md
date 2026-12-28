# Valor do fixo: só neste mês ou daqui em diante — Validação

## Validation: alcance-do-valor-fixo — **PASS** ✅

**Data**: 2026-12-28, rodada 3
**Spec**: `.specs/features/alcance-do-valor-fixo/spec.md`
**Intervalo do diff**: `d326457..ed8b7c5` (5 commits). Desde a rodada 2: `9bfcf3e..ed8b7c5` (3 commits)
**Verifier**: subagente independente (autor ≠ verificador)

Os 13 critérios de aceite e os 7 edge cases têm teste que confere o resultado da spec. As três lacunas da rodada 2 (H1,
H2 e H3) fecharam, e as 12 falhas injetadas nesta rodada morreram. Restam três observações, que não bloqueiam.

---

## Observações

- **O1 (baixa, spec)**: em "Editar", marcar uma opção, voltar o valor ao vigente e digitar outro, sem salvar, traz a
  pergunta já marcada. A escolha foi da própria pessoa e está à vista, mas o AC 1 ao pé da letra pede "sem opção
  marcada". A spec precisa dizer.
- **O2 (baixa, acessibilidade)**: o alerta da pergunta em "Editar" não está ligado ao grupo por `aria-describedby` nem
  `aria-invalid`. O foco vai à primeira opção, e a pergunta e o alerta ficam à vista em 360 × 640.
- **O3 (baixa, com o dono)**: três casos que a spec não define (G8 da rodada 1). Mês pago com vigência que começa antes
  do mês aberto fica com o valor antigo, sem aviso. O mesmo acontece se a outra pessoa paga o mês com a tela aberta.
  "Só em" junto com "Termina em" antes do mês aberto perde o valor digitado.

---

## Lacunas das rodadas anteriores

| Lacuna | Situação | Como conferi |
| --- | --- | --- |
| H1, fixo que ainda não começou recusava o segundo salvamento | ✅ fechada | Navegador e banco, com a vigência no mês de início e num mês posterior: o segundo salvamento grava a descrição, e outra mudança de valor grava no mesmo mês. Teste em `src/components/form-recorrencia.test.tsx:814` |
| H2, outro valor depois da recusa sem prova | ✅ fechada | N4 morre. Teste em `src/components/form-recorrencia.test.tsx:771` a `:776` |
| H3, "Vale a partir de" na mudança seguinte sem prova | ✅ fechada | N2 morre. Teste em `src/components/form-recorrencia.test.tsx:791` |
| G1, repetir não completava o mês pago | ✅ fechada | Refeito no navegador nesta rodada: novembro pago termina em R$ 150,00 |
| G2 a G7 | ✅ fechadas na rodada 2 | Os testes delas passam de novo |

Em H1 a correção foi diferente da que sugeri, e é melhor. Sem ocorrência, o mês e o valor digitados ficam. Com a
vigência no mês de início, voltar o campo ao valor de antes mostraria um valor que já não vale.

---

## Critérios de aceite

### AVF-01: "Mudar valor"

| AC | O que a spec define | Prova | Situação |
| --- | --- | --- | --- |
| 1 | Pergunta, nenhuma marcada, sem "Vale a partir de" | `src/components/ciclo-do-fixo.test.tsx:292` a `:295`; `e2e/alcance-do-valor.spec.ts:144` | ✅ |
| 2 | Alerta com o texto exato, nada gravado | `src/components/ciclo-do-fixo.test.tsx:304` a `:308`; `e2e/alcance-do-valor.spec.ts:150` | ✅ |
| 3 | Só a ocorrência do mês muda | `src/components/ciclo-do-fixo.test.tsx:320`; `e2e/alcance-do-valor.spec.ts:167` | ✅ |
| 4 | "Vale a partir de" com o mês aberto; vale dali em diante | `src/components/ciclo-do-fixo.test.tsx:329` a `:338`; `e2e/alcance-do-valor.spec.ts:187` | ✅ |
| 5 | Grava também no mês pago ou acertado, que continua pago | `src/components/ciclo-do-fixo.test.tsx:350`; `src/components/painel-do-fixo.test.tsx:348`; `e2e/alcance-do-valor.spec.ts:211` a `:216` | ✅ |
| 6 | Sem ocorrência: "Vale a partir de" sem pergunta | `src/components/painel-do-fixo.test.tsx:354` | ✅ |
| 7 | 360 px sem rolagem horizontal, opções com 44 px ou mais | `e2e/alcance-do-valor.spec.ts:287`, `:288` e `:295` | ✅ |

### AVF-02: "Editar"

| AC | O que a spec define | Prova | Situação |
| --- | --- | --- | --- |
| 1 | Pergunta quando o valor muda, sem opção marcada | `src/components/form-recorrencia.test.tsx:552` a `:555` | ✅ (O1) |
| 2 | Alerta exato, foco na primeira opção, nada gravado | `src/components/form-recorrencia.test.tsx:564` a `:571`; `e2e/alcance-do-valor.spec.ts:279` | ✅ |
| 3 | Salva os outros campos, mantém o valor do fixo, grava no mês, diz a frase | `src/components/form-recorrencia.test.tsx:582` a `:587` e `:634`; `e2e/alcance-do-valor.spec.ts:233` | ✅ |
| 4 | "Vale a partir de" e salvar como em EDF-03 | `src/components/form-recorrencia.test.tsx:595` a `:600` e `:791`; `e2e/editar-fixo.spec.ts:203` | ✅ |
| 5 | Grava também no mês pago ou acertado | `src/components/form-recorrencia.test.tsx:612` | ✅ |
| 6 | Valor igual: salva sem perguntar e sem mexer no mês | `src/components/form-recorrencia.test.tsx:620` e `:621` | ✅ |

### Edge cases

| Caso | Prova | Situação |
| --- | --- | --- |
| Vigência depois do mês aberto não mexe nele | `src/components/ciclo-do-fixo.test.tsx:364`; `src/components/form-recorrencia.test.tsx:668` | ✅ |
| Recusa no mês: alerta, digitado mantido, nova tentativa completa | `src/components/ciclo-do-fixo.test.tsx:381` a `:383`; `src/components/form-recorrencia.test.tsx:728` a `:739` | ✅ |
| Outra mudança no mesmo formulário pergunta de novo | `src/components/form-recorrencia.test.tsx:693`, `:699` e `:771`; `e2e/alcance-do-valor.spec.ts:255` | ✅ |
| A partir de outro mês: frase e campo de volta | `src/components/form-recorrencia.test.tsx:662` e `:670` | ✅ |
| Sem ocorrência, salvar mais de uma vez mantém o mês escolhido | `src/components/form-recorrencia.test.tsx:814` | ✅ |
| "Vale a partir de" vazio e "Só em" salva | `src/components/form-recorrencia.test.tsx:648` e `:649` | ✅ |
| Edição recusada não grava no mês | `src/components/form-recorrencia.test.tsx:835` e `:836` | ✅ |

---

## Sensor de discriminação

Doze falhas em `src/components/form-recorrencia.tsx`, uma por vez, só na cópia. Todas morreram nos testes de componente.

| # | Linha | Falha | Morreu? |
| --- | --- | --- | --- |
| M6 | `src/components/form-recorrencia.tsx:369` | ignora a recusa do mês | ✅ |
| M7 | `src/components/form-recorrencia.tsx:354` | "Só em" descarta as outras mudanças | ✅ |
| M8 | `src/components/form-recorrencia.tsx:366` | usa o mês aberto no lugar do escolhido | ✅ |
| M12 | `src/components/form-recorrencia.tsx:380` | a escolha não é limpa depois de salvar | ✅ |
| N1 | `src/components/form-recorrencia.tsx:379` | o "falta no mês" não é limpo | ✅ |
| N2 | `src/components/form-recorrencia.tsx:384` | "Vale a partir de" nunca volta ao mês aberto | ✅ (sobrevivia na rodada 2) |
| N3 | `src/components/form-recorrencia.tsx:412` | completar o mês diz "Nada mudou" | ✅ |
| N4 | `src/components/form-recorrencia.tsx:197` | qualquer valor conta como o que faltava | ✅ (sobrevivia na rodada 2) |
| N5 | `src/components/form-recorrencia.tsx:370` | a recusa de "Só em" vira "falta no mês" | ✅ |
| N6 | `src/components/form-recorrencia.tsx:400` | `>` vira `>=` na frase do outro mês | ✅ |
| N7 | `src/components/form-recorrencia.tsx:381` | o mês volta sempre, também sem ocorrência (é o H1) | ✅ |
| N8 | `src/components/form-recorrencia.tsx:381` | condição da ocorrência invertida | ✅ |

M1 a M5 e M9 a M11, em `alcance-do-valor.tsx`, `ciclo-do-fixo.tsx`, `form-recorrencia.tsx` e `painel-do-fixo.tsx`, morreram
na rodada 1 e não foram repetidas. M10 e M11 só morrem no e2e.

## Os commits que só mudam testes

- `184b434`: os testes de "Editar" esperam o botão voltar antes de clicar de novo. Nenhuma asserção mudou. No e2e do mês
  pago, a recarga da página deu lugar à espera do selo destravar; o mês continua conferido como pago depois de reabrir a
  tela (`e2e/alcance-do-valor.spec.ts:216`).
- `06e197b`: no CI, o Playwright também anota a falha no commit. Fora do CI nada muda. Não vi rodar no CI.

## Gate

- Componente (`ciclo-do-fixo`, `form-recorrencia`, `painel-do-fixo`): 114 passaram, 0 falharam. Eram 105 na rodada 1.
- `e2e/alcance-do-valor.spec.ts` e `e2e/editar-fixo.spec.ts`: 11 passaram, 0 falharam.
- **Não rodei**: `pnpm verify` (typecheck, lint, integração, build) nem os outros e2e.
- Falhas e sondas ficaram só na cópia, já restaurada. Na worktree, só este arquivo mudou.

## Próximo passo

AVF-01 e AVF-02 podem ir a Verified em `spec.md`. O1 e O3 esperam decisão do dono.
