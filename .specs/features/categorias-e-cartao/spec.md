# Categorias curtas no celular e Cartão em grupos — Specification

## Problem Statement

No celular, "Gastos por categoria" da Visão geral mostra todas as categorias do mês, cada uma em duas
linhas, e a seção vira uma rolagem longa antes de se chegar ao resto da tela. Em Lançamentos, o bloco
"Cartão de Crédito" lista parcelas e compras avulsas na mesma sequência, e não dá para ver de relance
quanto da fatura é parcela que já vinha e quanto é compra deste mês. O dono pediu as duas mudanças em
2026-12-28.

## Goals

- [x] Ver a composição do mês por categoria no celular sem rolar por todas elas
- [x] Ver no bloco do Cartão o que é parcela e o que é compra avulsa, com o subtotal de cada um

## Out of Scope

| Feature | Reason |
| --- | --- |
| Mudar "Gastos por categoria" a partir de 768 px | Resposta do dono: só no celular |
| Agrupar "Gastos do Mês" e "Entradas avulsas" | O pedido é sobre o Cartão |
| Recolher cada grupo do Cartão em separado | Não pedido nesta fatia; feito depois em `recolher-grupos-do-cartao` (RGC-01, AD-035) |
| Lembrar entre visitas se "Ver as outras" estava aberto | Não pedido; a seção abre curta |
| Filtrar a lista por "parcelado" ou "avulso" | Não pedido; os grupos já separam |

---

## Assumptions & Open Questions

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --- | --- | --- | --- |
| Categorias no celular | Uma faixa única dividida pelas cores das categorias, as 5 maiores numa linha cada, e um controle que abre o resto | Resposta do dono, 2026-12-28 | y |
| Onde vale | Só abaixo de 768 px | Resposta do dono, 2026-12-28 | y |
| Cartão | Dois grupos dentro do mesmo bloco, com subtítulo e subtotal, e o total da fatura no título do bloco | Resposta do dono, 2026-12-28 | y |
| Nomes dos grupos | "Parcelados" e "Avulsos" | São as palavras do pedido | n (decisão do autor) |
| Ordem dos grupos | "Parcelados" primeiro | A ordem em que o dono falou; a parcela é o que já estava decidido antes do mês começar | n (decisão do autor) |
| Bloco com um tipo só | Lista numa sequência, sem título de grupo | Sem os dois tipos não há o que separar: o subtotal repetiria o total do bloco, e a parcela já se reconhece pelo "2/4" ao lado do nome. No celular o título é uma linha a mais antes do primeiro lançamento | n (decisão do autor) |
| Primeira tela do celular pequeno | Com os dois grupos, o primeiro lançamento desce a altura do título, até 32 px. O de uma linha continua nos primeiros 640 px de uma tela de 360 px; o de descrição comprida, que quebra em três linhas, e vencido termina cerca de 20 px depois deles | CEL-02 AC 11 (`lancamentos-no-celular`) foi medido sem grupos; o título é o que o dono pediu, e encurtá-lo mais tiraria o subtotal | n (decisão do autor) |
| Texto do controle | "Ver as outras N", com a soma e a porcentagem delas ao lado; aberto, "Ver só as 5 maiores" | O número ao lado diz se vale a pena abrir | n (decisão do autor) |
| O que a faixa mostra | O que a lista mostra: fechada, as 5 maiores na cor de cada uma e o resto num segmento neutro só; aberta, um segmento por categoria | Cada segmento tem a linha dele logo abaixo, com a placa da mesma cor | n (decisão do autor) |
| Barra por categoria no celular | Sai; fica a faixa de cima e um ponto na cor ao lado do nome | É o que encurta a linha para uma só | n (decisão do autor) |
| Subtotal do grupo | "N · R$ total", sem "a pagar" | O que falta pagar já está no título do bloco, e a fatura se paga inteira | n (decisão do autor) |

**Open questions:** none - all resolved or logged above.

---

## User Stories

### P1: Gastos por categoria curto no celular ⭐ MVP — CCG-01

**User Story**: Como quem abre a Visão geral no celular, quero ver para onde foi o dinheiro do mês sem
rolar por todas as categorias.

