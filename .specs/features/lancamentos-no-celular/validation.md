# Lançamentos no celular — Validação

## Validation: lancamentos-no-celular — **FAIL** ❌

**Data**: 2026-12-24, rodada 1
**Spec**: `.specs/features/lancamentos-no-celular/spec.md`
**Intervalo do diff**: `66bad39..bbde096`
**Verifier**: subagente independente (autor ≠ verificador)

Dois critérios não se cumprem no app: o alvo de toque do valor do fixo (CEL-03 AC 5) e a volta do foco quando o
painel é aberto pela barra compacta (CEL-02 AC 7). Os outros 26 se cumprem. A partir de 768 px nada mudou além
do que a spec e o `STATE.md` registram, com uma exceção pequena (G8).

---

## Lacunas, da mais grave para a menos

### G1 (média, critério não cumprido): o valor do fixo tem 36 px de toque, e não 44 — CEL-03 AC 5

`src/components/valor-confirmavel.tsx:10` e `:58`. O botão ganha área extra com `after:-inset-3`, mas a nota
("previsto" ou "confirmado · previa…") é posicionada por cima da metade de baixo dela e recebe o toque.

Medido em 390 px, em cinco pontos ao longo do valor:

| Linha | Altura que recebe o toque |
| --- | --- |
| Gasto avulso | 47 px em toda a largura |
| Fixo com "previsto" | 47 px na ponta esquerda, 36 px do meio para a direita |
| Fixo confirmado | 36 px em toda a largura |

Acontece em todo fixo. O teste do AC 5 (`e2e/lancamentos-no-celular.spec.ts:516`) só mede o avulso, por isso
passa; o mutante M09 confirma.

**Correção possível**: `max-md:pointer-events-none` na nota, e medir também o fixo no teste.

### G2 (média, critério não cumprido): o foco se perde ao fechar o painel aberto pela barra — CEL-02 AC 7

`src/components/barra-de-filtros-compacta.tsx:75` e `src/components/filtros-de-lancamentos.tsx:206`.

Cenário, em 390 px: rolar até o fim, tocar em "Filtros" na barra, escolher um Meio que deixa 1 lançamento, tocar
em "Ver 1 lançamento". A lista encurta, o cartão volta à tela, a barra sai da página com o botão que abriu o
painel, e o foco cai no `body`. Quem usa teclado ou leitor de tela recomeça do alto. Com um filtro que deixa a
lista comprida, o foco volta certo. O teste do AC 10 (`:360`) fecha o painel sem filtrar.

O mesmo ocorre ao girar o aparelho para 768 px ou mais com o painel aberto: "Filtros" some, e o foco cai no `body`.

**Correção possível**: ao fechar, se quem abriu não está mais na página ou não está à vista, focar o "Filtros" do
cartão ou, a partir de 768 px, o primeiro controle dele.

### G3 (média-baixa, regressão em toda largura): a busca pede a lista duas vezes

`src/components/filtros-na-url.ts:65` a `:80`. O efeito da espera agora depende de `consulta`, que muda assim que a
busca é enviada. Enquanto a URL não responde, `busca !== buscaNaUrl` continua verdadeiro, a espera recomeça e, 250 ms
depois, a mesma navegação sai de novo.

Medido com a resposta atrasada em 1 s: em `66bad39`, 1 pedido; em `bbde096`, 2 pedidos iguais, com 250 ms entre
eles, e a lista chegou cerca de 0,5 s mais tarde (1.994 contra 1.509 ms, uma medida de cada). Ocorre sempre que o
servidor demora mais de 250 ms.

**Correção possível**: não reagendar quando `consulta` já tem o termo da busca.

### G4 (baixa, comportamento): filtro tirado na barra volta se o painel for usado antes da resposta

`src/components/filtros-na-url.ts:27`. A barra e o cartão têm cada um o seu valor otimista. Com a resposta
atrasada em 1,5 s: tirar "Pendente" no "×" da barra, abrir "Filtros" e escolher um Meio. O painel ainda mostra
"Pendente", e a URL termina com `situacao=PENDENTE` e o Meio: a retirada se perdeu. Contraria o Edge Case "a escolha
nova no seletor, e não a antiga". Antes da fatia também se perdia.

### G5 (baixa, comportamento): "previsto" cobre o "⋯" quando trocar a categoria de um fixo dá erro

