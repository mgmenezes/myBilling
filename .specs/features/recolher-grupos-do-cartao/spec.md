# Recolher cada grupo do Cartão — Specification

## Problem Statement

O bloco "Cartão de Crédito" separa as linhas em "Parcelados" e "Avulsos" (CCG-02), mas só o bloco
inteiro recolhe. Num mês com muitas parcelas, é preciso rolar por todas para chegar às compras avulsas.
O dono pediu em 2026-12-28 que o grupo recolha como o bloco já recolhe.

## Goals

- [x] Fechar "Parcelados" ou "Avulsos" sem perder de vista o subtotal do grupo

## Out of Scope

| Feature | Reason |
| --- | --- |
| Agrupar ou recolher partes de "Gastos do Mês" e "Entradas avulsas" | Não têm grupos (CCG-02, AC 7) |
| Abrir sozinho o grupo fechado quando a busca acha algo nele | O bloco também não abre; decisão em aberto com o dono para os dois |

---

## Assumptions & Open Questions

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --- | --- | --- | --- |
| "Recuo" no pedido | Recolher pela seta, como em "Cartão de Crédito" | O pedido compara com o título do bloco e fala do tamanho da lista | n (leitura do autor) |
| Estado inicial | Os dois abertos | É como os blocos começam (LST-02, AC 5) | n (decisão do autor) |
| A escolha fica guardada | No mesmo cookie dos blocos, valendo para todos os meses | É como os blocos fazem (LST-02, AC 3) | n (decisão do autor) |

**Open questions:** none - all resolved or logged above.

---

## User Stories

### P1: Cada grupo recolhe pelo título ⭐ MVP — RGC-01

**User Story**: Como quem confere a fatura, quero fechar o grupo que já conferi, para chegar ao outro
sem rolar.

**Why P1**: É o pedido.

**Acceptance Criteria**

1. The sistema SHALL mostrar o título de cada grupo do Cartão como um botão com seta, que expõe `aria-expanded` e aponta para as linhas do grupo com `aria-controls`
2. WHEN a pessoa aciona o título de um grupo aberto the sistema SHALL esconder só as linhas dele, e mostrá-las de novo no acionamento seguinte
3. WHILE um grupo está fechado the sistema SHALL manter à vista o título e o subtotal dele, e o resumo do bloco inteiro no título do bloco
4. WHEN um grupo é aberto ou fechado the sistema SHALL guardar a escolha no cookie `blocos-recolhidos`, sem mudar a dos outros blocos e grupos, e o servidor SHALL desenhar o grupo já fechado na visita seguinte
5. WHILE não há cookie the sistema SHALL mostrar os dois grupos abertos
6. IF o bloco só tem linha de um dos dois tipos, THEN the sistema SHALL listar as linhas, mesmo que o grupo desse tipo esteja guardado como fechado
7. WHILE a largura é de 360 px the sistema SHALL dar ao título de cada grupo um alvo de toque de 44 px de altura, com os grupos abertos ou fechados, sem passar dos 32 px de altura do título do primeiro grupo aberto (CCG-02, AC 10)

**Independent Test**: em 360 px, tocar em "Parcelados" esconde as parcelas e sobe "Avulsos"; ao recarregar, o grupo continua fechado.

---

## Edge Cases

- WHEN o bloco inteiro é fechado e reaberto THEN the sistema SHALL manter cada grupo como estava

---

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| --- | --- | --- | --- |
| RGC-01 | P1: Cada grupo recolhe pelo título | Execute | Implemented: `blocos-recolhidos.test.ts` prova as chaves dos grupos; `tabela-lancamentos.test.tsx`, o botão, as linhas que somem e voltam, o subtotal, o cookie, o HTML do servidor e o bloco com um tipo só; `categorias-e-cartao.spec.ts`, em 360 px, o grupo que sobe, a recarga e o alvo de 44 px |

**Coverage:** 1 total, 1 implemented, 0 unmapped

---

## Success Criteria

- [x] Em 360 px, com os dois grupos fechados, o bloco do Cartão mostra o total e os dois subtotais juntos
