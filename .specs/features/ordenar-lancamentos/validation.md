# Ordenar lançamentos e mostrar o cartão — Validação

## Validation: ordenar-lancamentos — **PASS** ✅

**Data**: 2026-12-23, rodada 2
**Spec**: `.specs/features/ordenar-lancamentos/spec.md`
**Intervalo do diff**: `b2ef895..11fef54` (nesta rodada, só `67f1de8..11fef54`)
**Verifier**: subagente independente (autor ≠ verificador)

A rodada 1 deu FAIL pelo ORD-02 AC 7. O commit `11fef54` corrigiu esse critério e as outras seis lacunas.
O PASS tem duas ressalvas:

- **Depende do e2e verde.** Eu não rodei `e2e/ordenar-lancamentos.spec.ts` nem `e2e/lista-enxuta.spec.ts`.
  O autor diz que os dois passaram em `11fef54`; a suíte completa ainda vai rodar.
- **O dono precisa saber de um custo** que a spec agora registra (R1): a parcela vencida de 20 letras mede
  54 px até 1.580 px, onde media 45 antes desta fatia. A de 29 letras a vencer também cresce.

---

## Critérios de aceite

`ordenar.test` é `src/application/mes/ordenar-lancamentos.test.ts`, `nomes.test` é
`src/application/mes/nomes-dos-cartoes.test.ts`, `seletor.test` é
`src/components/seletor-de-ordem.test.tsx`, `tabela.test` é `src/components/tabela-lancamentos.test.tsx`,
`cookie.test` é `src/lib/ordem-dos-lancamentos.test.ts` e `e2e` é `e2e/ordenar-lancamentos.spec.ts`.

"Sonda da página" é um teste descartável meu: a página de verdade, renderizada no servidor contra um
Postgres próprio, com o cookie trocado a cada vez.

### ORD-01: ordenar a lista

| AC | Resultado definido na spec | `arquivo:linha` e asserção | Resultado |
| --- | --- | --- | --- |
| 1 | Última, faltam 1, faltam 2... | `src/application/mes/ordenar-lancamentos.test.ts:31` lista exata, com 0, 1, 2 e 10 restantes; `:45` `["D", "B", "C", "A"]`, em que total e número dariam outra ordem; e2e `:186` | ✅ |
| 2 | Mesmo número de restantes, por nome | ordenar.test `:51` `toEqual(["Água", "bota", "Curso"])` | ✅ |
| 3 | Sem parcela depois de todas, por nome | ordenar.test `:31` ("Abelha", "Zebra" no fim); e2e `:186` | ✅ |
| 4 | Alfabética do português, sem caixa nem acento | ordenar.test `:59` `["abelha", "água", "Azul", "Bota", "zebra"]`; e2e `:195` | ✅ |
| 5 | Empate mantém a ordem de "Data", igual em toda carga | ordenar.test `:81` `toEqual(lista)`, em NOME e PARCELAS, com "Água", "agua", "ÁGUA" e "Agua" | ✅ |
| 6 | Data: da mais antiga para a mais nova | ordenar.test `:87` devolve a lista como veio; a ordem do banco em `src/infrastructure/db/repositories/movimento.repository.integration.test.ts:145`; e2e `:182` | ✅ |
| 7 | "Data", "Parcelas acabando", "Nome (A a Z)", nessa ordem, no cartão de filtros | `src/components/seletor-de-ordem.test.tsx:23` lista exata; `src/components/filtros-de-lancamentos.test.tsx:171` e `:172` | ✅ |
| 8 | Reordena sem mudar filtro, total nem contagem | seletor.test `:41` e `:44` (grava e depois pede a lista); e2e `:187` `"6 lançamentos. Total R$ 60,00"` e `:188` URL igual. Sonda da página: total e contagem iguais nas três ordens | ✅ condicionado ao e2e |
| 9 | Última ordem, em qualquer mês, no aparelho | seletor.test `:41` `path=/; max-age=31536000`; `src/lib/ordem-dos-lancamentos.test.ts:7`; e2e `:191` (recarga) e `:205` (outro mês). Sonda da página: o cookie muda a lista e o seletor | ✅ condicionado ao e2e |
| 10 | Sem escolha ou valor desconhecido: Data | cookie.test `:11`, com ausente, vazio, `VALOR` e `nome`; e2e `:181`. Sonda da página: sem cookie e com `lixo`, Data | ✅ |
| 11 | A ordem vale para o que sobrou do filtro | e2e `:201` `["abelha", "Água", "Curso"]`. Sonda da página: o mesmo resultado | ✅ condicionado ao e2e |

