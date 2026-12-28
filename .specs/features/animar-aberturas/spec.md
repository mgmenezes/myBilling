# Movimento no que abre e fecha — Specification

## Problem Statement

Blocos, grupos do Cartão, "Ver as outras", "+N categorias" e o menu "⋯" trocam de estado num quadro só:
o conteúdo some ou aparece e o resto da página pula. Só a seta gira. O dono pediu animação nessas
transições em 2026-12-28: "ta tudo muito estatico e duro".

## Goals

- [x] Ver para onde o conteúdo foi e de onde veio, em tudo que abre e fecha na página

## Out of Scope

| Feature | Reason |
| --- | --- |
| A lista dos seletores (categoria, mês, filtros) | É do sistema: no iPhone quem a desenha e anima é o iOS. Animá-la exige trocar o seletor nativo por um próprio |
| Janelas de cadastro e de edição | Não são listas que abrem; o painel de filtros já sobe ao abrir |
| Animar o fechar do menu "⋯" | Fecha na hora, para não atrasar a ação seguinte |

---

## Assumptions & Open Questions

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --- | --- | --- | --- |
| "Dropdowns" | Blocos, grupos, "Ver as outras", "+N categorias" e o menu "⋯" | É o que abre e fecha na página e hoje não se move | n (leitura do autor) |
| Duração | 260 ms para o que tem altura, 180 ms para o que só aparece, na curva da troca de mês | Curto o bastante para não fazer esperar | n (decisão do autor) |

**Open questions:** none - all resolved or logged above.

---

## User Stories

### P1: Abrir e fechar com movimento ⭐ MVP — ANI-01

**User Story**: Como quem abre e fecha partes da lista, quero ver o conteúdo se revelar e o resto
acompanhar, para não perder o lugar.

**Why P1**: É o pedido.

**Acceptance Criteria**

1. WHEN a pessoa abre um bloco de Lançamentos, um grupo do Cartão ou "Ver as outras" the sistema SHALL revelar o conteúdo de cima para baixo, com o que vem embaixo descendo junto, até a posição final, sem salto
2. WHEN a pessoa fecha um deles the sistema SHALL mudar `aria-expanded` e a seta na hora, recolher o conteúdo de baixo para cima com o que vem embaixo subindo junto, e só então tirá-lo da tela
3. WHEN a pessoa aciona o botão de novo antes de a animação terminar the sistema SHALL voltar do ponto em que está
4. WHILE a pessoa pede menos movimento no aparelho the sistema SHALL trocar o estado na hora, sem animação
5. WHEN a página carrega the sistema SHALL mostrar cada bloco e grupo já no estado guardado, sem animação

### P1: O que aparece por um toque — ANI-02

**User Story**: Como quem toca no "⋯" ou em "+N categorias", quero ver o que apareceu surgir do lugar
do toque.

**Why P1**: Faz parte do pedido.

**Acceptance Criteria**

1. WHEN a pessoa abre o menu "⋯" the sistema SHALL fazê-lo aparecer descendo até o lugar dele
2. WHEN a pessoa abre ou fecha "+N categorias" e a coleção muda de altura the sistema SHALL mover junto o que vem embaixo, e os chips novos SHALL surgir

**Independent Test**: em Lançamentos, fechar "Parcelados" e ver "Avulsos" e "Gastos do Mês" subirem sem pular.

---

## Edge Cases

- WHEN a pessoa sai da página no meio do movimento THEN the sistema SHALL cancelá-lo

---

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| --- | --- | --- | --- |
| ANI-01 | P1: Abrir e fechar com movimento | Execute | Implemented: `use-abertura.test.tsx` prova o estado na hora, a saída no fim, a volta do meio do caminho, o movimento reduzido, a carga sem animação e o cancelamento; `animar-aberturas.spec.ts` lê a tela a cada quadro em 390 e 1.280 px |
| ANI-02 | P1: O que aparece por um toque | Execute | Implemented: `animar-aberturas.spec.ts` prova o menu surgindo e a lista que acompanha "+N categorias" |

**Coverage:** 2 total, 2 implemented, 0 unmapped

---

## Success Criteria

- [x] Nenhum bloco, grupo ou lista de categorias muda de tamanho num quadro só, salvo com movimento reduzido
