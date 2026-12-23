# Editar lançamentos — Validação

## Validation: editar-lancamentos — **PASS** ✅

**Data**: 2026-12-23, rodada 2
**Spec**: `.specs/features/editar-lancamentos/spec.md`
**Intervalo do diff**: `6154463..be87865` (nesta rodada, `16708f6..be87865`)
**Verifier**: subagente independente (autor ≠ verificador)

A rodada 1 deu FAIL pelo G1. O commit `be87865` corrige o G1 no avulso e na parcela, e os 33 critérios têm
teste com o valor que a spec manda.

**O PASS depende do e2e verde.** Eu não rodei `e2e/editar-lancamentos.spec.ts` nem
`e2e/lancamentos-densos.spec.ts`. Só eles provam EDL-02 AC 11, EDL-03 ACs 6 e 7, a parte "a lista mostra os
dados novos" do EDL-02 AC 7 e as duas trocas de bloco dos Edge Cases.

**Condição cumprida** (nota do autor, 2026-12-23): a suíte e2e completa passou em seguida, 337 de 337, sobre o
código de `be87865`.

---

## Lacunas abertas, nenhuma bloqueia

### R1 (baixa, comportamento): a tela velha pode dizer "já estava tudo assim" quando não estava

A janela não relê o banco. Nenhum caso abaixo perde dado; os dois foram executados com o formulário, a
action e o Postgres.

- A outra pessoa mudou o valor de R$ 32,50 para R$ 99,99. Quem tem a janela aberta com 32,50 salva sem
  mexer, ou digita 32,50 de novo: a resposta é "Nada mudou: já estava tudo assim.", e o banco tem 99,99.
- A outra pessoa passou o gasto para um cartão. Quem tem a janela aberta com a conta marca "Um dinheiro que
  entra": a recusa diz "Escolha uma conta.", com a conta já escolhida, e salvar de novo repete a recusa. Só
  fechando e reabrindo com a lista atualizada se resolve.

**Correção possível**: a action devolver o que ficou gravado, e a janela mostrar isso.

### R2 (baixa, registro): o que ficou de fora no fixo

As duas linhas novas nas premissas são claras no principal: dizem que vale "a tela inteira de quem salvou
por último", que a edição pede um meio ativo e que são decisões do autor, não confirmadas. Falta:

- Dizer o **efeito** do meio arquivado: o seletor mostra outro meio, e nem o nome se corrige.
- Citar `docs/roadmap.md:103`, onde o dono já decidiu (2026-10-29) que a edição do fixo precisa oferecer o
  meio e a categoria arquivados. A spec apresenta o adiamento só como decisão do autor.
- Anotar a concorrência do fixo fora desta spec: não a achei no roadmap nem em `STATE.md`, então a "outra
  fatia" pode se perder.
- Corrigir a justificativa da linha do item, "O resto do app funciona assim": o fixo não funciona.

### R3 (baixa, teste): `router.refresh()` depois de salvar

Tirar a chamada não derruba teste executado (M25, rodada 1). Sem efeito visível que eu conheça, porque a
action já revalida a rota aberta.

---

## Rodada 2: o que foi corrigido

| Lacuna da rodada 1 | O que mudou | Conferido como |
| --- | --- | --- |
| G1, salvar desfazia o que outra pessoa mudou | A janela manda só o que difere do que tinha ao abrir ou ao salvar (`src/components/form-lancamento-avulso.tsx:113` e `:322`); o servidor completa com o banco de agora (`src/application/mes/editar-lancamento/handler.ts:96`) | ✅ Sondas abaixo e 9 mutantes mortos |
| G2, fixo com meio arquivado | Fora da fatia, registrado nas premissas | Registro avaliado em R2; o defeito continua |
| G3, trocas de bloco | Dois e2e novos, `:197` e `:218` | Lidos, não executados |
| G4, id do "⋯" na tabela | `src/components/tabela-lancamentos.test.tsx:1518` | ✅ M24 agora morre |
| G5, foco sem "⋯" à vista | EDL-02 AC 9 define o caso | ✅ Confere com o código |
| G6, "1 parcelas" | `src/components/edicao-na-lista.tsx:72` e a spec | ✅ Teste novo, N10 morto |

