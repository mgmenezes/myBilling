# Categorias curtas no celular e Cartão em grupos — Validação

## Validation: categorias-e-cartao — **FAIL** ❌

**Data**: 2026-12-28, rodada 3 (a última do ciclo)
**Spec**: `.specs/features/categorias-e-cartao/spec.md`
**Intervalo do diff**: `d3ec0de..d326457` (6 commits). Desde a rodada 2: `704fc8d..d326457`
**Verifier**: subagente independente (autor ≠ verificador)

O app está certo. Medi a Visão geral em 360, 390, 640, 767, 768, 1.024, 1.280 e 1.440 px e não achei defeito na
fatia. Os 24 critérios têm prova que distingue, e as seis falhas que sobreviviam na rodada 2 agora morrem.

A reprovação é por um teste que falha sozinho. A asserção nova de `e2e/categorias-e-cartao.spec.ts:460` compara
duas caixas lidas em momentos diferentes, enquanto a seção entra deslizando 28 px. Ela falhou na minha execução do
gate de e2e na árvore real, sem nenhuma falha injetada (`Expected: <= 24`, `Received: 28,79`), e em 5 de 95
execuções ao todo. O CI roda `pnpm test:e2e` sem repetição (`.github/workflows/ci.yml:92`): um push com esse teste
pode sair vermelho com o app certo.

Essa asserção veio do remendo que a rodada 2 do Verifier sugeriu, e o autor a aplicou como estava. O "vão de 22 px"
que a rodada 2 mediu já era o vão de 12 px mais 10 px de movimento. O defeito é do remendo, e não do autor.

Há uma segunda lacuna, menor: tirar o `max-md:` do `truncate` (**R04**) passa nos 23 testes, e em 768 px o nome de
60 letras sai 97 px pela direita da linha.

A correção das duas é só em `e2e/categorias-e-cartao.spec.ts`, 33 linhas a mais e 12 a menos, sem tocar em código
de produção. Escrevi e provei no worktree temporário: 24 testes passam, o teste de 360 px passa 60 vezes em 60, e
R04 morre. O diff está em `/private/tmp/claude-502/s/041082277549/scratchpad/verif-ccg3/remendo-sugerido.diff`, e
as asserções estão transcritas abaixo.

É a terceira rodada. Pelo processo, o que fazer agora é decisão do dono.

---

## O que mudou desde a rodada 2

| Item da rodada 2 | Estado agora | Prova |
| --- | --- | --- |
| G4: nada provava as reticências | ✅ Fechada | N09 morre em `e2e/categorias-e-cartao.spec.ts:457` (`Expected: "ellipsis"`, `Received: "clip"`) |
| G5: em 767 px ninguém media a altura nem o corte | ✅ Fechada | B06 morre em `:563` (`Received: 34,75`); B07 em `:571` (`Received: 59`); sem reticências só de 640 a 767 px (R08) morre em `:576` |
| G6: cortar o nome também no computador passava | ⚠️ Fechada para o corte inteiro; aberta para a classe sozinha (G9) | N05b morre em `:545`; R04 sobrevive |
| G7: cortar o nome que cabe passava | ✅ Fechada na prova; ❌ a asserção nova de `:460` falha sozinha (G8) | N11b morre em `:333`; N11 morre em `:460` (`Received: 83,66`) |
| O9: dois `shrink-0` em toda largura | ✅ Corrigido | `src/components/grafico-categorias.tsx:167` e `:173` agora são `max-md:shrink-0`; a partir de 768 px as medidas são iguais com e sem a troca (R02) |
| O11: comentário com a conta errada | ✅ Corrigido | `e2e/categorias-e-cartao.spec.ts:37` diz 48 letras; contei 48 |
| O8, O10, O3, O7 e os três de fora da fatia | Sem mudança | Ver "Observações" |

A mudança de produção de `704fc8d..d326457` são as duas classes do O9. O resto é teste e a linha de rastreabilidade.

---

## Lacunas que reprovam, por gravidade

### G8 (alta, teste): a asserção de `:460` falha sozinha

O teste do AC 13 em 360 px lê a caixa do valor em `e2e/categorias-e-cartao.spec.ts:444` e a do nome em `:459`,
quatro idas ao navegador depois, e compara as duas em `:460`. Entre uma e outra a seção está entrando: a
`TransicaoMes` desliza o conteúdo de 28 px até 0 em 320 ms (`src/components/transicao-mes.tsx:60` a `:62`).

O vão de verdade entre o nome cortado e o valor é de **12 px** (lido numa leitura só, com a página parada, em 360,
390, 640 e 767 px). O teste afirma `<= 24`. Então ele só passa quando a seção anda 12 px ou menos entre as duas
leituras, e isso depende do relógio.

Medi de três jeitos:

- **A mesma caixa, lida 12 vezes seguidas logo depois de abrir a página**, em 12 cargas: em 9 a primeira leitura
  estava em +28 px, e a caixa chegou a +7 px ou menos em cerca de 100 ms. Entre uma leitura e a quarta seguinte ela
  andou até 19 px, e o teste só aguenta 12.
