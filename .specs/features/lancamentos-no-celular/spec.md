# Lançamentos no celular — Specification

## Problem Statement

No iPhone, a lista de Lançamentos começa depois de uma tela inteira de filtros, e cada lançamento ocupa
um cartão alto, com os dados empilhados sem alinhamento: cabem dois por tela. Além disso, tocar em
qualquer campo aproxima a página, que fica cortada e deslocada para o lado. O dono pediu em 2026-12-24
para melhorar os filtros e os cartões.

## Goals

- [x] Ver os lançamentos na primeira tela, sem rolar pelos filtros
- [x] Ler cada lançamento em três linhas alinhadas, com valor à direita
- [x] Nenhum campo do app aproximar a página ao ser tocado

## Out of Scope

| Feature | Reason |
| --- | --- |
| Mudar Lançamentos a partir de 768 px | O pedido é sobre o celular |
| Mostrar a conta também fora do bloco do Cartão | ORD-02 AC 4: só a compra no cartão diz onde foi feita |
| Filtrar por mais de uma categoria | Não pedido; a URL guarda uma só (LST-01) |
| Gestos de arrastar para pagar ou excluir | Não pedido |

---

## Assumptions & Open Questions

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --- | --- | --- | --- |
| Filtros | Busca e botão "Filtros" numa linha; categorias numa faixa que desliza; Pessoa, Meio, Situação e Ordenar por num painel que sobe de baixo | Resposta do dono, 2026-12-24 | y |
| Lançamento | Linha compacta, sem caixa, com divisória fina | Resposta do dono, 2026-12-24 | y |
| Blocos vazios | Somem com busca ou filtro; sem filtro, os quatro aparecem | Resposta do dono, 2026-12-24 | y |
| Onde começa o "celular" | Abaixo de 768 px, onde a tabela já deixava de ser tabela | Um limiar só para a tela inteira | n (decisão do autor) |
| Número no botão "Filtros" | Só os filtros que moram no painel: Pessoa, Meio e Situação | Busca e categoria já estão à vista; o número diz o que está escondido | n (decisão do autor) |
| "Limpar" do painel | Limpa só Pessoa, Meio e Situação. "Limpar filtros", fora dele, limpa tudo | O botão desfaz o que está ao lado dele | n (decisão do autor) |
| "+N categorias" | Continua no fim da faixa | LST-01 AC 4 já verificado; as seis maiores vêm primeiro | n (decisão do autor) |
| "Filtros" da barra compacta | No celular abre o painel direto, em vez de rolar até o cartão | Rolar e focar a busca abriria o teclado, e os seletores não estão mais lá | n (decisão do autor) |
| Resumo do bloco no celular | Numa segunda linha, alinhada ao título, com "a pagar" | "Cartão de Crédito" e o resumo não cabem lado a lado em 360 px, e tirar "a pagar" perderia informação | n (decisão do autor) |
| "Todos" em Meio de pagamento | Era "Todas" | Concorda com "meio" | n (decisão do autor) |
| Dica da busca | "Ex.: mercado", em toda largura | A lista de exemplos de antes era cortada no celular | n (decisão do autor) |
| Zoom ao tocar num campo | Texto de 16 px em todo campo, com toque ou abaixo de 768 px. O zoom da pessoa continua livre | O iPhone aproxima campo com texto menor que 16 px; travar o zoom prejudica quem precisa dele | n (decisão do autor) |

**Open questions:** none - all resolved or logged above.

---

## User Stories

### P1: Nenhum campo aproxima a página ⭐ MVP — CEL-01

**User Story**: Como quem usa o app no iPhone, quero tocar num campo sem a página aproximar e sair do lugar.

**Why P1**: É o que deixa a tela cortada nas capturas do dono, em qualquer página.

**Acceptance Criteria**