`src/components/valor-confirmavel.tsx:10`. `bottom-12` supõe que a linha da categoria mede 48 px. Com a mensagem de
erro embaixo do seletor (`src/components/seletor-de-categoria.tsx:149`) ela passa de 85 px, e a nota desce para cima
de "Vencido" e do "⋯". Visto em 360 e 390 px, escolhendo uma categoria que acabou de ser apagada. O CEL-03 AC 6 não
lista esse caso.

### G6 (baixa, teste): cinco defeitos passam sem que nenhum teste acuse

M05, M09, M14, M15 e M16, na seção do sensor. M09 é o G1.

### G7 (baixa, teste): "sem animação" com movimento reduzido não tem teste no painel

O comportamento está certo: medi `transition-duration` de 0,00001 s com a preferência e 0,2 s sem ela, com o painel
já no lugar. O único teste (`e2e/acessibilidade.spec.ts:205`) mede outro controle. Também sem teste: a ordem mantida
por "Limpar" (CEL-02 AC 9); o código não a toca.

### G8 (cosmética)

- Com mouse e janela abaixo de 768 px, passar por cima da categoria pinta uma moldura cinza de 6 px em cima e
  embaixo: a borda transparente que faz o alvo de 44 px ganha a cor de `hover:border-line-strong`
  (`src/components/seletor-de-categoria.tsx:136`). No toque não aparece.
- Em toda largura, a opção vazia de "Meio de pagamento" passou de "Todas" para "Todos". É melhor assim, mas não está
  registrado na spec.

### Já existia antes desta fatia

- Tablet com toque em pé: Lançamentos rola na horizontal, até 167 px em 768 e 115 px em 820. Igual em `66bad39`.
- Bloco recolhido continua recolhido durante a busca: aparece só o título com a contagem, e não o lançamento.

---

## Critérios de aceite

`e2e` é `e2e/lancamentos-no-celular.spec.ts`, `filtros.test` é `src/components/filtros-de-lancamentos.test.tsx`,
`tabela.test` é `src/components/tabela-lancamentos.test.tsx`.

### CEL-01: nenhum campo aproxima a página

| AC | Resultado definido na spec | `arquivo:linha` e asserção | Resultado |
| --- | --- | --- | --- |
| 1 | Toque, qualquer largura: 16 px ou mais | `e2e/lancamentos-no-celular.spec.ts:222`, `:231`, `:234` em 390 px, em sete páginas; `:247` em 1.280 px, lista vazia de campos menores | ✅ |
| 2 | Abaixo de 768 px, qualquer ponteiro | e2e `:257`, 767 px com mouse | ✅ |
| 3 | Ponteiro fino, 768 px ou mais: tamanho de antes | e2e `:260` `15px` e `:261` `13px` | ✅ |
| 4 | A pessoa pode ampliar | e2e `:237` sem `user-scalable` nem `maximum-scale` | ✅ |

### CEL-02: filtros que cabem no alto

| AC | Resultado definido na spec | `arquivo:linha` e asserção | Resultado |
| --- | --- | --- | --- |
| 1 | Busca e "Filtros" na mesma linha, nenhum seletor fora | e2e `:275`, `:276`, `:278` `toHaveCount(0)` | ✅ em 390 px; de 640 a 767 px sem teste (M05), certo na sonda |
| 2 | Chips numa linha que desliza | e2e `:285` um só topo, `:286` e `:287` | ✅ |
| 3 | Chip escolhido à vista | e2e `:299` `toBeInViewport({ ratio: 1 })` | ✅ |
| 4 | Painel embaixo, quatro seletores, "Limpar" e "Ver N" | e2e `:309` termina em 844; filtros.test `:372` a `:374` | ✅ |
| 5 | Filtra na hora, aberto, com a contagem e o singular | e2e `:314`, `:316`, `:319`; filtros.test `:388` | ✅, sem teste do rótulo durante a espera (M15) |
| 6 | Dois seguidos valem os dois | e2e `:356` | ✅ |
| 7 | Fecha, mantém os filtros, foco em quem abriu | e2e `:322` a `:325`, `:333`, `:370` | ❌ G2 |
| 8 | Diz quantos, também para leitor de tela | e2e `:323` nome "Filtros 2 ativos"; filtros.test `:348`, `:353`, `:360` | ✅ |
| 9 | "Limpar" tira os três, mantém busca, categoria e ordem | e2e `:329`; filtros.test `:401` | ✅, ordem sem asserção (G7) |
| 10 | "Filtros" da barra abre o mesmo painel | e2e `:368` e `:371`; `src/components/barra-de-filtros-compacta.test.tsx:295` | ✅ |
| 11 | 360 px: primeiro lançamento até 640 px | e2e `:391` | ✅, com folga de 1,5 px (638,5) |
| 12 | 768 px ou mais: seletores no cartão, sem o botão | e2e `:399` e `:400` | ✅ |