- **O teste repetido 60 vezes** no código sem falha injetada: 59 passaram, 1 falhou (`Received: 24,10`).
- **O gate de e2e na árvore real**, uma execução: falhou nesse teste (`Received: 28,79`).

Somando as execuções do sensor em que o layout de 360 px era o original, são **5 falhas em 95**: 24,10, 24,25,
24,51, 25,33 e 28,79 px. Três delas mataram por engano falhas que nada têm com esse teste (uma em
`src/application/mes/grupos-do-cartao.ts`). Durante parte das execuções a máquina estava carregada: os meus
mutantes de vitest e um e2e de outra sessão, em outra porta e outro banco. A carga muda a frequência, e não a
causa: a comparação é entre dois instantes de um movimento.

A própria spec de teste avisa disso em `e2e/categorias-e-cartao.spec.ts:258`: "medidas tiradas em momentos
diferentes não se comparam".

**Correção** (provada: 60 de 60 no teste repetido; N11 continua morrendo, agora com `Received: 74,64`), no lugar de
`:450` a `:460`:

```ts
/* O nome foi cortado, e não empurrou nada: sobra texto escondido nele.
   O vão até o valor sai de uma leitura só: a seção entra com movimento,
   e medidas tiradas em momentos diferentes não se comparam. */
const { cortado, reticencias, vao } = await link.getByText(NOME_COMPRIDO).evaluate((el) => {
  const doValor = [...(el.closest("a")?.querySelectorAll("span") ?? [])].find(
    (span) => span.textContent === "R$ 100,00",
  );
  return {
    cortado: el.scrollWidth > el.clientWidth,
    reticencias: getComputedStyle(el).textOverflow,
    vao:
      (doValor?.getBoundingClientRect().left ?? Number.NaN) - el.getBoundingClientRect().right,
  };
});
expect(cortado).toBe(true);
expect(reticencias).toBe("ellipsis");
/* Só o que não cabe é cortado: o nome vai até o vão antes do valor. */
expect(vao).toBeLessThanOrEqual(24);
```

### G9 (média, teste): o `truncate` sem `max-md:` passa, e o nome sai da linha no computador

É o resto da G6. O teste de 768 px (`e2e/categorias-e-cartao.spec.ts:538` a `:546`) afirma que o nome não tem texto
escondido (`scrollWidth <= clientWidth`). Trocar `max-md:truncate` por `truncate` em
`src/components/grafico-categorias.tsx:165` (**R04**) passa nos 23 testes: sem o `min-w-0`, que continua só do
celular, o nome não encolhe, e a medida do elemento contra ele mesmo dá "inteiro".

Na tela, com a falha, medi em 768 px: o nome de 60 letras deixa de ocupar duas linhas de 464 px e fica numa linha
só de 561 px, **97 px para fora da linha e da seção**, cortado pela borda sem reticências. Em 1.024 px, 155 px para
fora, em 6 das 8 linhas do mês de nomes compridos. O AD-033 diz "a partir de 768 px nada muda"
(`.specs/STATE.md:503`), e a resposta do dono foi "só no celular"
(`.specs/features/categorias-e-cartao/spec.md:20` e `:33`).

No app está certo: a partir de 768 px o nome tem `white-space: normal`, cabe na linha e aparece inteiro.

Sozinha, eu a contaria como a G6 da rodada 2: reprova, com correção de quatro linhas.

**Correção** (provada: R04 morre), no lugar de `:542` a `:545`:

```ts
/* Inteiro e dentro da linha: nem cortado, nem saindo pela direita dela. */
const estado = await link.getByText(NOME_MAIUSCULO).evaluate((el) => ({
  inteiro: el.scrollWidth <= el.clientWidth,
  dentro:
    el.getBoundingClientRect().right <=
    (el.closest("a")?.getBoundingClientRect().right ?? 0) + 0.5,
}));
expect(estado).toEqual({ inteiro: true, dentro: true });
```

O remendo repete esse teste em 1.280 px, no bloco de `:505`, com o mesmo mês. Ele mata também o corte que só vale
a partir de 1.024 px (R15, em "Observações").

---

## Observações que não reprovam

### O12 (baixa, teste): cortar o nome só a partir de 1.024 px passa

Somar `lg:flex-nowrap`, `lg:min-w-0` e `lg:truncate` às três classes do corte (**R15**,
`src/components/grafico-categorias.tsx:156`, `:157`, `:165`) deixa 768 px intacto e corta o nome em 1.024 e
1.280 px. Passa: nenhum teste abre um nome comprido acima de 768 px. É uma falha que ninguém escreve por descuido,
e por isso fica como observação. O teste de 1.280 px do remendo a mata.

### O13 (baixa, teste): outras duas leituras do mesmo teste dependem do relógio, sem falhar

- `e2e/categorias-e-cartao.spec.ts:448` compara a porcentagem com a linha, lidas em momentos diferentes. O
  movimento só ajuda a passar, então não falha sozinha; pode esconder um transbordo pequeno. A falha que ela
  pega (N03) morre com folga: 554 contra 356 px.