1. WHILE o ponteiro é de toque, em qualquer largura, the sistema SHALL mostrar todo campo de texto, data, seletor e área de texto do app com texto de 16 px ou mais
2. WHILE a largura é menor que 768 px the sistema SHALL fazer o mesmo, com qualquer ponteiro
3. WHILE o ponteiro é fino e a largura é de 768 px ou mais the sistema SHALL manter o tamanho de texto que cada campo já tem
4. The sistema SHALL deixar a pessoa ampliar a página com os dedos

**Independent Test**: em 390 px, com toque, medir o texto de todos os campos de Lançamentos, da janela de cadastro, de Todo mês, de Cadastros e de Simular.

---

### P1: Filtros que cabem no alto ⭐ MVP — CEL-02

**User Story**: Como quem abre a lista no celular, quero ver os lançamentos logo, com os filtros à mão.

**Why P1**: É o pedido.

**Acceptance Criteria**

1. WHILE a largura é menor que 768 px the sistema SHALL mostrar a busca e o botão "Filtros" na mesma linha, e não SHALL mostrar os seletores Meio de pagamento, Pessoa, Situação e Ordenar por fora do painel
2. WHILE a largura é menor que 768 px the sistema SHALL mostrar os chips de categoria numa linha só, que desliza para o lado sem a página rolar na horizontal
3. WHEN há uma categoria escolhida THEN o sistema SHALL deixar o chip dela à vista na faixa
4. WHEN "Filtros" é acionado THEN o sistema SHALL abrir um painel preso embaixo da tela com os quatro seletores, "Limpar" e "Ver N lançamentos"
5. WHEN um seletor do painel muda THEN o sistema SHALL aplicar o filtro na hora, com o painel aberto, e "Ver N lançamentos" SHALL dizer quantos restaram, no singular quando é um
6. WHEN dois seletores mudam em seguida, antes de a lista responder, THEN o sistema SHALL aplicar os dois
7. WHEN "Ver N lançamentos", o "Fechar" ou o `Escape` é acionado THEN o sistema SHALL fechar o painel, manter os filtros e devolver o foco ao botão que o abriu
8. WHILE há filtro de Pessoa, Meio ou Situação the botão "Filtros" SHALL dizer quantos são, também para leitor de tela
9. WHEN "Limpar" é acionado no painel THEN o sistema SHALL tirar Pessoa, Meio e Situação e manter a busca, a categoria e a ordem
10. WHILE a largura é menor que 768 px, com a barra compacta à vista, WHEN o "Filtros" dela é acionado THEN o sistema SHALL abrir o mesmo painel
11. WHILE a largura é de 360 px, num mês com lançamentos, the sistema SHALL mostrar o primeiro lançamento inteiro dentro dos primeiros 640 px da página
12. WHILE a largura é de 768 px ou mais the sistema SHALL manter os quatro seletores à vista no cartão e não mostrar o botão "Filtros" nele

> **Ressalva ao AC 11, por CCG-02** (`categorias-e-cartao`, AD-033), em 2026-12-28: quando o bloco do
> Cartão tem parcela e compra avulsa, o título do primeiro grupo ocupa uma linha a mais, de até 32 px,
> antes do primeiro lançamento. O lançamento de uma linha continua nos primeiros 640 px (CCG-02, AC 10);
> o de descrição comprida, que quebra em três linhas, e vencido termina cerca de 20 px depois deles.
> Com um tipo só no bloco, o AC 11 vale como foi medido.

**Independent Test**: em 390 px, abrir "Filtros", escolher Pessoa e Situação, ler "Ver N lançamentos", fechar: a lista tem N lançamentos e o botão diz 2.

---

### P1: Linha compacta ⭐ MVP — CEL-03

**User Story**: Como quem confere o mês no celular, quero bater o olho no nome e no valor de cada lançamento.

**Why P1**: É o pedido.

**Acceptance Criteria**

