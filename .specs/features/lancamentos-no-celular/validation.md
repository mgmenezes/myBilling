# Lançamentos no celular — Validação

## Validation: lancamentos-no-celular — **PASS** ✅

**Data**: 2026-12-24, rodada 2
**Spec**: `.specs/features/lancamentos-no-celular/spec.md`
**Intervalo do diff**: `66bad39..08b56b8` (nesta rodada, `bbde096..08b56b8`)
**Verifier**: subagente independente (autor ≠ verificador)

A rodada 1 deu FAIL por G1 e G2. O commit `08b56b8` resolve de G1 a G8 no comportamento, e os 28 critérios têm teste
com o valor que a spec manda. Sobram duas lacunas baixas, que não bloqueiam.

---

## Lacunas abertas, nenhuma bloqueia

### R1 (baixa, comportamento): o foco ainda se perde se o painel for fechado antes de a lista responder

`src/components/filtros-de-lancamentos.tsx:83`. Em 390 px, com a resposta atrasada em 1,2 s: rolar até o fim, "Filtros"
na barra, escolher o Meio que deixa 1 lançamento e tocar em "Ver lançamentos" sem esperar. O foco volta ao botão da
barra, que ainda está lá, e o AC 7 se cumpre nesse instante. Quando a lista chega e encurta, a barra some com o botão, e
o foco cai no `body`. O teste em `e2e/lancamentos-no-celular.spec.ts:384` espera "Ver 1 lançamento" antes de fechar.

**Correção possível**: na barra compacta, ao sumir com o foco dentro dela, passá-lo ao cartão.

### R2 (baixa, teste): o teste do filtro tirado na barra passa mesmo sem o provedor compartilhado

`e2e/lancamentos-no-celular.spec.ts:432`. `toHaveValue("")` insiste por até 5 s, e a resposta chega em 1,2 s: o teste
espera a URL mudar e deixa de medir a escolha antes da resposta. Com a barra num provedor próprio (N5), os 15 testes
passam, e a sonda sem espera mostra o defeito de volta: painel com "Pendente" e URL com `situacao=PENDENTE`.

**Correção possível**: ler o valor uma vez, com `expect(await ….inputValue()).toBe("")`, ou conferir antes que a URL
ainda tem `situacao`.

### Já existia antes desta fatia

- Buscar e trocar de mês em menos de 250 ms: a busca sai depois do toque e cancela a troca de mês. Igual em `66bad39`.
- Tablet com toque em pé: Lançamentos rola na horizontal, até 167 px em 768 e 115 px em 820.
- Bloco recolhido continua recolhido durante a busca: aparece só o título com a contagem, e não o lançamento.

---

## Rodada 2: o que foi corrigido

| Lacuna da rodada 1 | Conferido no app, em `08b56b8` | Resultado |
| --- | --- | --- |
| G1, valor do fixo com 36 px de toque | 47 px em três pontos do valor, previsto e confirmado, em 360 e 390 px | ✅ |
| G2, foco perdido ao fechar o painel | Vai para "Filtros" do cartão; ao girar, para a busca | ✅, com o resto em R1 |
| G3, busca em dobro | Um pedido por termo com a resposta atrasada | ✅ |
| G4, filtro tirado na barra volta | Sem esperar: painel em "Todas" e URL só com o Meio | ✅, teste fraco (R2) |
| G5, nota sobre o "⋯" com erro na categoria | A nota fica embaixo do valor, sem cobrir nada, previsto e confirmado | ✅ |
| G6, cinco sobreviventes | Os cinco morrem | ✅ |
| G7, sem teste do movimento reduzido e da ordem | Testes em `:449` e `:437` | ✅ |
| G8, moldura ao passar o mouse, "Todos", comentário | Borda transparente medida; registro na spec; comentário refeito | ✅ |

### O provedor e o `useEffectEvent`: procurei defeito novo e não achei

Sondas em 390 px, com a resposta atrasada:

| Situação | Resultado |
| --- | --- |
| Digitar "Compra A" tecla a tecla, em cinco ritmos (120 a 400 ms) e atrasos (100 a 1.200 ms) | ✅ Nenhuma letra perdida; campo, URL e lista iguais |
| Apagar durante a espera de 250 ms, e com a navegação em curso | ✅ Lista inteira de volta |
| "Limpar filtros" na espera, e com a navegação em curso | ✅ Tudo limpo, sem a busca voltar |
| Trocar de mês com categoria ou busca já navegando | ✅ Abre o outro mês, sem filtro |
| Voltar, avançar e buscar de novo | ✅ O campo acompanha a URL |
| Buscar na barra, apagar nela, buscar no cartão | ✅ Os dois campos acompanham |