- `e2e/categorias-e-cartao.spec.ts:378` espera a URL de Lançamentos por 5 s. Com a máquina carregada estourou
  uma vez, numa das execuções do sensor (o servidor de desenvolvimento compila a rota no primeiro acesso). Não
  se repetiu, nem no gate.

### O14 (baixa, processo): o commit `d326457` é `test(e2e)` e muda código de produção

As duas classes de `src/components/grafico-categorias.tsx:167` e `:173` foram no commit de teste. O
`check_commit.py` aceita a mensagem, e o corpo dela diz o que mudou. Fica o registro.

### O9 da rodada 2, o que sobrou: o `max-md:shrink-0` de "acima do limite" não tem teste em nível nenhum

Voltar a `shrink-0` (**R03**) ou tirar a classe (**R03b**) em `src/components/grafico-categorias.tsx:167` passa. A
página não passa `limite` (`src/app/(app)/[competencia]/page.tsx:201` a `:218`), então o aviso não aparece no
app. Não toca critério.

### O8 (decisão a confirmar, das rodadas 1 e 2): a ressalva ao CEL-02 AC 11 ainda é decisão do autor

Com os dois grupos, numa tela de 360 px, o primeiro lançamento de descrição comprida e vencido termina cerca de
20 px depois dos primeiros 640 px (`.specs/STATE.md:516`). A premissa continua "n (decisão do autor)" em
`.specs/features/categorias-e-cartao/spec.md:38`. Falta o dono dizer sim.

### O10 (baixa, UX, sem critério, da rodada 2): nomes que só diferem no fim ficam iguais no celular

Medi de novo: em 360 px o nome cortado tem 175 px à vista, perto de 20 letras (a rodada 2 contou de 17 a 20). No
mês de sonda, dois nomes de 60 letras que só diferem na última aparecem idênticos. No toque não há `title` nem hover. O nome inteiro está no
nome acessível e na lista que o toque abre. O AD-033 registra o corte como trade-off.

### O3 (baixa, teste, da rodada 1): "por causa de filtro" só é provado com a busca

O AC 6 de CCG-02 fala em "busca ou filtro", e o e2e usa a busca (`e2e/categorias-e-cartao.spec.ts:660`). É o
mesmo caminho no código (`src/components/tabela-lancamentos.tsx:398`), e a regra tem prova no componente
(`src/components/tabela-lancamentos.test.tsx:1892` e `:1906`) e na função
(`src/application/mes/grupos-do-cartao.test.ts:77` e `:81`).

### O7 (spec): a rastreabilidade continua "Implemented"

`.specs/features/categorias-e-cartao/spec.md:114` e `:115`. Passa a "Verified" quando G8 e G9 fecharem.

### Fora da fatia

- **Movimento reduzido quebra a hidratação da Visão geral.** Medi de novo: com `prefers-reduced-motion: reduce`,
  em 390 px, a página registra "Hydration failed"; sem movimento reduzido, nenhum erro. O servidor desenha o ramo
  animado e o cliente, o ramo parado (`src/components/transicao-mes.tsx:47` a `:54`). O arquivo não é desta
  fatia (último commit `b104e1e`).
- **Em 1.024 px, "Próximos meses" transborda 9 px** quando o saldo tem sete dígitos antes da vírgula
  (`src/components/horizonte-futuro.tsx:129`, `whitespace-nowrap`). Achado da rodada 2, com valor de sonda. Não
  medi de novo; o arquivo não mudou (último commit `521efbf`).
- **Lançamentos rola para o lado em 768 px com descrição comprida** (129 px, achado da rodada 1). Não medi de
  novo; `src/components/tabela-lancamentos.tsx` não mudou desde `e5fa4f4`.

---

## Critérios de aceite

Prova citada como `arquivo:linha` da asserção, todas em `d326457`. Conferi o valor afirmado contra a spec em cada
linha.

### CCG-01: Gastos por categoria curto no celular