### ORD-02: mostrar o cartão

| AC | Resultado definido na spec | `arquivo:linha` e asserção | Resultado |
| --- | --- | --- | --- |
| 1 | A partir de 1.280 px, coluna entre Categoria e Data, com o cartão de cada linha | `src/components/tabela-lancamentos.test.tsx:1583` lista exata das colunas e `:1599` `toBe(cartao)`, em dois cartões; e2e `:227` e `:235` | ✅ condicionado ao e2e |
| 2 | Abaixo de 768 px, numa linha própria | e2e `:227` em 360 px, visível uma vez. Conferi a linha própria numa captura minha | ✅ condicionado ao e2e |
| 3 | De 768 a 1.279 px, embaixo da categoria | tabela.test `:1602`, na célula da categoria; e2e `:227` em 768 e 1.024 px | ✅ condicionado ao e2e |
| 4 | Sem cartão em Entradas, Fixos e Gastos do Mês | tabela.test `:1608` e `:1609`, nos três blocos; e2e `:231` | ✅ |
| 5 | Cartão arquivado mostra o nome | `src/application/mes/nomes-dos-cartoes.test.ts:37`; e2e `:227` (`ARQUIVADO`). Sonda da página: confere, com e sem filtro | ✅ |
| 6 | Cabe em 1.024, 1.280 e 1.440 px | e2e `:251` e `:252`; com o campo do valor aberto, `:299` e `:300`; `e2e/lista-enxuta.spec.ts:495`. Medi também em página estática: sobra 0 nas três, com o campo fechado e aberto | ✅ condicionado ao e2e |
| 7 | A partir de 1.280 px, linha até 48 px, inclusive com cartão comprido, parcela vencida e valor de milhar | e2e `:290` `toBeLessThanOrEqual(48)`, com vencida de 11 letras e a vencer de 20, R$ 1.234,56, em 1.280, 1.440, 1.536, 1.640 e 1.920 px; `:254`. Medi os mesmos casos: 45 px | ✅ condicionado ao e2e |

### Edge cases

| Caso | `arquivo:linha` e asserção | Resultado |
| --- | --- | --- |
| Nome que não cabe é cortado, com o inteiro no `title` | tabela.test `:1601` `getByTitle(cartao)`; o corte só aparece na altura, e2e `:254` | ✅ condicionado ao e2e |
| Ordem mudada em outra aba: o seletor mostra a ordem da lista | seletor.test `:53`, com `rerender`, `toBe("NOME")` | ✅ |
| Descrição longa quebra linha; 20 letras vencida mede 54 px até 1.580 px e 45 px a partir de 1.600 px | Sem teste. Medi: 54 px em 1.280, 1.440, 1.536 e 1.580 px e 45 px em 1.600, 1.640 e 1.920 px | ✅, só por medida minha (R3) |

---

## Rodada 2: o que foi corrigido

| Lacuna da rodada 1 | O que mudou | Conferido como |
| --- | --- | --- |
| G1, a coluna Cartão quebrava a linha baixa | `src/components/tabela-lancamentos.tsx:313`, `:362` e `:395`: coluna de 104 px (144 a partir de 1.640 px), nome fora da conta da largura, seletor de categoria com 144 px no bloco | ✅ Medido, tabela abaixo |
| G2, seletor parado quando a lista chega em outra ordem | `src/components/seletor-de-ordem.tsx:40` | ✅ Teste novo; 3 mutantes mortos |
| G3, ordenar pelo total passava | ordenar.test `:45` | ✅ Mutante morto |
| G4, distinguir acento passava | ordenar.test `:81` | ✅ Mutante morto |
| G5 e G6, textos da spec e do comentário | Premissas, AC 5 e `src/application/mes/ordenar-lancamentos.ts:10` | ✅ Lidos, conferem com o código |
| G7, número no nome | Premissa nova e ordenar.test `:73` | ✅ Mutante morto |

