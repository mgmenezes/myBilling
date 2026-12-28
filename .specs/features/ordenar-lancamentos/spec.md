# Ordenar lançamentos e mostrar o cartão — Specification

## Problem Statement

A lista de Lançamentos só vem por data, e quase tudo que chega da planilha tem a data no dia 1: na
prática, ordem nenhuma. O dono pediu, em 2026-12-23, para ver primeiro as parcelas que estão
acabando, para ordenar por nome, e para saber em qual cartão cada compra está, porque há mais de um.

## Goals

- [ ] Ver num toque quais parcelas acabam neste mês, no próximo e assim por diante
- [ ] Achar um lançamento pelo nome correndo o olho
- [ ] Saber em qual cartão está cada compra sem usar o filtro

## Out of Scope

| Feature | Reason |
| --- | --- |
| Ordenar tocando no título da coluna | O dono escolheu o seletor; no celular a lista não tem títulos |
| Ordenar por valor, pessoa ou cartão | Não pedido |
| Mostrar o meio de pagamento em Entradas, Fixos e Gastos do Mês | O dono escolheu só o bloco do cartão |
| Trocar o cartão de uma compra pela linha | É edição de compra (`editar-lancamentos/context.md`) |
| Ordenar outras telas (Todo mês, Cadastros, Visão geral) | O pedido é de Lançamentos |

---

## Assumptions & Open Questions

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --- | --- | --- | --- |
| Onde se escolhe | Seletor "Ordenar por", junto dos filtros, para todos os blocos | Resposta do dono, 2026-12-23 | y |
| Ordem ao abrir | A última usada neste aparelho, em todos os meses; Data na primeira vez | Resposta do dono, 2026-12-23 | y |
| Compra à vista em "Parcelas acabando" | No fim, por nome | Resposta do dono, 2026-12-23 | y |
| Onde mostrar o cartão | Coluna "Cartão" ao lado da categoria, só no bloco Cartão de Crédito; no celular, uma linha | Resposta do dono, 2026-12-23 | y |
| "Parcelas acabando" nos blocos sem parcela | Por nome | É a mesma regra da compra à vista. A exceção é a compra parcelada na conta, em Gastos do Mês: ela segue a regra das parcelas | n (decisão do autor) |
| Empate no número de parcelas que faltam | Por nome | Determinístico e fácil de achar | n (decisão do autor) |
| Empate de nome | A ordem de hoje: data e, no mesmo dia, o identificador do registro, que é fixo mas não é a ordem de criação | A ordem não pode mudar a cada carga | n (decisão do autor) |
| Nome com número | "Compra 2" antes de "Compra 10" | É como uma pessoa ordena | n (decisão do autor) |
| Onde a escolha mora | Cookie `ordem-dos-lancamentos`, de um ano, como os blocos recolhidos | O servidor já entrega a lista na ordem, sem reordenar diante da pessoa | n (decisão do autor) |
| A ordem conta como filtro | Não: não entra em "com N filtros" nem em "Limpar" | Não esconde nada | n (decisão do autor) |
| Largura das colunas no bloco do cartão, a partir de 1.280 px | Cartão com 104 px (144 px a partir de 1.640 px) em letra de 13 px, e seletor de categoria com 144 px em vez de 176 | Medido: com a coluna mais larga, a parcela vencida de 11 letras e R$ 1.234,56 quebrava em duas linhas (de 45 para 54 px) | n (decisão do autor) |
| Entre 768 e 1.279 px | O nome do cartão vai embaixo da categoria, e não numa coluna | Medido: em 1.024 px, com a coluna e o campo do valor aberto, a página rolava 26 px para o lado | n (decisão do autor) |

**Open questions:** none - all resolved or logged above.

---

## User Stories

### P1: Ordenar a lista ⭐ MVP — ORD-01

> **Completado, para o bloco do Cartão, por CCG-02** (`categorias-e-cartao`, AD-033), em 2026-12-28: o
> bloco lista "Parcelados" e depois "Avulsos", e a ordem escolhida vale dentro de cada grupo.

**User Story**: Como quem confere o mês, quero escolher a ordem da lista, para ver o que está acabando ou achar pelo nome.

**Why P1**: É o pedido.

**Acceptance Criteria**