| AC | Resultado que a spec define | Prova | Veredito |
| --- | --- | --- | --- |
| 1 | Abaixo de 768 px, faixa acima da lista, um segmento por uma das 5 maiores, do maior para o menor, na cor da categoria, largura proporcional | `src/components/grafico-categorias.test.tsx:235` (os cinco ids em ordem), `:246` a `:251` (`flexGrow` 5000, 2500, 1300 e a classe da cor); `e2e/categorias-e-cartao.spec.ts:257` (6 segmentos), `:277` e `:278` (depois do título, antes da primeira linha), `:283` a `:285` (40, 25, 15, 10, 5 e 5, folga de 2 pontos), `:288` a `:290` (da esquerda para a direita, de ponta a ponta), `:308` (cor do segmento igual à da placa); `:558` (faixa em 767 px) | ✅ |
| 2 | Com mais de 5, segmento neutro com a largura somada das demais | `src/components/grafico-categorias.test.tsx:259` a `:262`; `src/application/mes/maiores-categorias.test.ts:36`; `e2e/categorias-e-cartao.spec.ts:283` a `:285` (o sexto mede 5), `:311` (cor igual à da placa do botão) | ✅ |
| 3 | Abaixo de 768 px, uma linha por categoria, com ponto na cor, nome, valor e porcentagem, 44 px ou mais, sem barra | `e2e/categorias-e-cartao.spec.ts:321` e `:322` (de 44 a 50 px), `:324` (barra escondida), `:328` (placa e valor na mesma linha), `:307` e `:308` (placa visível, na cor do segmento), `:348` (nome, valor e porcentagem no link); em 767 px, `:561` a `:563` (placa, sem barra, 44 px ou mais) | ✅ (era parcial; B06 morre em `:563`) |
| 4 | Com mais de 5, só as 5 maiores e, abaixo delas, o botão "Ver as outras N" com soma e porcentagem | `e2e/categorias-e-cartao.spec.ts:239` (as cinco, em ordem), `:240` a `:242` ("Ver as outras 3 R$ 5,00 5,00%", fechado), `:244` (44 px), `:247` (abaixo da quinta linha); `:557` e `:559` (767 px); `src/components/grafico-categorias.test.tsx:278`; `src/application/mes/maiores-categorias.test.ts:24`, `:30`, `:36`, `:43` | ✅ |
| 5 | Ao ativar: todas na mesma lista, em ordem, botão "Ver só as 5 maiores", neutro trocado por um segmento de cada uma, na cor dela | `e2e/categorias-e-cartao.spec.ts:346`, `:348`, `:350` a `:352`, `:354` e `:355`; `src/components/grafico-categorias.test.tsx:295` a `:297`, `:269` a `:272`, `:311` a `:319` | ✅ |
| 6 | Ao ativar de novo: 5 maiores, "Ver as outras N", segmento neutro | `e2e/categorias-e-cartao.spec.ts:359` a `:365`; `src/components/grafico-categorias.test.tsx:301` a `:305` | ✅ |
| 7 | Com 5 ou menos: todas, sem botão e sem neutro | `e2e/categorias-e-cartao.spec.ts:388` a `:391` (duas); `src/components/grafico-categorias.test.tsx:325` a `:332` (exatamente cinco); `src/application/mes/maiores-categorias.test.ts:49`, `:50`, `:54`, `:58` | ✅ |
| 8 | Cada linha é link para os lançamentos da categoria; nome acessível só com nome, valor e porcentagem | `e2e/categorias-e-cartao.spec.ts:376` a `:380` (a que estava de fora leva à lista filtrada); `src/components/grafico-categorias.test.tsx:311` a `:319` (os sete `href`), `:338` a `:343` (nome exato) | ✅ |
| 9 | Faixa e pontos fora do leitor de tela; o botão diz se está aberto | `src/components/grafico-categorias.test.tsx:349` a `:352`, `:285` e `:286`, `:296`; `e2e/categorias-e-cartao.spec.ts:242`, `:351`, `:360` | ✅ |
| 10 | Cor neutra no ponto e no segmento de "Sem categoria" e "Categoria removida" | `src/components/grafico-categorias.test.tsx:360` a `:363` ("Sem categoria"), `:372` a `:377` ("Categoria removida") | ✅ |
| 11 | A partir de 768 px: todas, com a barra de cada uma, sem faixa, sem pontos e sem botão | `e2e/categorias-e-cartao.spec.ts:513` a `:519` (1.280 px); `:529` a `:535` (768 px, as oito, barra visível e placa escondida em cada uma) | ✅ |
| 12 | Em 360 px, com mais de 5, seção fechada com até 360 px, sem rolagem horizontal | `e2e/categorias-e-cartao.spec.ts:427` e `:428` | ✅ (medi 338 px, também com oito nomes de 52 a 61 letras) |
| 13 | Abaixo de 768 px, o nome que não cabe é cortado com reticências, linha única, valor e porcentagem inteiros, nome inteiro no nome acessível | Em 360 px: `e2e/categorias-e-cartao.spec.ts:437` a `:440` (nome inteiro no nome do link), `:442` e `:443` (de 44 a 50 px), `:448` (porcentagem dentro da linha), `:449` (valor na altura da placa), `:456` (sobra texto escondido), `:457` (`text-overflow: ellipsis`), `:461`. Em 767 px: `:570` e `:571` (menos de 50 px), `:576` (cortado, com reticências). O "IF": `:333` (o nome que cabe aparece inteiro) e `:460` (o cortado vai até o vão) | ✅ na prova (era parcial; N09, B07, N11b e N11 morrem). ❌ `:460` falha sozinha (G8) |

### CCG-02: Cartão em dois grupos