### CEL-03: linha compacta

| AC | Resultado definido na spec | `arquivo:linha` e asserção | Resultado |
| --- | --- | --- | --- |
| 1 | Três linhas, na ordem dada | e2e `:432` a `:439`, em 360 e 390 px | ✅ |
| 2 | Valores na mesma margem direita | e2e `:448` um só valor, `largura - 16` | ✅ |
| 3 | Linha fina, sem caixa | e2e `:454` `["0px", "1px", "0px"]` | ✅ |
| 4 | Até 112 px em 390 px | e2e `:503` | ✅, 101 px |
| 5 | Categoria, selo, "⋯" e valor com 44 px | e2e `:512` e `:522`, só no avulso | ❌ G1 |
| 6 | Sem rolagem nem sobreposição | e2e `:440`, `:467` a `:469`, `:490` a `:493` | ✅ nos casos listados; ver G5 |
| 7 | Resumo embaixo do título, alinhado | e2e `:547` e `:548` | ✅ |
| 8 | "+ Novo" na linha do título, nome inteiro | e2e `:556` a `:561`; `src/components/dialogo-de-cadastro.test.tsx:191` | ✅, também em 320 e 360 px |
| 9 | 768 px ou mais: tabela como está | e2e `:571` a `:574`, e a comparação de imagens abaixo | ✅ |

### CEL-04: só os blocos com resultado

| AC | Resultado definido na spec | `arquivo:linha` e asserção | Resultado |
| --- | --- | --- | --- |
| 1 | Com filtro, só blocos com lançamento | e2e `:593`, em 390 e 1.280 px; `src/components/tabela-lancamentos.test.tsx:313` e `:314` | ✅ |
| 2 | Sem filtro, os quatro | e2e `:590` e `:599` | ✅ |
| 3 | Nada achado: mensagem, sem blocos | e2e `:595` e `:596` | ✅ |

### Edge cases

| Caso | Evidência | Resultado |
| --- | --- | --- |
| Passar de 768 px com o painel aberto | e2e `:380` e `:382` | ✅; o foco se perde (G2) |
| Movimento reduzido, sem animação | Sem teste no painel; medido por sonda | ⚠️ Certo, sem teste (G7) |
| Painel mostra a escolha nova durante a espera | e2e `:354` e `:355` | ✅ no painel; falha vindo da barra (G4) |

---

## Comparação com `66bad39` a partir de 768 px

Imagens da página, com tolerância de zero pixels, em 768, 1.024, 1.280, 1.440, 1.536 e 1.920 px, com mouse: dois
meses, campo do valor aberto com erro, menu "⋯" aberto e janela de cadastro. Diferem só a dica da busca e o "Todos"
do Meio. Uma imagem, a da janela em 1.280 px, saiu com a página em outra posição de rolagem; a janela em si é igual.

Também sem defeito nas sondas: 640, 700 e 767 px; menu "⋯" e aviso de exclusão em 360 e 390 px; erro no campo do
valor em 360 e 390 px; ordem e filtro trocados em seguida no painel.

---

## Sensor de discriminação

16 falhas, uma por vez, em cópia fora do repositório, já apagada. **11 mortas, 5 sobreviventes.** Cada uma foi
rodada contra os testes de componente ligados à fatia e os e2e da fatia filtrados pelo critério.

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
| Comentário desatualizado | ⚠️ `src/components/dialogo-de-cadastro.tsx:108` diz que só o `DialogoDeCadastro` usa `Dialogo`; a edição na lista e o painel também usam |

## Gate

| Verificação | Resultado |
| --- | --- |
| `e2e/lancamentos-no-celular.spec.ts`, na cópia sem mutação | 23 passaram, 0 falharam |
| Testes de componente, na cópia | 979 passaram, 0 falharam |
| 2.548 unitários, 489 de integração, 360 e2e, lint, tsc, site e build | **Não rodei**: informados pelo autor em `bbde096` |

Não há `tasks.md`; os passos estão nos commits `359cd75`, `53731d5` e `bbde096`.

## Rastreabilidade

| Requisito | Situação |
| --- | --- |
| CEL-01 | Verified |
| CEL-02 | Needs Fix (AC 7, G2) |
| CEL-03 | Needs Fix (AC 5, G1) |
| CEL-04 | Verified |

**Para passar**: corrigir G1 e G2, com teste de cada um. G3 é regressão e convém ir junto. G4 a G8 não bloqueiam.