**Why P1**: É a seção que mais alonga a Visão geral no celular.

**Acceptance Criteria**

1. WHILE a largura é menor que 768 px e o mês tem gasto the sistema SHALL mostrar, acima da lista, uma faixa única com um segmento para cada uma das 5 maiores categorias, do maior para o menor, na cor da categoria e com largura proporcional à parte dela no total do mês
2. WHILE a largura é menor que 768 px e o mês tem mais de 5 categorias the sistema SHALL fechar a faixa com um segmento neutro cuja largura é a parte somada das demais
3. WHILE a largura é menor que 768 px the sistema SHALL mostrar cada categoria numa linha só, com um ponto na cor dela, o nome, o valor e a porcentagem, com 44 px de altura ou mais e sem a barra própria
4. WHILE a largura é menor que 768 px e o mês tem mais de 5 categorias the sistema SHALL mostrar só as 5 maiores e, abaixo delas, um botão "Ver as outras N" com a soma e a porcentagem somada das demais, onde N é quantas ficaram de fora
5. WHEN a pessoa ativa "Ver as outras N" the sistema SHALL mostrar todas as categorias na mesma lista, do maior para o menor, trocar o botão para "Ver só as 5 maiores" e trocar o segmento neutro da faixa por um segmento de cada uma das demais, na cor dela
6. WHEN a pessoa ativa "Ver só as 5 maiores" the sistema SHALL voltar a mostrar só as 5 maiores, o botão "Ver as outras N" e o segmento neutro
7. WHILE o mês tem 5 categorias ou menos the sistema SHALL mostrar todas, sem o botão e sem o segmento neutro
8. The sistema SHALL manter cada linha como link para os lançamentos da categoria no mês (LST-04), com nome acessível formado só pelo nome, o valor e a porcentagem
9. The sistema SHALL esconder a faixa e os pontos de cor do leitor de tela, e dizer no botão se o resto está aberto
10. The sistema SHALL usar a cor neutra no ponto e no segmento de "Sem categoria" e de "Categoria removida"
11. WHILE a largura é de 768 px ou mais the sistema SHALL mostrar todas as categorias com a barra de cada uma, sem a faixa, sem os pontos e sem o botão
12. WHILE a largura é de 360 px e o mês tem mais de 5 categorias the sistema SHALL mostrar a seção fechada com no máximo 360 px de altura, do título ao botão, sem rolagem horizontal
13. WHILE a largura é menor que 768 px, IF o nome da categoria não cabe ao lado do valor, THEN the sistema SHALL cortar o nome com reticências e manter a linha única, com o valor e a porcentagem inteiros e o nome inteiro no nome acessível do link

**Independent Test**: em 390 px, com 8 categorias, a seção mostra a faixa, 5 linhas e "Ver as outras 3"; o toque no botão mostra as 8.

---

### P1: Cartão em dois grupos ⭐ MVP — CCG-02

**User Story**: Como quem confere a fatura, quero ver as parcelas separadas das compras avulsas, com o
subtotal de cada grupo.

**Why P1**: Hoje as duas coisas vêm misturadas, e o subtotal só existe somando de cabeça.

**Acceptance Criteria**

1. WHEN o bloco "Cartão de Crédito" tem parcela e compra avulsa the sistema SHALL listar as linhas em dois grupos dentro do bloco, "Parcelados" primeiro e "Avulsos" depois
2. The sistema SHALL pôr em "Parcelados" toda linha que é parcela de compra parcelada, e em "Avulsos" as demais linhas do bloco
3. The sistema SHALL mostrar ao lado do título de cada grupo a quantidade de linhas e a soma delas: "N · R$ total"
4. The sistema SHALL manter no título do bloco o resumo do bloco inteiro: "N · R$ total · K a pagar"
5. The sistema SHALL manter dentro de cada grupo a ordem escolhida em "Ordenar por"
6. IF o bloco só tem linha de um dos dois tipos, por não haver compra do outro ou por causa de busca ou filtro, THEN the sistema SHALL listar o bloco numa sequência só, sem título de grupo
7. The sistema SHALL manter "Gastos do Mês" e "Entradas avulsas" numa lista só, sem grupos
8. The sistema SHALL apresentar o título de cada grupo como cabeçalho das linhas dele para o leitor de tela, e os títulos das colunas uma vez só no bloco
9. WHILE a largura é de 360 px the sistema SHALL mostrar o título e o subtotal de cada grupo numa linha só, sem rolagem horizontal
10. WHILE a largura é de 360 px e o mês tem a linha de resumo "Fixos" e os dois grupos no Cartão the sistema SHALL mostrar o título do primeiro grupo com 32 px de altura ou menos, e o primeiro lançamento dele, de descrição de uma linha, inteiro dentro dos primeiros 640 px da página
11. WHILE a largura é de 1.280 px ou mais the sistema SHALL mostrar o título de cada grupo com 48 px de altura ou menos