### Sondas do G1, pelo formulário de verdade, com a action e o Postgres

Testes descartáveis: abro o formulário, mudo o banco por fora e salvo.

| Situação | Resultado |
| --- | --- |
| A renomeia; B muda só o valor | ✅ Ficam os dois |
| Pago no selo; B muda só o nome | ✅ Continua pago na mesma data |
| O mesmo formulário salva de novo, depois de A renomear outra vez | ✅ O nome de A fica |
| Valor da parcela corrigido na linha; B muda só o nome | ✅ Valor e total da compra ficam |
| A muda seis campos; B muda só a pessoa | ✅ Só a pessoa muda |
| B digita enquanto a gravação está em andamento | ✅ O digitado vai na gravação seguinte |

---

## Critérios de aceite

`dominio.test` é `src/domain/mes/edicao-do-lancamento.test.ts`, `caso.test` é
`src/application/mes/editar-lancamento/handler.test.ts`, `action.test` é
`src/app/actions/lancamentos.integration.test.ts`, `form.test` é
`src/components/form-lancamento-avulso.test.tsx`, `janela.test` é `src/components/edicao-na-lista.test.tsx`,
`tabela.test` é `src/components/tabela-lancamentos.test.tsx`, `itens.test` é
`src/components/itens-editaveis.test.ts` e `e2e` é `e2e/editar-lancamentos.spec.ts`.

### EDL-01: gravar a edição

| AC | Resultado definido na spec | `arquivo:linha` e asserção | Resultado |
| --- | --- | --- | --- |
| 1 | Grava os campos do avulso, e nenhum outro muda | `src/app/actions/lancamentos.integration.test.ts:1047` compara o banco inteiro; o meio em `src/application/mes/editar-lancamento/handler.test.ts:165` | ✅ |
| 2 | Data de outro mês não muda o mês | caso.test `:155` `competencia: "2027-01"` com data de 2026-12-30; action.test `:1047` e `:1147` (mês no payload recusado) | ✅ |
| 3 | Compra e todas as parcelas, pagas inclusive, sem tocar em outra | action.test `:1088` compara as duas compras; só a data, `:1113` | ✅ |
| 4 | Valor só na parcela, total recalculado | action.test `:1088` `"1234"` só nela e total `"4234"`; caso.test `:217` | ✅ |
| 5 | Pago que continua pago mantém a data | `src/domain/mes/edicao-do-lancamento.test.ts:101`; caso.test `:173`; parcela paga em caso.test `:215` | ✅ |
| 6 | Marcado leva a data do lançamento; desmarcado apaga | dominio.test `:111` e `:119` `pagoEm: null`; gravação do marcado em action.test `:1047` | ✅ |
| 7 | Sem mudança não grava e diz | caso.test `:191` a `:193`; action.test `:1124` e `:1128` | ✅ |
| 8 | Inválido recusado, com o campo | `src/application/schemas/edicao-de-lancamento.schema.test.ts:36`, 6 mensagens; action.test `:1175` `["descricao"]` e `:1178` | ✅ |
| 9 | Inexistente, ou arquivado que não era dele, recusado | caso.test `:287` e `:291`, 4 casos; o arquivado que já era dele, `:261` | ✅ |
| 10 | Entrada em cartão recusada | caso.test `:281` e `:291`; dominio.test `:166`; action.test `:1189` | ✅ |
| 11 | Inexistente, excluído ou fixo recusados | caso.test `:301`, `:302` e `:313` | ✅ |
| 12 | Falha desfaz todas | action.test `:1211`, com o valor já gravado antes da falha | ✅ |
| 13 | Sem sessão, recusa | action.test `:1174` e `:1178`; primeira instrução em `:981` | ✅ |
| 14 | Revalida as cinco áreas | action.test `:1134` lista exata | ✅ |
| 15 | Grava só o campo mexido; o resto fica como está no banco, mesmo mudado depois de abrir | action.test `:1000` nome e cartão da outra pessoa; `:1010` valor corrigido na linha; `:1026` `pago_em: "2026-03-20"`; caso.test `:242` e `:250`; form.test `:496`, `:521` (depois de salvar) e `:540` (depois de recusa); `src/application/schemas/edicao-de-lancamento.schema.test.ts:42`; e2e `:252`. Refiz pelo formulário com a action e o Postgres: ver "Rodada 2" | ✅ |