Altura da linha em px, parcela "2/12 · faltam 10", um cartão comprido no mês, ponteiro fino, no Chrome, em
página estática com a tabela, o CSS e as fontes do app:

| Descrição e valor | Largura | Antes da fatia | Rodada 1 | Agora |
| --- | --- | --- | --- | --- |
| 11 letras, R$ 1.234,56, vencida | 1.280 a 1.536 | 45 | 54 | **45** |
| 20 letras, R$ 1.234,56, a vencer | 1.280 a 1.536 | 45 | 54 | **45** |
| 20 letras, R$ 1.234,56, vencida | 1.280 a 1.536 | 45 | 76 | **54** |
| 20 letras, R$ 1.234,56, vencida | 1.920 | 45 | 54 | **45** |
| 29 letras, R$ 123,45, a vencer | 1.280 a 1.536 | 45 | 54 | **54** |

A sobra de 9 px em 1.536 px, com a linha vencida e o campo do valor aberto, também sumiu.

**A mudança em `e2e/lista-enxuta.spec.ts` é substituição legítima, e não enfraquecimento.** LST-05 AC 5 pede
"uma largura fixa a partir de `md`", sem dizer 176. O teste continua exato: 144 px no bloco do cartão a
partir de 1.280 px e 176 px no resto (`:460`), e confere que há 2 seletores no bloco do cartão (`:456`).
Os mutantes "144 em todo bloco", "144 desde 768 px" e "176 no cartão" falham nessa conferência.

---

## Lacunas abertas, nenhuma bloqueia

### R1 (baixa, decisão do dono): descrições médias passam a ocupar duas linhas

Com 20 letras e vencida, de 1.280 a 1.580 px. Com 29 letras, R$ 123,45 e a vencer, de 1.280 a 1.536 px, caso
que a spec não registra. As duas mediam 45 px antes e medem 54 agora. A spec trata como descrição longa, que DENS-01 já aceitava, mas antes da fatia elas
cabiam. É escolha do autor, ainda não confirmada. Tirar o ano da data daria mais espaço.

### R2 (baixa, produto): o nome do cartão mostra cerca de 10 letras até 1.640 px

`src/components/tabela-lancamentos.tsx:395`. Sobram 80 px para o nome: "Cartão Roxo" cabe, e "Cartão Preto
de nome bem comprido" vira "Cartão Pre…". Dois cartões com o mesmo começo ficam iguais na lista, e só o
`title` os separa. A spec permite o corte. **Sugestão**: conferir com o dono se os nomes dele cabem.

### R3 (baixa, teste): três medidas da spec sem teste

- A coluna de 144 px a partir de 1.640 px e a letra de 13 px: tirar qualquer uma passa em tudo.
- Os 54 px da descrição de 20 letras vencida.

São premissas, e não critérios. **Correção possível**: medir a largura da coluna em 1.640 px no e2e.

### R4 (baixa, texto): `lista-enxuta/spec.md` não aponta para a mudança

A troca de 176 para 144 px está nesta spec, mas o LST-05 AC 5 (`.specs/features/lista-enxuta/spec.md:190`)
não diz que foi alterado, como o AC 1 diz. **Correção**: uma nota no AC 5.

---

## Sensor de discriminação

Worktree próprio, já removido.

### Rodada 2, em `11fef54`: 15 mutantes, 13 mortos, 2 sobreviventes

| Arquivo | Mutação | Resultado |
| --- | --- | --- |
| `src/application/mes/ordenar-lancamentos.ts:32` | Ordena pelo total; ordena pelo número | ✅ Mortos, ordenar.test |
| `src/application/mes/ordenar-lancamentos.ts:22` | Distingue acento; sem ordem numérica | ✅ Mortos, ordenar.test |
| `src/components/seletor-de-ordem.tsx:40` | Não acompanha a prop; acompanha com o valor antigo; volta à guardada a cada escolha | ✅ Mortos, seletor.test |
| `src/components/tabela-lancamentos.tsx:313` | Coluna de 144 px desde 1.280 px | ✅ Morto: 54 px |
| `src/components/tabela-lancamentos.tsx:362` | Seletor não cede largura; cede em todo bloco; cede desde 768 px | ✅ Mortos: 54 px e larguras do seletor |
| `src/components/tabela-lancamentos.tsx:395` | Nome conta na largura; sem corte | ✅ Mortos: 54 a 98 px |
| `src/components/tabela-lancamentos.tsx:313` | Sem alargar a partir de 1.640 px | ❌ Sobrevive (R3) |
| `src/components/tabela-lancamentos.tsx:395` | Nome em 15 px, e não 13 | ❌ Sobrevive (R3) |