**Independent Test**: num mês com duas parcelas e uma compra avulsa no cartão, o bloco mostra "Parcelados" com "2 · R$ soma" e "Avulsos" com "1 · R$ valor", e o título do bloco continua com o total dos três.

---

## Edge Cases

- WHEN o mês não tem gasto com categoria THEN the sistema SHALL mostrar o aviso de hoje, sem faixa e sem botão
- WHEN o bloco do Cartão não tem linha THEN the sistema SHALL mostrar "Nenhum lançamento neste bloco.", sem título de grupo
- WHEN a pessoa troca de mês com "Ver as outras" aberto THEN the sistema SHALL abrir o mês novo com a seção curta

---

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| --- | --- | --- | --- |
| CCG-01 | P1: Gastos por categoria curto no celular | Execute | Implemented: `maiores-categorias.test.ts` prova o corte em cinco e a soma das demais; `grafico-categorias.test.tsx`, os segmentos da faixa na ordem, na medida e na cor de cada categoria, o neutro do resto, o texto e o estado do botão, a lista inteira com os links, a faixa e as placas fora do leitor de tela e o mês sem categoria; de ponta a ponta, `categorias-e-cartao.spec.ts` prova em 390 px as cinco linhas à vista, a faixa de ponta a ponta nas proporções, a cor do segmento igual à da placa, a linha única de 44 px sem barra, o abrir e o fechar com a faixa acompanhando, o link da categoria que estava de fora, o mês com duas categorias e a troca de mês; em 360 px, a seção em até 360 px de altura sem rolagem horizontal, o nome comprido cortado com reticências numa linha só e o nome que cabe inteiro; em 767 px, a seção ainda curta, com linhas de 44 px e o nome que não cabe cortado; em 768 px, o mesmo nome inteiro; em 768 e 1.280 px, a seção inteira, com a barra de cada categoria e sem faixa, placa nem botão |
| CCG-02 | P1: Cartão em dois grupos | Execute | Implemented: `grupos-do-cartao.test.ts` prova a separação, a ordem dos grupos, o subtotal de cada um, a ordem recebida mantida e nenhum grupo quando falta um dos tipos; `tabela-lancamentos.test.tsx`, os dois títulos com quantidade e soma, as linhas de cada grupo, o resumo do bloco inteiro, o bloco com um tipo só numa sequência sem título, "Gastos do Mês" e "Entradas avulsas" sem grupo, o título como cabeçalho do grupo de linhas e as colunas uma vez só; de ponta a ponta, `categorias-e-cartao.spec.ts` prova os grupos com as linhas e os subtotais, "Ordenar por" valendo dentro de cada grupo, a busca que deixa um tipo só e tira os títulos, "Gastos do Mês" numa lista só, os títulos das colunas acima do primeiro grupo, o título com até 48 px em 1.280 px e, em 360 px, título e subtotal numa linha sem rolagem horizontal, o título com até 32 px e o primeiro lançamento nos primeiros 640 px |

**Coverage:** 2 total, 2 implemented, 0 unmapped

---

## Success Criteria

- [x] No celular, com mais de 5 categorias, "Gastos por categoria" cabe em 360 px de altura
- [x] No bloco do Cartão, o subtotal das parcelas e o das compras avulsas se leem sem somar