### EDL-02: a janela

| AC | Resultado definido na spec | `arquivo:linha` e asserção | Resultado |
| --- | --- | --- | --- |
| 1 | "Editar" antes de "Excluir" | `src/components/tabela-lancamentos.test.tsx:1526` lista exata | ✅ |
| 2 | Fecha o menu, abre preenchida | `src/components/edicao-na-lista.test.tsx:135` a `:137`; todos os campos em `src/components/form-lancamento-avulso.test.tsx:450` a `:459` | ✅ |
| 3 | Três títulos | janela.test `:151`, texto exato | ✅ |
| 4 | Diz o alcance; sem natureza nem caixa | janela.test `:160` texto inteiro; form.test `:474` e `:475` | ✅ |
| 5 | Junto da data, continua no mês | form.test `:466` texto exato | ✅ |
| 6 | "(arquivado)" e "(arquivada)" escolhidos | form.test `:485` e `:486`; nome da conta arquivada em `src/application/mes/nomes-dos-cartoes.test.ts:66`; e2e `:289` | ✅ no avulso e na parcela; o fixo ficou fora, em premissa |
| 7 | Fica aberta, com um dos dois textos, e a lista muda | janela.test `:186` e `:187`; form.test `:503` e `:550`; a lista só no e2e, `:153` a `:156` | ✅, lista condicionada ao e2e |
| 8 | Mostra a mensagem e mantém o digitado | form.test `:558` (tela) e `:581` (servidor, 3 campos); sem campo, `:594` | ✅ |
| 9 | Foco volta ao "⋯", mesmo em outro bloco | janela.test `:197` e `:210`; e2e `:189` | ✅ |
| 10 | Reabrir mostra o gravado | janela.test `:222`; e2e `:265` | ✅ |
| 11 | 360, 1.024 e 1.280 px sem rolagem horizontal | e2e `:342`, na compra e no fixo | ✅ só no e2e |

### EDL-03: o fixo pela lista

| AC | Resultado definido na spec | `arquivo:linha` e asserção | Resultado |
| --- | --- | --- | --- |
| 1 | "⋯" com "Editar" e sem "Excluir", gasto e entrada | tabela.test `:857`, `:882` e `:1578` lista exata | ✅ |
| 2 | Mesma edição, preenchida, com o título | janela.test `:151`; dados do fixo em `src/components/itens-editaveis.test.ts:124` | ✅ |
| 3 | Vale para todos os meses; valor a partir do escolhido | janela.test `:242` texto inteiro | ✅ |
| 4 | Sem mudança, sem vigência nova | itens.test `:130` `valorCentavos: 1500`, o vigente; e2e `:311` conta 1 versão | ✅ |
| 5 | "Confirmar" continua | tabela.test `:1563`; e2e `:304` | ✅ |
| 6 | Linha do fixo até 48 px, vencida e confirmada | `e2e/lancamentos-densos.spec.ts`, DENS-01 AC 1 em 1.280, 1.536 e 1.920 px, com o Fixo A não pago, em mês passado, e confirmado | ✅ só no e2e |
| 7 | Fixos cabe na coluna | `e2e/lancamentos-densos.spec.ts`, LST-05 AC 3 em 1.024, 1.280 e 1.440 px | ✅ só no e2e |

### Edge cases