| AC | Resultado que a spec define | Prova | Veredito |
| --- | --- | --- | --- |
| 1 | Com parcela e avulsa: dois grupos no bloco, "Parcelados" e depois "Avulsos" | `src/application/mes/grupos-do-cartao.test.ts:34`; `src/components/tabela-lancamentos.test.tsx:1857`; `e2e/categorias-e-cartao.spec.ts:605` | ✅ |
| 2 | Parcela em "Parcelados", o resto em "Avulsos" | `src/application/mes/grupos-do-cartao.test.ts:48` e `:49`; `src/components/tabela-lancamentos.test.tsx:1867` e `:1868`; `e2e/categorias-e-cartao.spec.ts:612` e `:616` | ✅ |
| 3 | "N · R$ total" ao lado de cada título | `src/application/mes/grupos-do-cartao.test.ts:60` e `:61`; `src/components/tabela-lancamentos.test.tsx:1874` e `:1877` ("Parcelados 2 · R$ 10,10", "Avulsos 2 · R$ 1,01"); `e2e/categorias-e-cartao.spec.ts:606` e `:609` | ✅ |
| 4 | Título do bloco com "N · R$ total · K a pagar" do bloco inteiro | `src/components/tabela-lancamentos.test.tsx:1883` ("4 · R$ 11,11 · 3 a pagar"); `e2e/categorias-e-cartao.spec.ts:620` ("4 · R$ 11,11 · 4 a pagar") | ✅ |
| 5 | A ordem de "Ordenar por" vale dentro de cada grupo | `src/application/mes/grupos-do-cartao.test.ts:72` e `:73`; `e2e/categorias-e-cartao.spec.ts:630`, `:639`, `:649`; `e2e/ordenar-lancamentos.spec.ts:188`, `:192`, `:201` | ✅ |
| 6 | Com um tipo só, por falta ou por busca ou filtro: uma sequência, sem título | `src/application/mes/grupos-do-cartao.test.ts:77`, `:81`, `:94`; `src/components/tabela-lancamentos.test.tsx:1892`, `:1893`, `:1906`, `:1907`; `e2e/categorias-e-cartao.spec.ts:668` a `:670` | ✅ (O3) |
| 7 | "Gastos do Mês" e "Entradas avulsas" numa lista só | `src/components/tabela-lancamentos.test.tsx:1934` e `:1935`; `e2e/categorias-e-cartao.spec.ts:678` | ✅ |
| 8 | Título do grupo é cabeçalho das linhas dele; títulos de coluna uma vez só | `src/components/tabela-lancamentos.test.tsx:1943` a `:1952` (`scope="rowgroup"`, um `thead`, dois `tbody`, `colspan` igual ao número de colunas); `e2e/categorias-e-cartao.spec.ts:696` e `:699` | ✅ |
| 9 | Em 360 px, título e subtotal numa linha, sem rolagem horizontal | `e2e/categorias-e-cartao.spec.ts:479` e `:481` | ✅ |
| 10 | Em 360 px, com "Fixos" e os dois grupos: título do 1º grupo com até 32 px, e o 1º lançamento de uma linha dentro de 640 px | `e2e/categorias-e-cartao.spec.ts:490` a `:492` (a linha "Fixos" está lá), `:499` a `:501` | ✅ |
| 11 | A partir de 1.280 px, título com até 48 px | `e2e/categorias-e-cartao.spec.ts:687` | ✅ |

### Edge cases

- [x] Mês sem gasto com categoria: aviso, sem faixa e sem botão. `src/components/grafico-categorias.test.tsx:383` a `:385`.
- [x] Bloco do Cartão sem linha: "Nenhum lançamento neste bloco.", sem título. `src/components/tabela-lancamentos.test.tsx:1962` e `:1963`.
- [x] Troca de mês com o resto aberto: o mês novo abre curto. `e2e/categorias-e-cartao.spec.ts:409` a `:413`. Guardar o
  estado entre meses (E34) morre em `:409`.

**Contagem**: 24 de 24 critérios com prova que distingue o resultado (CCG-01: 13 de 13; CCG-02: 11 de 11). 3 de 3
edge cases. Nenhuma imprecisão de spec. Um critério (CCG-01 AC 13) tem, no mesmo teste, uma asserção que falha
sozinha (G8).

---

## Sensor de discriminação: 110 falhas, 104 mortas

Dois worktrees temporários em `d326457`, em `/private/tmp/claude-502/s/041082277549/scratchpad/verif-ccg3/`, cada um
com `node_modules` próprio (`pnpm install --frozen-lockfile --offline`). Os 23 testes do e2e da fatia e os 129 dos
quatro arquivos de vitest passam lá sem falha injetada. Uma falha por vez, arquivo restaurado depois de cada uma.

- 56 falhas no navegador (`e2e/categorias-e-cartao.spec.ts` inteiro): 52 mortas.
- 55 falhas nos testes de função e de componente (`vitest`): 52 mortas.
- Uma rodou nos dois níveis (R02) e sobrevive nos dois. São 110 falhas distintas, e 6 sobrevivem.

Quatro mortes da primeira passada foram pelo motivo errado: três pela asserção de `:460` falhando sozinha (N05b,
E35b, E38) e uma por estouro de 5 s em `:378` com a máquina carregada (R06). Rodei as quatro de novo, sem parar na
primeira falha, e todas morrem pelo motivo certo. Estão na tabela com a asserção certa.

### Os seis sobreviventes da rodada 2

