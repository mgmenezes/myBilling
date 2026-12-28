# Valor do fixo: só neste mês ou daqui em diante — Specification

## Problem Statement

Mudar o valor de um fixo, por "Mudar valor" ou por "Editar", sempre vale de um mês em diante. Para
acertar só o mês aberto existe outro caminho, "Acertar o valor de {mês}", e quem abre "Mudar valor" não
fica sabendo dele. O dono pediu, em 2026-12-28, que toda mudança de valor pergunte se é só para o mês em
questão ou para seguir com o valor novo.

## Goals

- [x] Toda mudança de valor de um fixo pergunta se vale só no mês aberto ou daqui em diante
- [x] A resposta "daqui em diante" vale também no mês aberto, mesmo que ele já esteja pago ou acertado

## Out of Scope

| Feature | Reason |
| --- | --- |
| Mudar "Acertar o valor de {mês}" | Já diz no nome que é só do mês, e é o caminho do fixo encerrado |
| Escolher um conjunto de meses ("só janeiro e fevereiro") | Não pedido; cada mês se acerta nele |
| Mudar o valor de compra parcelada ou avulsa | O pedido é sobre os fixos |

---

## Assumptions & Open Questions

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --- | --- | --- | --- |
| Quando perguntar | Em toda mudança de valor de um fixo que tem ocorrência no mês aberto | Pedido do dono, 2026-12-28: "todas as vezes que eu alterar um valor fixo" | y |
| Opção marcada de início | Nenhuma | As duas são comuns, e a errada grava em silêncio | n (decisão do autor) |
| "Editar" também pergunta | Sim, só quando o valor muda | É outra porta para a mesma mudança | n (decisão do autor) |
| Mês aberto pago ou já acertado, com "daqui em diante" | O valor novo vale nele também, e ele continua pago | "Daqui em diante" a partir de um mês inclui o mês; sem isso ele ficaria com o valor antigo sem aviso | n (decisão do autor) |
| Meses seguintes já pagos ou acertados | Continuam como estão | Regra de FIXO-03: a vigência não passa por cima do que foi pago ou acertado | y |
| Falha no meio ("daqui em diante" grava em dois passos) | A recusa aparece em alerta, com o que foi digitado, e registrar de novo completa | As duas gravações repetidas dão o mesmo resultado | n (decisão do autor) |

**Open questions:** none - all resolved or logged above.

---

## User Stories

### P1: "Mudar valor" pergunta o alcance ⭐ MVP — AVF-01

**User Story**: Como quem administra os fixos da casa, quero dizer se o valor novo é só do mês que estou
vendo ou vale dali em diante, para acertar um mês diferente sem mudar os outros.

**Why P1**: É o pedido.

**Acceptance Criteria**

1. WHEN a pessoa abre "Mudar valor" de um fixo com ocorrência no mês aberto the sistema SHALL perguntar "Esse valor vale para quando?", com as opções "Só em {mês}" e "Daqui em diante", nenhuma marcada e sem o campo "Vale a partir de"
2. IF a pessoa ativa "Registrar" sem escolher, THEN the sistema SHALL mostrar o alerta "Escolha se o valor vale só em {mês} ou daqui em diante." e não gravar nada
3. WHEN a pessoa registra com "Só em {mês}" the sistema SHALL gravar o valor só na ocorrência do mês aberto, sem mudar o valor do fixo nem o dos outros meses
4. WHEN a pessoa escolhe "Daqui em diante" the sistema SHALL mostrar "Vale a partir de", preenchido com o mês aberto, e, ao registrar, gravar o valor do fixo a partir do mês escolhido, como em FIXO-03
5. WHEN a pessoa registra "Daqui em diante" a partir do mês aberto e a ocorrência dele está paga ou já acertada the sistema SHALL gravar o valor novo também nela e manter o estado de pagamento
6. WHILE o fixo não tem ocorrência no mês aberto the sistema SHALL mostrar "Vale a partir de" sem fazer a pergunta
7. WHILE a largura é de 360 px the sistema SHALL mostrar a pergunta sem rolagem horizontal, com cada opção com 44 px de altura ou mais

**Independent Test**: com uma conta de R$ 100,00 aberta de outubro a dezembro, R$ 130,00 "Só em Novembro de 2026" muda só novembro; R$ 150,00 "Daqui em diante" muda novembro e dezembro.

---