| Caso | Evidência | Resultado |
| --- | --- | --- |
| Cartão da compra vira conta, e o contrário | e2e `:210` a `:215`, em janeiro e fevereiro; o contrário em e2e `:184` | ✅ condicionado ao e2e |
| Entrada passa a gasto e muda de bloco | e2e `:227` e `:228`; de volta, `:234` | ✅ condicionado ao e2e |
| Datas diferentes ficam, se a data não foi mexida | dominio.test `:158` `"dataEvento" in campos` é `false` | ✅ |
| "Salvar" desligado enquanto grava | form.test `:611` `disabled` | ✅ |

Os textos da interface conferem com a spec.

---

## Sensor de discriminação

### Rodada 2, em `be87865`: 12 falhas, 12 mortas

| # | Arquivo | Falha injetada | Quem matou |
| --- | --- | --- | --- |
| N1 | `src/components/form-lancamento-avulso.tsx:115` | Manda todos os campos | ✅ form.test, janela.test |
| N2 | `src/components/form-lancamento-avulso.tsx:322` | A base não anda ao salvar | ✅ form.test |
| N3 | `src/components/form-lancamento-avulso.tsx:316` | A base anda antes da resposta | ✅ form.test |
| N4 | `src/components/form-lancamento-avulso.tsx:197` | Base com pago sempre falso | ✅ form.test |
| N5 | `src/components/form-lancamento-avulso.tsx:194` | Base sem a categoria | ✅ form.test |
| N6 | `src/application/mes/editar-lancamento/handler.ts:103` | "Sem categoria" vira "não mexi" | ✅ caso.test, action.test |
| N7 | `src/application/mes/editar-lancamento/handler.ts:106` | Pagamento ausente vira não pago | ✅ caso.test, action.test |
| N8 | `src/application/mes/editar-lancamento/handler.ts:100` | Valor ausente vira 1 centavo | ✅ caso.test, action.test |
| N9 | `src/application/schemas/edicao-de-lancamento.schema.ts:18` | Schema volta a exigir tudo | ✅ schema.test, form.test, action.test |
| N10 | `src/components/edicao-na-lista.tsx:72` | Título sempre no plural | ✅ janela.test |
| M24 | `src/components/tabela-lancamentos.tsx:430` | Tabela não passa o id ao "⋯" | ✅ tabela.test, que não matava na rodada 1 |
| M19 | `src/components/form-lancamento-avulso.tsx:173` | Trocar para cartão desmarca o pago | ✅ form.test, com a asserção nova |

### Rodada 1, em `16708f6`: 26 falhas

26 falhas, uma por vez, em worktree próprio já removido. **24 mortas por execução, 2 sobreviventes.**