---

## Critérios de aceite

`e2e` é `e2e/lancamentos-no-celular.spec.ts`, `filtros.test` é `src/components/filtros-de-lancamentos.test.tsx`,
`tabela.test` é `src/components/tabela-lancamentos.test.tsx`.

### CEL-01: nenhum campo aproxima a página

| AC | Resultado definido na spec | `arquivo:linha` e asserção | Resultado |
| --- | --- | --- | --- |
| 1 | Toque, qualquer largura: 16 px ou mais | `e2e/lancamentos-no-celular.spec.ts:233`, `:242`, `:245` em 390 px, em sete páginas; `:258` em 1.280 px, lista vazia de campos menores | ✅ |
| 2 | Abaixo de 768 px, qualquer ponteiro | e2e `:268`, 767 px com mouse | ✅ |
| 3 | Ponteiro fino, 768 px ou mais: tamanho de antes | e2e `:271` `15px` e `:272` `13px` | ✅ |
| 4 | A pessoa pode ampliar | e2e `:248` sem `user-scalable` nem `maximum-scale` | ✅ |

### CEL-02: filtros que cabem no alto

| AC | Resultado definido na spec | `arquivo:linha` e asserção | Resultado |
| --- | --- | --- | --- |
| 1 | Busca e "Filtros" na mesma linha, nenhum seletor fora | e2e `:286`, `:287`, `:289` `toHaveCount(0)`; em 767 px, `:476` e `:477` | ✅ |
| 2 | Chips numa linha que desliza | e2e `:296` um só topo, `:297` e `:298` | ✅ |
| 3 | Chip escolhido à vista | e2e `:310` `toBeInViewport({ ratio: 1 })` | ✅ |
| 4 | Painel embaixo, quatro seletores, "Limpar" e "Ver N" | e2e `:320` termina em 844; filtros.test `:374` a `:376` | ✅ |
| 5 | Filtra na hora, aberto, com a contagem e o singular | e2e `:325`, `:327`, `:330`, e `:365` durante a espera; filtros.test `:390` | ✅ |
| 6 | Dois seguidos valem os dois | e2e `:366`; categoria e busca, `:418`; um pedido por termo, `:406` | ✅ |
| 7 | Fecha, mantém os filtros, foco em quem abriu | e2e `:333` a `:336`, `:344`, `:380`; sem o botão que abriu, `:394` e `:467` | ✅ ao fechar; ver R1 |
| 8 | Diz quantos, também para leitor de tela | e2e `:334` nome "Filtros 2 ativos"; filtros.test `:350`, `:355`, `:362` | ✅ |
| 9 | "Limpar" tira os três, mantém busca, categoria e ordem | e2e `:340`, e a ordem em `:443` e `:446`; filtros.test `:403` | ✅ |
| 10 | "Filtros" da barra abre o mesmo painel | e2e `:378` e `:381`; `src/components/barra-de-filtros-compacta.test.tsx:298` | ✅ |
| 11 | 360 px: primeiro lançamento até 640 px | e2e `:485` | ✅, com folga de 1,5 px (638,5) |
| 12 | 768 px ou mais: seletores no cartão, sem o botão | e2e `:493` e `:494` | ✅ |

### CEL-03: linha compacta

| AC | Resultado definido na spec | `arquivo:linha` e asserção | Resultado |
| --- | --- | --- | --- |
| 1 | Três linhas, na ordem dada | e2e `:526` a `:533`, em 360 e 390 px | ✅ |
| 2 | Valores na mesma margem direita | e2e `:542` um só valor, `largura - 16` | ✅ |
| 3 | Linha fina, sem caixa | e2e `:548` `["0px", "1px", "0px"]` | ✅ |
| 4 | Até 112 px em 390 px | e2e `:627` | ✅, 101 px |
| 5 | Categoria, selo, "⋯" e valor com 44 px | e2e `:636`; valor do avulso e do fixo, `:653` | ✅, 47 px medidos |
| 6 | Sem rolagem nem sobreposição | e2e `:534`, `:561` a `:563`, `:576`, `:592`, `:614` a `:617` | ✅ |
| 7 | Resumo embaixo do título, alinhado | e2e `:679` e `:680` | ✅ |
| 8 | "+ Novo" na linha do título, nome inteiro | e2e `:689` a `:694`; `src/components/dialogo-de-cadastro.test.tsx:191` | ✅, também em 320 e 360 px |
| 9 | 768 px ou mais: tabela como está | e2e `:703` a `:710`, e a comparação de imagens abaixo | ✅ |