### P1: "Editar" faz a mesma pergunta ⭐ MVP — AVF-02

**User Story**: Como quem edita o fixo pelo formulário, quero a mesma pergunta quando mudo o valor, para
não mudar o ano inteiro sem querer.

**Why P1**: Sem ela, a mudança por "Editar" continuaria valendo daqui em diante sem perguntar.

**Acceptance Criteria**

1. WHEN o valor no formulário passa a ser diferente do vigente e o fixo tem ocorrência no mês aberto the sistema SHALL fazer a pergunta de AVF-01, sem opção marcada
2. IF a pessoa salva com o valor diferente sem escolher, THEN the sistema SHALL mostrar o alerta de AVF-01, AC 2, levar o foco à primeira opção e não gravar nada
3. WHEN a pessoa salva com "Só em {mês}" the sistema SHALL salvar os outros campos no fixo, manter o valor dele, gravar o valor novo só na ocorrência do mês e dizer "Alterações salvas. Só {mês} ficou com {valor}."
4. WHEN a pessoa escolhe "Daqui em diante" the sistema SHALL mostrar "Vale a partir de" e salvar como em EDF-03
5. WHEN a pessoa salva "Daqui em diante" a partir do mês aberto e a ocorrência dele está paga ou já acertada the sistema SHALL gravar o valor novo também nela
6. WHILE o valor é igual ao vigente the sistema SHALL salvar sem perguntar e sem mexer no valor do mês

**Independent Test**: em "Editar", mudar o valor para R$ 130,00 e salvar com "Só em Novembro de 2026" muda novembro e deixa outubro e dezembro em R$ 100,00.

---

## Edge Cases

- WHEN "Daqui em diante" é registrado a partir de um mês depois do aberto THEN the sistema SHALL deixar o mês aberto como está, pago ou não
- IF a gravação no mês é recusada THEN the sistema SHALL mostrar a recusa em alerta, manter o que foi digitado e, na nova tentativa, gravar o mês que faltou
- WHEN a pessoa muda o valor outra vez no mesmo formulário de "Editar" THEN the sistema SHALL perguntar de novo, sem opção marcada
- WHEN "Editar" salva "Daqui em diante" a partir de um mês depois do aberto THEN the sistema SHALL dizer "Alterações salvas. {valor} vale a partir de {mês}." e voltar o campo ao valor do mês aberto
- WHILE o fixo não tem ocorrência no mês aberto, WHEN a pessoa salva "Editar" mais de uma vez the sistema SHALL manter o mês escolhido em "Vale a partir de"
- IF a pessoa esvazia "Vale a partir de" e troca para "Só em {mês}" THEN the sistema SHALL salvar sem exigir o campo que saiu da tela
- IF a edição do fixo é recusada THEN the sistema SHALL não gravar o valor no mês

---

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| --- | --- | --- | --- |
| AVF-01 | P1: "Mudar valor" pergunta o alcance | Execute | Implemented: `ciclo-do-fixo.test.tsx` prova a pergunta sem opção marcada, AC 1, o alerta sem gravar, AC 2, a gravação só na ocorrência, AC 3, só na vigência, AC 4, nas duas com o mês protegido e só na vigência a partir de outro mês, AC 5, e a recusa em alerta; `painel-do-fixo.test.tsx`, o fixo já acertado, AC 5, e o sem ocorrência, AC 6; de ponta a ponta, `alcance-do-valor.spec.ts` prova os meses antes e depois nos ACs 2 a 5, com o mês acertado e com o pago, e a pergunta em 360 px, AC 7 |
| AVF-02 | P1: "Editar" faz a mesma pergunta | Execute | Implemented: `form-recorrencia.test.tsx` prova os ACs 1 a 6, as outras mudanças salvas junto com "Só em", o foco na pergunta, a segunda mudança que pergunta de novo, a vigência a partir de outro mês, a recusa do mês com a nova tentativa que completa, o "Vale a partir de" esvaziado e a edição recusada que não grava no mês; de ponta a ponta, `alcance-do-valor.spec.ts` prova os ACs 1 a 4, com a segunda mudança e com a pergunta à vista em 360 px, e `editar-fixo.spec.ts`, o AC 4 |

**Coverage:** 2 total, 2 implemented, 0 unmapped

---

## Success Criteria

- [x] Nenhuma mudança de valor de um fixo com ocorrência no mês grava sem a pessoa dizer o alcance