| Id | Onde | Falha | Agora | Quem mata |
| --- | --- | --- | --- | --- |
| N09 | `src/components/grafico-categorias.tsx:165` | Nome cortado sem reticências | ✅ Morta | `e2e/categorias-e-cartao.spec.ts:457` |
| B06 | `src/components/grafico-categorias.tsx:151` | De 640 a 767 px a linha mede 34,75 px | ✅ Morta | `e2e/categorias-e-cartao.spec.ts:563` |
| B07 | `src/components/grafico-categorias.tsx:156`, `:157`, `:165` | De 640 a 767 px o nome que não cabe quebra a linha | ✅ Morta | `e2e/categorias-e-cartao.spec.ts:571` |
| N05b | `src/components/grafico-categorias.tsx:156`, `:157`, `:165` | Corte do nome também a partir de 768 px | ✅ Morta | `e2e/categorias-e-cartao.spec.ts:545` |
| N11b | `src/components/grafico-categorias.tsx:165` | Nome curto cortado mesmo cabendo (48 px) | ✅ Morta | `e2e/categorias-e-cartao.spec.ts:333` |
| N11 | `src/components/grafico-categorias.tsx:165` | Nome comprido cortado além do necessário (96 px) | ✅ Morta | `e2e/categorias-e-cartao.spec.ts:460` (`Received: 83,66`) |

### Sobreviventes agora (6)

| Id | Onde | Falha | Toca critério? | Lacuna |
| --- | --- | --- | --- | --- |
| R04 | `src/components/grafico-categorias.tsx:165` | `truncate` sem `max-md:`: a partir de 768 px o nome comprido sai da linha | Não toca AC; toca o AD-033 e o "só no celular" da spec | G9, reprova |
| R15 | `src/components/grafico-categorias.tsx:156`, `:157`, `:165` | Corte do nome também a partir de 1.024 px | Não toca AC; toca o AD-033 | O12 |
| R02 | `src/components/grafico-categorias.tsx:173` | Valor com `shrink-0` em toda largura (o estado da rodada 2) | Não. Equivalente: as medidas de 768, 1.024 e 1.280 px são idênticas; só muda o `flex-shrink` calculado | Nenhuma |
| R05 | `src/components/grafico-categorias.tsx:157` | `min-w-0` sem `max-md:` | Não. Equivalente: as nove medidas são idênticas | Nenhuma |
| R03 | `src/components/grafico-categorias.tsx:167` | "acima do limite" com `shrink-0` em toda largura | Não. O aviso não aparece no app | O9 |
| R03b | `src/components/grafico-categorias.tsx:167` | "acima do limite" sem `shrink-0` | Não. O aviso não aparece no app | O9 |

Com o remendo aplicado no worktree temporário, R04 e R15 morrem, R02 e R05 continuam passando (são
equivalentes), e N09, N05b e N11 continuam morrendo.

### Mortas, por assunto