1. WHILE a largura é menor que 768 px the sistema SHALL mostrar cada lançamento em três linhas: descrição e valor; data e, no bloco do Cartão, o cartão; categoria, situação e "⋯"
2. WHILE a largura é menor que 768 px the valores do bloco SHALL terminar na mesma margem direita
3. WHILE a largura é menor que 768 px the sistema SHALL separar os lançamentos por uma linha fina, sem caixa em volta de cada um
4. WHILE a largura é de 390 px the linha de um lançamento de nome curto SHALL medir até 112 px de altura
5. WHILE a largura é menor que 768 px the categoria, o selo, o "⋯" e o valor SHALL ter área de toque de 44 px de altura ou mais (TOQUE-01)
6. WHILE a largura é de 360 ou 390 px, com nome comprido, parcela vencida ou o campo do valor aberto, the sistema SHALL não rolar a página na horizontal nem sobrepor textos da linha
7. WHILE a largura é menor que 768 px the resumo de cada bloco SHALL ficar embaixo do título, alinhado com o texto dele
8. WHILE a largura é menor que 640 px the botão de cadastro SHALL mostrar "+ Novo" na linha do título da página, com o nome acessível "+ Novo lançamento"
9. WHILE a largura é de 768 px ou mais the sistema SHALL manter a tabela como está

**Independent Test**: em 390 px, uma parcela vencida no cartão e um gasto avulso: três linhas cada, valores alinhados à direita.

---

### P1: Só os blocos com resultado ⭐ MVP — CEL-04

> **AC 2 substituído por FTM-01 e FTM-02** (`fixos-em-todo-mes`, AD-032), em 2026-12-24: sem filtro,
> Lançamentos mostra "Cartão de Crédito" e "Gastos do Mês", "Entradas avulsas" só com conteúdo, e os
> fixos em linhas de resumo. A regra do AC 1 vale também para as linhas de resumo.

**User Story**: Como quem procura um lançamento, quero ver só o que achei.

**Why P1**: O dono escolheu.

**Acceptance Criteria**

1. WHILE há busca ou filtro, em qualquer largura, the sistema SHALL mostrar só os blocos com algum lançamento
2. WHILE não há busca nem filtro the sistema SHALL mostrar os quatro blocos, inclusive os vazios
3. IF a busca ou o filtro não acha nada THEN o sistema SHALL mostrar a mensagem de nenhum resultado, sem blocos (LANC-03)

**Independent Test**: buscar uma compra do cartão deixa só "Cartão de Crédito" na lista.

---

## Edge Cases

- WHEN a tela passa de 768 px com o painel aberto (celular deitado) THEN o painel SHALL continuar funcionando, e fechá-lo SHALL devolver os seletores ao cartão
- WHILE a pessoa pede menos movimento the painel SHALL aparecer sem animação
- WHILE a lista ainda responde a um filtro the painel SHALL mostrar a escolha nova no seletor, e não a antiga

## O que esta fatia substitui

- LST-01 AC 4, abaixo de 768 px: os chips deslizam em vez de quebrar linha. "+N categorias" continua
- LST-03 AC 5, abaixo de 768 px: "Filtros" abre o painel em vez de levar ao cartão
- UI-01 AC 5 e ENTR-02: os quatro blocos aparecem sempre **quando não há filtro**
- ORD-01 AC 7, abaixo de 768 px: "Ordenar por" fica no painel

---

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| --- | --- | --- | --- |
| CEL-01 | P1: Nenhum campo aproxima a página | Execute | Verified (`validation.md`, rodada 2, 2026-12-24) |
| CEL-02 | P1: Filtros que cabem no alto | Execute | Verified (`validation.md`, rodada 2, 2026-12-24) |
| CEL-03 | P1: Linha compacta | Execute | Verified (`validation.md`, rodada 2, 2026-12-24) |
| CEL-04 | P1: Só os blocos com resultado | Execute | Verified (`validation.md`, rodada 2, 2026-12-24) |

**Coverage:** 4 requisitos, todos com teste previsto.

---

## Success Criteria

- [x] O primeiro lançamento aparece na primeira tela de um celular de 360 px
- [x] Seis ou mais lançamentos cabem numa tela de 390 × 844 px