Os 8 de `tabela-lancamentos.tsx` só o e2e pega. Refiz as medidas dele, com os mesmos nomes, valores e
larguras, em página estática: o original passa, e os resultados acima são dessa página.

### Rodada 1, em `67f1de8`: 49 mutantes

39 mortos pelos testes, 7 que só o e2e mata e 3 sobreviventes, todos mortos agora (G3, G4 e G7). O código
que os 39 atingem não mudou nesta rodada, fora o seletor e a tabela, cobertos acima.

---

## Leitura crítica

- **Página**: filtra, soma e só então ordena; total, contagem e chips não dependem da ordem.
- **Troca de mês**: o `refresh` do Next 16.3.5 descarta o cache das telas já visitadas (li o código), então
  voltar a um mês aberto antes não deve trazer a ordem antiga. O e2e só cobre ir ao mês seguinte.
- **Consulta extra**: nenhuma com cartões ativos; uma por cartão arquivado que apareça no bloco, depois das
  outras consultas da página.
- **Nome duplicado**: o que não se vê usa `display: none`. Na árvore de acessibilidade em 360 px o cartão
  aparece uma vez.
- **Seletor**: com duas escolhas muito rápidas, ele pode voltar por um instante à primeira, até a segunda
  resposta chegar. Deduzi do código; ele se acerta sozinho.
- **Celular**: o nome fica entre a categoria e a data, sem rótulo e sem corte. A partir de 1.280 px em tela
  de toque, o nome cortado não tem como ser visto inteiro, porque `title` pede ponteiro.
- **Em 768 px** a tabela já passava da margem antes desta fatia, com a mesma sobra.

## Qualidade do código

| Princípio | Situação |
| --- | --- |
| Código mínimo, mudança cirúrgica, segue os padrões | ✅ O cookie repete o desenho dos blocos recolhidos |
| Domínio puro, sem dado real (AGENTS.md) | ✅ |
| Asserções batem com a spec | ✅ |
| Todo teste tem critério | ✅ |
| Teste existente enfraquecido | ✅ Nenhum. Mudaram duas listas exatas: 4 seletores em vez de 3, e a coluna Cartão em `lista-enxuta`. A largura do seletor em `lista-enxuta` é substituição legítima |

## Gate

Rodado por mim:

| Verificação | Resultado |
| --- | --- |
| Domínio e componentes, em `11fef54` | 2.461 passaram, 0 falharam (+29 testes na fatia, 3 nesta rodada) |
| Biome e `tsc --noEmit`, em `11fef54` | Sem apontamentos |
| Integração, só `movimento.repository`, em `67f1de8` | 30 passaram, 0 falharam. Não repeti: o repositório não mudou |
| Integração completa, build e e2e | **Não rodei**: ficam com o autor |

Não há `tasks.md`; os dois passos da spec estão nos commits `67f1de8` e `11fef54`.

## Rastreabilidade

| Requisito | Situação |
| --- | --- |
| ORD-01 | Verified, condicionado ao e2e verde nos ACs 8, 9 e 11 |
| ORD-02 | Verified, condicionado ao e2e verde nos ACs 1, 2, 3, 6 e 7 e no corte do nome |

---

## Depois do relatório (nota do autor, não do Verifier)

- **E2e:** 325 passaram, 0 falharam (2026-12-23), com a máquina livre. A condição do veredito foi cumprida.
- **Integração completa:** 471 passaram. Build e `site:verificar` passaram.
- **R1 e R4:** textos ajustados nas specs. **R2:** contado ao dono na entrega. **R3:** aberta.