| Assunto | Falhas | Mortas | Quem mata |
| --- | --- | --- | --- |
| Novas sobre `704fc8d..d326457`: valor sem `shrink-0`, `shrink-0` do valor só a partir de 768 px, reticências só abaixo de 640 px, `truncate` só abaixo de 640 px, linha de 40 px, corte até 1.023 px, nome limitado por porcentagem (`src/components/grafico-categorias.tsx:151`, `:156`, `:157`, `:165`, `:173`) | 7 (R01, R06, R08, R09, R10, R14, R16) | 7 | `e2e/categorias-e-cartao.spec.ts:321`, `:333`, `:443`, `:545`, `:571`, `:576` |
| O corte do nome, amostra: sem `truncate`, sem `flex-nowrap`, sem `min-w-0`, nome encurtado no texto, valor cortado no lugar do nome | 5 (N01, N02, N03, N08, N10) | 5 | `e2e/categorias-e-cartao.spec.ts:440`, `:443`, `:448` |
| O limite de 768 px: seção curta só abaixo de 640 px; linhas, faixa, botão, placa e barra de 640 a 767 px; placa, barra, linhas e botão de 768 a 1.023 px; faixa e placa em 1.280 px (`src/components/grafico-categorias.tsx:109`, `:146`, `:163`, `:193`; `src/components/categorias-que-abrem.tsx:48`) | 12 (E35b, B01 a B05, E09, E11, E12, E16, E06, E08) | 12 | `e2e/categorias-e-cartao.spec.ts:514`, `:518`, `:529`, `:531`, `:533`, `:534`, `:557`, `:558`, `:559`, `:561`, `:562`, `:571` |
| O celular, amostra: linhas além da quinta, sexto segmento à vista, neutro ao abrir, barra à vista, lista sem acompanhar o botão, ordem e proporção da faixa, nome e valor em duas linhas, seção com mais de 360 px, estado lembrado entre meses | 11 (E01, E03, E03b, E05, E10, E14, E20, E21, E22, E23, E34) | 11 | `e2e/categorias-e-cartao.spec.ts:239`, `:257`, `:284`, `:288`, `:322`, `:354`, `:409`, `:427` |
| Posição do botão e da faixa | 3 (E25, E26, P03) | 3 | `e2e/categorias-e-cartao.spec.ts:247`, `:278` |
| Cartão no navegador: alturas do título, subtotal em outra linha, 640 px, nunca agrupar, título largo demais, "Avulsos" primeiro, "Ordenar por" ignorado (`src/components/tabela-lancamentos.tsx:582`, `:588`, `:593`, `:596`; `src/application/mes/grupos-do-cartao.ts:48`, `:53`) | 8 (E28, E29, E30, E31, E33, E36, E37, E38) | 8 | `e2e/categorias-e-cartao.spec.ts:472`, `:479`, `:481`, `:499`, `:501`, `:630`, `:687` |
| Corte em cinco e soma das demais (`src/application/mes/maiores-categorias.ts:10`, `:37`, `:38`, `:39`, `:45`, `:46`, `:47`) | 9 (U01 a U08, U08b) | 9 | `src/application/mes/maiores-categorias.test.ts:24`, `:30`, `:36`, `:43`, `:50`, `:54` |
| Faixa, cor, link e aviso no componente (`src/components/grafico-categorias.tsx:51`, `:75`, `:84`, `:106`, `:118`, `:121`, `:127`, `:128`, `:134`, `:150`, `:160`, `:163`, `:165`) | 15 (U09, U10, U11, U13, U14, U15, U16, U16b, U16c, U17, U18, U19, U20, U21, U48) | 15 | `src/components/grafico-categorias.test.tsx:41`, `:60`, `:74`, `:246`, `:249`, `:261`, `:262`, `:286`, `:349`, `:352`, `:362`, `:375`, `:385` |
| O botão: estado inicial, `aria-expanded`, `aria-controls`, fechar, os dois textos, soma e porcentagem (`src/components/categorias-que-abrem.tsx:37`, `:45`, `:46`, `:47`, `:57`, `:69`, `:70`) | 8 (U22, U23, U25, U26, U27, U28, U29, U30) | 8 | `src/components/grafico-categorias.test.tsx:278`, `:285`, `:286`, `:295`, `:303` |
| Grupos do Cartão na função: separação, ordem dos grupos, subtotal, um tipo só, ordem recebida, bloco inteiro num grupo, título (`src/application/mes/grupos-do-cartao.ts:39`, `:48`, `:50`, `:53`) | 9 (U31, U32, U33, U34, U36, U37, U38, U38b, U38c) | 9 | `src/application/mes/grupos-do-cartao.test.ts:34`, `:48`, `:49`, `:60`, `:72`, `:77`, `:81` |
| Grupos do Cartão no componente: só o Cartão agrupa, `scope`, `colSpan`, quantidade, "a pagar" no subtotal, linhas do grupo, nunca agrupar, coluna repetida, título, resumo do bloco (`src/components/tabela-lancamentos.tsx:398`, `:545`, `:582`, `:588`, `:591`, `:592`, `:595`, `:597`, `:601`) | 11 (U39 a U47, V32, V32b) | 11 | `src/components/tabela-lancamentos.test.tsx:1859`, `:1867`, `:1875`, `:1883`, `:1934`, `:1946`, `:1948` |

**Profundidade**: ampliada.
**Isolamento**: `git status --porcelain` da árvore real antes do sensor: `?? .specs/features/categorias-e-cartao/validation.md`.
Depois de remover os dois worktrees temporários (`git worktree remove --force`) e de restaurar `next-env.d.ts`, que
o `next dev` do e2e na árvore real tinha trocado (`git checkout -- next-env.d.ts`): o mesmo, linha por linha.

Os logs da primeira passada de sete falhas (N09, N05b, N11, R02, R04, R05, R15) foram sobrescritos quando as rodei
de novo contra o remendo. O resultado da primeira passada delas está em `mut-e2e.out`, na mesma pasta.

---

## Sondas no app

Spec de sonda só no worktree temporário, removido com ele. Nomes e valores genéricos. Cada medida numa leitura só,
com a página parada.

**Os três meses do teste e um mês de sonda com oito categorias de 52 a 61 letras, em oito larguras**

A sonda grava direto no banco, e por isso um nome passa em uma letra das 60 que o cadastro aceita.

| Largura | Linha | Seção fechada, oito nomes compridos | Aberta | Nome |
| --- | --- | --- | --- | --- |
| 360 px | 44 px | 338 px | 470 px, 8 linhas de 44 px | Cortado com reticências, vão de 12 px até o valor |
| 390 px | 44 px | 338 px | 470 px | Cortado com reticências, vão de 12 px |
| 640 px | 44 px | 338 px | 470 px | Cortado só o que não cabe: 3 de 8; o de 48 letras do teste, inteiro |
| 767 px | 44 px | 338 px | 470 px | Cortado só o que não cabe: 1 de 8; o de 60 letras em maiúsculas, cortado |
| 768 px | 50,5 a 97,5 px | Não há seção curta | — | Inteiro, `white-space: normal`, dentro da linha |
| 1.024 px | 50,5 a 97,5 px | — | — | Inteiro, dentro da linha |
| 1.280 px | 50,5 a 75 px | — | — | Inteiro, dentro da linha |
| 1.440 px | 50,5 a 97,5 px | — | — | Inteiro, dentro da linha |