### CEL-04: só os blocos com resultado

| AC | Resultado definido na spec | `arquivo:linha` e asserção | Resultado |
| --- | --- | --- | --- |
| 1 | Com filtro, só blocos com lançamento | e2e `:725`, em 390 e 1.280 px; `src/components/tabela-lancamentos.test.tsx:313` e `:314` | ✅ |
| 2 | Sem filtro, os quatro | e2e `:722` e `:731` | ✅ |
| 3 | Nada achado: mensagem, sem blocos | e2e `:727` e `:728` | ✅ |

### Edge cases

| Caso | Evidência | Resultado |
| --- | --- | --- |
| Passar de 768 px com o painel aberto | e2e `:463`, `:465` e o foco em `:467` | ✅ |
| Movimento reduzido, sem animação | e2e `:454` | ✅ |
| Painel mostra a escolha nova durante a espera | e2e `:362` e `:363`; vindo da barra, `:432` e `:434` | ✅ no comportamento; o teste da barra não acusa (R2) |

---

## Comparação com `66bad39` a partir de 768 px (rodada 1, em `bbde096`)

Imagens da página, com tolerância de zero pixels, em 768, 1.024, 1.280, 1.440, 1.536 e 1.920 px, com mouse: dois
meses, campo do valor aberto com erro, menu "⋯" aberto e janela de cadastro. Diferem só a dica da busca e o "Todos"
do Meio. Uma imagem, a da janela em 1.280 px, saiu com a página em outra posição de rolagem; a janela em si é igual.

Também sem defeito nas sondas: 640, 700 e 767 px; menu "⋯" e aviso de exclusão em 360 e 390 px; erro no campo do
valor em 360 e 390 px; ordem e filtro trocados em seguida no painel.

Não refiz as imagens em `08b56b8`: li o diff, e as classes novas valem só abaixo de 768 px; o provedor não cria elemento
na página. A suíte e2e do autor cobre essas larguras.

---

## Sensor de discriminação

### Rodada 2, em `08b56b8`: 13 falhas, 10 mortas

Uma por vez, em cópia fora do repositório, já apagada. A primeira passada foi descartada: o servidor da cópia tinha
perdido a rota de sessão, e tudo falhava, com ou sem mutação. Refiz as 13 com o servidor novo, depois de os 34 testes da
fatia passarem no código limpo.

| # | Arquivo | Falha injetada | Resultado |
| --- | --- | --- | --- |
| M05 | `src/components/filtros-de-lancamentos.tsx` | "Filtros" some a partir de 640 px | ✅ e2e `:471` |
| M09 | `src/components/valor-confirmavel.tsx` | Valor do fixo sem área extra de toque | ✅ e2e `:624` |
| M14 | `src/components/tabela-lancamentos.tsx:486` | O campo aberto não ganha a linha inteira | ✅ e2e `:566` |
| M15 | `src/components/filtros-de-lancamentos.tsx` | Durante a espera, "Ver N" mostra a contagem velha | ✅ e2e `:348` |
| M16 | `src/components/filtros-na-url.tsx:105` | A busca parte da URL antiga | ✅ e2e `:409` |
| N1 | `src/components/filtros-de-lancamentos.tsx:89` | Fechar o painel não resgata o foco | ✅ e2e `:384`, `:457` |
| N2 | `src/components/filtros-de-lancamentos.tsx:91` | Sem "Filtros" à vista, não tenta a busca | ✅ e2e `:457` |
| N3 | `src/components/valor-confirmavel.tsx:14` | Nota sem `pointer-events-none` | ✅ e2e `:624` |
| N4 | `src/components/valor-confirmavel.tsx:15` | Nota não muda de lugar com erro | ✅ e2e `:579` |
| N5 | `src/app/(app)/[competencia]/lancamentos/page.tsx:271` | A barra num provedor próprio | ❌ Sobreviveu (R2) |
| N6 | `src/components/filtros-na-url.tsx:113` | O efeito volta a depender de `consulta` e da URL | ✅ e2e `:397` |
| N7 | `src/components/filtros-na-url.tsx:113` | Compara com a URL, e não com o último termo gravado | ⚪ Sobreviveu, mesmo resultado para a pessoa: só repete o pedido ao limpar |
| N8 | `src/components/filtros-na-url.tsx:121` | "Limpar" não anota o termo vazio | ⚪ Igual ao N7 |