1. WHEN a ordem é "Parcelas acabando" THEN o sistema SHALL listar, em cada bloco, as parcelas da que tem menos parcelas depois dela para a que tem mais: última, faltam 1, faltam 2 e assim por diante
2. WHEN a ordem é "Parcelas acabando" e duas parcelas têm o mesmo número de restantes THEN o sistema SHALL listá-las por nome
3. WHEN a ordem é "Parcelas acabando" THEN o sistema SHALL listar os lançamentos sem parcela depois de todas as parcelas, por nome
4. WHEN a ordem é "Nome (A a Z)" THEN o sistema SHALL listar por descrição em ordem alfabética do português, sem distinguir maiúscula nem acento
5. IF dois lançamentos empatam na ordem escolhida THEN o sistema SHALL mantê-los na ordem de "Data", que é sempre a mesma de uma carga para outra
6. WHEN a ordem é "Data" THEN o sistema SHALL listar como hoje, da data mais antiga para a mais nova
7. The sistema SHALL oferecer, no cartão de filtros, o seletor "Ordenar por" com "Data", "Parcelas acabando" e "Nome (A a Z)", nessa ordem. **Abaixo de 768 px ele fica no painel "Filtros"** (CEL-02, `lancamentos-no-celular`)
8. WHEN a pessoa escolhe uma ordem THEN o sistema SHALL reordenar a lista sem mudar filtro, total nem contagem
9. WHEN a lista é aberta de novo, em qualquer mês, no mesmo aparelho THEN o sistema SHALL usar a última ordem escolhida
10. IF nenhuma ordem foi escolhida, ou o que está guardado não é uma ordem conhecida, THEN o sistema SHALL usar "Data"
11. WHEN a lista está filtrada THEN o sistema SHALL aplicar a ordem ao que sobrou do filtro

**Independent Test**: com parcelas 4/4, 3/4 e 1/4 e uma compra à vista no cartão, "Parcelas acabando" as mostra nessa ordem; recarregar em outro mês mantém a escolha.

---

### P1: Mostrar o cartão ⭐ MVP — ORD-02

**User Story**: Como quem tem mais de um cartão, quero ver em qual deles está cada compra.

**Why P1**: É o pedido.

**Acceptance Criteria**

1. WHILE a largura é de 1.280 px ou mais THE sistema SHALL mostrar, no bloco Cartão de Crédito, a coluna "Cartão" entre Categoria e Data, com o nome do cartão de cada linha
2. WHILE a largura é menor que 768 px THE sistema SHALL mostrar o nome do cartão numa linha própria do cartão do lançamento
3. WHILE a largura é de 768 a 1.279 px THE sistema SHALL mostrar o nome do cartão embaixo da categoria
4. The sistema SHALL não mostrar o cartão nos blocos Entradas, Fixos e Gastos do Mês
5. WHEN o cartão da compra está arquivado THEN o sistema SHALL mostrar o nome dele
6. WHILE a largura é de 1.024, 1.280 ou 1.440 px THE tabela do Cartão SHALL caber na coluna de conteúdo (LST-05 AC 3)
7. WHILE a largura é de 1.280 px ou mais, com ponteiro fino, THE linha do Cartão SHALL medir até 48 px, inclusive com nome de cartão comprido, parcela vencida e valor de milhar (DENS-01 AC 1)

**Independent Test**: com compras em dois cartões, cada linha do bloco diz o cartão certo, em 360 e em 1.280 px.

---

## Edge Cases

- WHEN o nome do cartão não cabe na coluna THEN o sistema SHALL cortá-lo com reticências, com o nome inteiro no `title`
- WHEN a ordem guardada mudou em outra aba e a lista chega nela THEN o seletor SHALL mostrar a ordem da lista
- Descrição longa: quebra linha, como já valia (DENS-01). Medido com 20 letras, vencida, "2/12 · faltam 10" e
  R$ 1.234,56: 54 px de 1.280 a 1.580 px, onde antes media 45, e 45 px a partir de 1.600 px. A de 29 letras,
  R$ 123,45, a vencer, também passa de 45 para 54 px, de 1.280 a 1.536 px

## O que esta fatia substitui

- DENS-01 AC 6 e LST-05: as colunas do bloco Cartão de Crédito passam a ser Descrição, Categoria,
  Cartão, Data, Situação e Valor. As dos outros blocos não mudam.
- LST-05 AC 5: a largura do seletor de categoria continua fixa, mas passa de 176 para 144 px no bloco
  Cartão de Crédito a partir de 1.280 px. Nos outros blocos e larguras, continua com 176 px.

---

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| --- | --- | --- | --- |
| ORD-01 | P1: Ordenar a lista | Execute | Verified |
| ORD-02 | P1: Mostrar o cartão | Execute | Verified |

**Coverage:** 2 total, 2 mapeados nos passos abaixo, 0 sem mapa.

## Passos

1. Ordem: `src/application/mes/ordenar-lancamentos.ts`, `src/components/seletor-de-ordem.tsx`, página: ORD-01
2. Cartão na linha: `src/components/tabela-lancamentos.tsx`, página: ORD-02

---

## Success Criteria

- [ ] As parcelas que acabam no mês aparecem no alto do bloco com uma escolha, feita uma vez só
- [ ] Nenhuma compra do cartão exige abrir filtro ou cadastro para saber em qual cartão está