Abaixo de 768 px, em todas as linhas: placa à vista, barra escondida, valor e porcentagem inteiros e dentro da
linha, na altura do nome. A partir de 768 px: as oito linhas, barra à vista, sem placa, sem faixa e sem botão.
Nenhuma rolagem horizontal e nenhum erro no console em nenhuma das 32 cargas.

**Defeitos reais achados na fatia**: nenhum. Fora da fatia: a hidratação com movimento reduzido, medida de novo.

---

## Gates, na árvore real, em `d326457`

| Gate | Resultado |
| --- | --- |
| `pnpm typecheck` | Passou |
| `pnpm lint` | Passou: 462 arquivos, nenhuma correção |
| `pnpm test:unit` | Passou: 161 arquivos, 2.648 testes; `src/domain` com 100% de branches (521 de 521) |
| `pnpm test:integration` | Passou: 28 arquivos, 498 testes |
| `pnpm build` | Passou |
| e2e, 7 arquivos que tocam as duas telas, uma execução | ❌ **Falhou**: 111 passaram, 1 falhou, em 6,1 min |

A falha do e2e é a G8: `e2e/categorias-e-cartao.spec.ts:460`, `Expected: <= 24`, `Received: 28,79`. Os outros 22
testes do arquivo passaram.

Os 7 arquivos: `categorias-e-cartao` (23), `visao-tres-colunas` (24), `lista-enxuta` (9), `categorias` (6),
`trocar-categoria` (6), `ordenar-lancamentos` (12) e `lancamentos-no-celular` (32). Não rodei a suíte inteira: desde
`704fc8d`, onde o autor informou 394 passando, a produção só mudou em duas classes de
`src/components/grafico-categorias.tsx`, e esses arquivos cobrem a tela dela. Com o gate já vermelho, a suíte
inteira não mudaria o veredito.

- **Testes na rodada 2**: 2.648 unitários e de componente, 21 no e2e da fatia.
- **Agora**: 2.648 e 23 no e2e da fatia (mais o nome inteiro em 768 px e o nome cortado em 767 px).
- **Pulados**: nenhum. Nenhum `skip`, `only` ou `todo` nos seis arquivos de teste da fatia.
- **Asserções removidas desde a rodada 2**: uma, reescrita mais forte (`e2e/categorias-e-cartao.spec.ts:451` a
  `:457`, que passou a ler também o `text-overflow`). `check_commit.py` aceita as seis mensagens.

---

## Qualidade do código

| Princípio | Estado |
| --- | --- |
| Código mínimo, sem recurso além do pedido | ✅ |
| Mudança cirúrgica: duas classes em `src/components/grafico-categorias.tsx` | ✅ |
| "A partir de 768 px nada muda" (AD-033) | ✅ medido; ⚠️ a prova deixa passar R04 (G9) |
| Segue os padrões do projeto | ✅ |
| AD-009: nomes genéricos e valores escolhidos pela conta nas fixtures | ✅ |
| Cada teste novo aponta para um critério ou edge case | ✅ |
| Valor afirmado é o da spec, e não o da implementação | ✅ |
| Teste determinístico | ❌ `e2e/categorias-e-cartao.spec.ts:460` (G8) |
| Guidelines seguidas: `AGENTS.md` | ✅ |

---

## Rastreabilidade

| Requisito | Estado na spec | Estado depois desta rodada |
| --- | --- | --- |
| CCG-01 | Implemented | ❌ Prova completa nos 13 ACs; o teste do AC 13 falha sozinho (G8) e a regra de "só no celular" deixa passar R04 (G9) |
| CCG-02 | Implemented | ✅ Verificado |

---

## `validate_state.py`

`python3 .claude/skills/tlc-spec-driven/scripts/validate_state.py categorias-e-cartao --root .` sai com código 1,
como deve: "validation.md verdict is FAIL - route the ranked gaps to fix tasks, then re-verify". O relatório
existe, tem veredito e tem evidência; o que falta é fechar G8 e G9.

---

## O que fazer

O remendo fecha G8, G9 e O12, e está pronto em
`/private/tmp/claude-502/s/041082277549/scratchpad/verif-ccg3/remendo-sugerido.diff` (só
`e2e/categorias-e-cartao.spec.ts`; o arquivo inteiro está em `remendo/` na mesma pasta). No worktree temporário
ele passou em `biome check` e em `tsc --noEmit`, os 24 testes passaram, e o teste de 360 px passou 60 vezes em 60.

1. G8: ler o vão numa leitura só, no teste do AC 13 em 360 px.
2. G9: no teste de 768 px, afirmar também que o nome fica dentro da linha.
3. O12, de carona: o mesmo teste em 1.280 px.
4. Depois, rodar o arquivo de e2e na árvore real e o teste de 360 px repetido (`--repeat-each 60`).

O ciclo de três rodadas acabou com o gate vermelho. Aplicar o remendo e verificar de novo, ou outro caminho, é
decisão do dono.

Não registrei lições com `lessons.py`: ficou fora do que me foi pedido. A que eu registraria: medida de posição em
tela que anima sai de uma leitura só, e remendo sugerido pelo Verifier também se roda repetido antes de entregar.