| # | Arquivo | Falha injetada | Quem matou |
| --- | --- | --- | --- |
| M01 | `src/domain/mes/edicao-do-lancamento.ts:99` | Pago passa a ter a data do lançamento | ✅ dominio.test, caso.test |
| M02 | `src/domain/mes/edicao-do-lancamento.ts:64` | Plano leva todos os campos | ✅ dominio.test, caso.test |
| M26 | `src/domain/mes/edicao-do-lancamento.ts:74` | Aceita entrada em cartão | ✅ dominio.test, caso.test, action.test |
| M03 | `src/application/mes/editar-lancamento/handler.ts:47` | Edita lançamento excluído | ✅ caso.test |
| M04 | `src/application/mes/editar-lancamento/handler.ts:102` | Recusa o arquivado que já era dele | ✅ caso.test |
| M05 | `src/application/mes/editar-lancamento/handler.ts:118` | Aceita categoria arquivada nova | ✅ caso.test |
| M06 | `src/application/mes/editar-lancamento/handler.ts:84` | Só o valor mudou, diz que nada mudou | ✅ caso.test |
| M07 | `src/infrastructure/db/repositories/compra.repository.ts:174` | Parcelas pagas ficam de fora | ✅ action.test |
| M08 | `src/infrastructure/db/repositories/compra.repository.ts:171` | A compra não é gravada | ✅ action.test |
| M09 | `src/infrastructure/db/repositories/movimento.repository.ts:295` | `editarAvulso` alcança parcela | ✅ action.test |
| M10 | `src/app/actions/lancamentos.ts:242` | Sem transação | ✅ action.test |
| M11 | `src/app/actions/lancamentos.ts:231` | Sem recusa de sessão | ✅ action.test |
| M12 | `src/app/actions/lancamentos.ts:252` | Não revalida Simular | ✅ action.test |
| M13 | `src/application/schemas/edicao-de-lancamento.schema.ts:14` | Ignora o mês em vez de recusar | ✅ schema.test, action.test |
| M14 | `src/components/itens-editaveis.ts:42` | Fixo abre com o valor confirmado do mês | ✅ itens.test |
| M15 | `src/components/itens-editaveis.ts:71` | `geraFatura` invertido | ✅ itens.test |
| M16 | `src/components/edicao-na-lista.tsx:130` | Não procura o "⋯" novo | ✅ janela.test |
| M17 | `src/components/edicao-na-lista.tsx:125` | Formulário não desmonta ao fechar | ✅ janela.test |
| M18 | `src/components/edicao-na-lista.tsx:104` | Título parado no da abertura | ✅ janela.test |
| M19 | `src/components/form-lancamento-avulso.tsx:161` | Trocar para cartão desmarca o pago | ✅ form.test |
| M20 | `src/components/form-lancamento-avulso.tsx:169` | Meio arquivado fora das opções | ✅ form.test |
| M21 | `src/components/form-lancamento-avulso.tsx:359` | Natureza aparece na parcela | ✅ form.test |
| M22 | `src/components/menu-da-linha.tsx:160` | "⋯" sem id | ✅ janela.test |
| M23 | `src/components/tabela-lancamentos.tsx:436` | Fixo com "Excluir" | ✅ tabela.test |
| M24 | `src/components/tabela-lancamentos.tsx:430` | Tabela não passa o id ao "⋯" | ❌ Sobreviveu nesta rodada |
| M25 | `src/components/form-lancamento-avulso.tsx:293` | Sem `router.refresh()` depois de salvar | ❌ Sobrevive. Talvez nem o e2e pegue: a action já revalida a rota aberta. Sem efeito visível que eu conheça |

M24 morre desde `be87865`. As linhas da tabela são de `16708f6`.

---

## Qualidade do código

| Princípio | Situação |
| --- | --- |
| Mudança cirúrgica, segue os padrões, sem abstração à toa | ✅ |
| Domínio puro, centavos inteiros, competência como texto, sem dado real (AGENTS.md) | ✅ |
| Toda gravação na mesma transação | ✅ |
| Asserções batem com a spec | ✅ |
| Teste existente enfraquecido | ✅ Nenhum. Saíram dois testes de "Editar valor", que a spec substitui, e três e2e mudaram pelo mesmo motivo |

Investimento avulso não oferece "Editar" (`src/components/itens-editaveis.ts:54`), embora EDL-02 AC 1 diga
"um avulso". A spec agora registra a exceção.

## Gate

Rodado por mim em `be87865`, na cópia:

| Verificação | Resultado |
| --- | --- |
| Domínio e componentes | 2.540 passaram, 0 falharam (2.534 na rodada 1) |
| Integração completa, em banco próprio | 489 passaram, 0 falharam (486 na rodada 1) |
| Cobertura de branches em `src/domain` | 100% (519 de 519) |
| Biome, `next typegen` e `tsc --noEmit` | Sem apontamentos |
| Build e e2e | **Não rodei**: ficam com o autor |

Não há `tasks.md`; os três passos da spec estão nos commits `24d6b60` e `16708f6`, e a correção em `be87865`.

## Rastreabilidade

| Requisito | Situação |
| --- | --- |
| EDL-01 | Verified |
| EDL-02 | Verified, condicionado ao e2e verde nos ACs 7 e 11 e nas trocas de bloco |
| EDL-03 | Verified, condicionado ao e2e verde nos ACs 6 e 7 |