### Rodada 1, em `bbde096`: 16 falhas, 11 mortas, 5 sobreviventes

Os cinco sobreviventes morrem em `08b56b8`, tabela acima. As linhas citadas aqui são de `bbde096`.

| # | Arquivo | Falha injetada | Resultado |
| --- | --- | --- | --- |
| M01 | `src/components/filtros-na-url.ts:53` | O segundo filtro parte da URL antiga | ✅ e2e `:337` |
| M02 | `src/app/globals.css:437` | 16 px só no toque | ✅ e2e `:251` |
| M03 | `src/app/globals.css:437` | 16 px só na tela estreita | ✅ e2e `:244` |
| M04 | `src/components/chips-de-categoria.tsx` | Não traz o chip ativo à vista | ✅ e2e `:290` |
| M05 | `src/components/filtros-de-lancamentos.tsx:151` | "Filtros" some a partir de 640 px: de 640 a 767 px não há como filtrar | ❌ Sobreviveu |
| M06 | `src/components/filtros-de-lancamentos.tsx:41` | O número conta a categoria | ✅ filtros.test |
| M07 | `src/components/tabela-lancamentos.tsx` | Entradas vazia aparece com filtro | ✅ tabela.test, e2e `:584` |
| M08 | `src/app/(app)/[competencia]/lancamentos/page.tsx` | A página não diz que há filtro | ✅ e2e `:584` |
| M09 | `src/components/valor-confirmavel.tsx:58` | Valor do fixo sem área extra de toque | ❌ Sobreviveu (G1) |
| M10 | `src/components/valor-editavel.tsx:66` | Valor do avulso sem área extra de toque | ✅ e2e `:500` |
| M11 | `src/components/dialogo-de-cadastro.tsx:119` | Painel no meio da tela | ✅ e2e `:302` |
| M12 | `src/components/barra-de-filtros-compacta.tsx:75` | A barra rola até o cartão no celular | ✅ barra.test, e2e `:360` |
| M13 | `src/components/valor-confirmavel.tsx:10` | Nota do fixo na linha da categoria | ✅ e2e `:472` |
| M14 | `src/components/tabela-lancamentos.tsx:486` | O campo aberto não ganha a linha inteira: no avulso, em 360 px, o nome fica com 53 px de largura | ❌ Sobreviveu: o teste só abre o campo da parcela comprida |
| M15 | `src/components/filtros-de-lancamentos.tsx:209` | Durante a espera, "Ver N" mostra a contagem velha | ❌ Sobreviveu |
| M16 | `src/components/filtros-na-url.ts:71` | Buscar logo depois de escolher a categoria apaga a categoria | ❌ Sobreviveu. Conferido: `bbde096` mantém as duas, o mutante perde uma |

---

## Qualidade do código

| Princípio | Situação |
| --- | --- |
| Mudança cirúrgica, segue os padrões | ✅ |
| Sem dado real, centavos e competência intactos (AGENTS.md) | ✅ |
| Teste existente enfraquecido | ✅ Nenhum. As asserções da contagem ficaram mais exatas; a janela de 500 px em `e2e/lista-enxuta.spec.ts` decorre do CEL-04 |
| Aparência | Com o campo do valor aberto, o anel de foco encosta no alto da data. Não atrapalha a leitura |

## Gate

| Verificação | Resultado |
| --- | --- |
| `e2e/lancamentos-no-celular.spec.ts`, na cópia sem mutação | 34 passaram, 0 falharam (23 na rodada 1) |
| Suíte e2e completa, do autor | 371 passaram; li o fim do registro, não rodei |
| 2.548 unitários, lint, tsc, site e build | **Não rodei**: informados pelo autor em `08b56b8` |

Não há `tasks.md`; os passos estão nos commits `359cd75`, `53731d5` e `bbde096`, e a correção em `08b56b8`.

## Rastreabilidade

| Requisito | Situação |
| --- | --- |
| CEL-01 | Verified |
| CEL-02 | Verified |
| CEL-03 | Verified |
| CEL-04 | Verified |
