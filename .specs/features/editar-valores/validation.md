# Editar valores — Validação

## Validation: editar-valores — **PASS** ✅

**Data**: 2026-12-23, rodada 1
**Spec**: `.specs/features/editar-valores/spec.md`
**Intervalo do diff**: `26f4077..b09ce09` (o `26f4077` em si fica fora)
**Verifier**: subagente independente (autor ≠ verificador)

O código cumpre os 22 critérios e os 2 edge cases. O PASS tem duas ressalvas:

- **EDV-02 AC 13 depende do e2e, que eu não rodei.** Só li `e2e/editar-valores.spec.ts`; quem roda é o
  autor, na sessão principal. Se ele falhar, este veredito cai.
- **Há um texto da spec a corrigir antes de entregar (G1).** Ela diz que no reenvio "vale a planilha".
  Para o avulso feito à mão isso não acontece: o gasto passa a contar duas vezes.

Sobreviveram 3 mutantes que mudam o comportamento (G2, G5 e G6). Nenhum revela erro no código atual.

---

## Critérios de aceite

Nas tabelas, `handler.test` é `src/application/mes/editar-valor/handler.test.ts`, `action.test` é
`src/app/actions/lancamentos.integration.test.ts` (Postgres real), `valor.test` é
`src/components/valor-editavel.test.tsx` e `tabela.test` é `src/components/tabela-lancamentos.test.tsx`.

### EDV-01: gravar o valor novo

| AC | Resultado definido na spec | `arquivo:linha` e asserção | Resultado |
| --- | --- | --- | --- |
| 1 | No avulso, gasto ou entrada, o valor novo só nele | `src/application/mes/editar-valor/handler.test.ts:96` `expect(movimento(id)).toEqual({ ...antes, valor: 1234 })` e `:97` (o outro fica em 2000), nas duas naturezas; `src/app/actions/lancamentos.integration.test.ts:800` compara as duas tabelas inteiras | ✅ |
| 2 | Só a parcela editada muda | handler.test `:114` `expect(valores()).toEqual([1000, 1234, 1000, 1000])`; action.test `:785` compara as duas tabelas inteiras | ✅ |
| 3 | Total = amortizado + soma das não canceladas | handler.test `:115` `expect(total()).toBe(4234)`; action.test `:785` `valor_total_centavos: "4234"` | ✅ |
| 4 | Continua pago, na mesma data | handler.test `:105` e `:132` `toMatchObject({ valor: 1234, pagoEm: ... })`; action.test `:785` e `:800`, com linha paga | ✅ |
| 5 | Recusa o que não é inteiro maior que zero, sem gravar | `src/application/schemas/edicao-de-valor.schema.test.ts:26` (zero, negativo, fração, texto, acima do inteiro seguro); handler.test `:172`, com a fotografia do estado em `:167`; action.test `:834` e `:838` `VALIDACAO`; aceita 1 centavo em handler.test `:179` | ✅ |
| 6 | "Esse lançamento não existe mais.", sem gravar | Inexistente: action.test `:836` `expect(resultado.erro.mensagem).toBe("Esse lançamento não existe mais.")`. Excluído: handler.test `:190` (avulso), `:199` (parcela) e `:210` (excluída entre as leituras), com o mesmo código | ✅ |
| 7 | Recusa a ocorrência de fixo, sem gravar | handler.test `:224` `toBe("LANCAMENTO_DE_FIXO")` | ✅ |
| 8 | Sem sessão, recusa sem gravar | action.test `:834` `NAO_AUTENTICADO`, `:838` e `:839`; `:775` confere a primeira instrução | ✅ |
| 9 | Revalida Lançamentos, Visão geral, Simular e a home | action.test `:811` compara a lista exata das quatro rotas | ✅, com teste fraco (G2) |

### EDV-02: editar na linha

| AC | Resultado definido na spec | `arquivo:linha` e asserção | Resultado |
| --- | --- | --- | --- |
| 1 | Botão sublinhado, com sinal e nome acessível | `src/components/valor-editavel.test.tsx:50` (`−R$ 10,00` e `+R$ 10,00`), `:51` `underline`; `src/components/tabela-lancamentos.test.tsx:1447`, em parcela, avulso no cartão, gasto do mês e entrada avulsa | ✅ |
| 2 | Campo com o valor atual, foco e texto selecionado | valor.test `:67` `toBe("10,00")`, `:68` foco, `:69` `toEqual([0, 5])` | ✅ |
| 3 | "Muda só a parcela n/t" | valor.test `:77` e `:78` (ligado por `aria-describedby`); tabela.test `:1471`; ausente no avulso em valor.test `:86` | ✅ |
| 4 | "Salvar" ou Enter grava e fecha | valor.test `:115` e `:116` `toEqual([[{ lancamentoId: "l-1", valorCentavos: 1234 }]])`; tabela.test `:1474` | ✅ |
| 5 | Mesmo valor fecha sem gravar | valor.test `:125` e `:126` `expect(acao).not.toHaveBeenCalled()` | ✅ |
| 6 | "Cancelar" ou Escape fecha sem gravar | valor.test `:142` e `:143` | ✅; com gravação em curso, a spec não define (G3) |
| 7 | Foco volta ao valor da linha | valor.test `:115` (salvar) e `:142` (desistir) | ✅ |
| 8 | "Informe um valor maior que zero.", campo aberto, sem servidor | valor.test `:158` a `:160`, com `abc`, `0`, `0,00` e `-5` | ✅ |
| 9 | Mensagem do servidor, campo aberto com o digitado | valor.test `:175` e `:176` `toBe("12,34")` | ✅ |
| 10 | "Editar valor" antes de "Excluir" | tabela.test `:1459` a `:1463`, lista exata dos botões do menu, nas quatro linhas | ✅ |
| 11 | Fecha o menu e abre o campo, com foco | valor.test `:97` `aria-expanded` `"false"` e `:98` foco | ✅; com o campo já aberto, a spec não define (G4) |
| 12 | Fixo com "Confirmar" e sem "⋯" | tabela.test `:1480`, `:1483` e `:1484` | ✅, com um ramo sem teste (G5) |
| 13 | Sem rolagem horizontal em 360, 1.024 e 1.280 px | `e2e/editar-valores.spec.ts:158`, `:163` e `:166`: `scrollWidth - clientWidth` menor ou igual a 0, com o campo, o menu e o aviso de excluir abertos | ⚠️ Lido, não rodado por mim |

### Edge cases

| Caso | `arquivo:linha` e asserção | Resultado |
| --- | --- | --- |
| Parcela anterior ou seguinte excluída fica fora do total | handler.test `:143` `expect(total()).toBe(2234)` cobre a **seguinte**. A **anterior** não tem teste: rodei uma sonda (2 e 4 excluídas, 3 paga e editada) e o total deu 2234, certo | ✅, falta o teste (G7) |
| Compra em andamento mantém o amortizado | handler.test `:156` `toMatchObject({ valorAmortizadoAnterior: 2000, valorTotal: 4234 })` | ✅ |

---

## Sensor de discriminação

Rodado num worktree à parte, com banco próprio, os dois já removidos. **45 mutantes: 40 mortos, 5
sobreviventes** (3 mudam o comportamento, 2 são equivalentes).

### Mortos

| Arquivo | Mutação | Quem matou |
| --- | --- | --- |
| `src/application/mes/editar-valor/handler.ts:63` | Reprecifica desta parcela em diante | handler.test, ACs 2 e 3; action.test, ACs 2 a 4 |
| `src/application/mes/editar-valor/handler.ts:45` | Sem checar o cancelado | handler.test, "avulso excluído" |
| `src/application/mes/editar-valor/handler.ts:48` | Sem recusar o fixo | handler.test, "ocorrência de fixo" |
| `src/application/mes/editar-valor/handler.ts:68` | Manda o total antigo | handler.test, ACs 2 a 4 e edge cases |
| `src/application/mes/editar-valor/handler.ts:68` | Grava a parcela sem atualizar o total | handler.test, ACs 2 e 3; action.test |
| `src/application/mes/editar-valor/handler.ts:39` | Aceita zero | handler.test, "valor 0" |
| `src/application/mes/editar-valor/handler.ts:54` e `:68` | Desmarca o pagamento | handler.test, AC 4; action.test |
| `src/application/schemas/edicao-de-valor.schema.ts:11` | Não estrito; aceita zero; aceita fração (3 mutantes) | `edicao-de-valor.schema.test.ts`, um caso para cada |
| `src/app/actions/lancamentos.ts:207` a `:210` | Tira cada `revalidatePath` (4 mutantes) | action.test, AC 9 |
| `src/app/actions/lancamentos.ts:189` | Ignora a sessão | action.test, "sem sessão" |
| `src/components/campo-de-valor.tsx:70` e `:82` | Texto não selecionado; campo sem foco (2) | valor.test, "abre com o valor atual, focado e selecionado" |
| `src/components/campo-de-valor.tsx:73` e `:77` | Enter não grava; Escape não fecha (2) | valor.test, "Enter grava" e "Escape fecha" |
| `src/components/campo-de-valor.tsx:51` | A recusa fecha o campo; a recusa apaga o digitado (2) | valor.test, AC 9 |
| `src/components/campo-de-valor.tsx:44`, `:68` e `:107` | Sem aviso; apoio sem ligação; erro sem `role="alert"` (3) | valor.test, ACs 3, 8 e 9 |
| `src/components/campo-de-valor.tsx:54` e `:100` | Sucesso não fecha; "Cancelar" grava (2) | valor.test, ACs 4 e 6 |
| `src/components/valor-editavel.tsx:57` | Mesmo valor chama o servidor; mesmo valor volta como recusa (2) | valor.test, AC 5 |
| `src/components/valor-editavel.tsx:71` | Foco não volta; rouba o foco na carga (2) | valor.test, ACs 4 a 7 e "não rouba o foco" |
| `src/components/valor-editavel.tsx:51`, `:54`, `:69` e `:74` | Abre vazio; total errado no apoio; sem sublinhado; sem nome da linha (4) | valor.test, ACs 1 a 3; tabela.test |
| `src/components/tabela-lancamentos.tsx:423` | Fixo com o campo de edição | tabela.test, AC 12 |
| `src/components/tabela-lancamentos.tsx:385` e `:388` | Fixo ganha o menu; ordem trocada; parcela sem "Editar valor" (3) | tabela.test, ACs 10 e 12 |
| `src/components/tabela-lancamentos.tsx:446` e `:454` | Entrada avulsa não editável; parcela não chega ao campo (2) | tabela.test, ACs 1 e 3 |

### Sobreviventes

| Arquivo | Mutação | Leitura |
| --- | --- | --- |
| `src/app/actions/lancamentos.ts:207` | `revalidatePath` da rota dinâmica sem o `"page"` | ❌ Lacuna G2 |
| `src/components/tabela-lancamentos.tsx:446` | Fixo sem previsto ganha o campo de edição | ❌ Lacuna G5 |
| `src/components/campo-de-valor.tsx:93` | "Salvar" não desabilita enquanto grava | ❌ Lacuna G6 |
| `src/components/valor-editavel.tsx:97` | Não chama `fechar()` | Equivalente: o foco indo para o campo já fecha o menu |
| `src/components/valor-editavel.tsx:97` | Abre o campo antes de fechar o menu | Equivalente: o React só monta o campo depois do clique, e o foco termina nele |

---

## Lacunas, por gravidade

### G1 (média, corrigir o texto antes de entregar): duas limitações da spec estão incompletas

Conferido com sondas nas funções de `src/domain/importacao`.

1. **"Reenvio da planilha depois de editar: vale a planilha" não vale para o avulso feito à mão.**
   Vale para a parcela, com qualquer diferença, e para o avulso que veio de planilha. O avulso feito à
   mão só é reconhecido com valor igual (`src/domain/importacao/reconhecer-avulsos.ts:81`). Editado, ele
   deixa de casar: a linha da planilha entra como gasto novo, o editado fica, e o mês conta os dois. É a
   regra do REEN-04, mas a edição torna o caso mais fácil de acontecer.
2. **"Diferença acima de R$ 1,00 entra como compra nova" está certo, mas falta a consequência.** A
   compra antiga continua gravada (`src/domain/importacao/planejar-importacao.ts`, `naoAparecem`), então
   aquele mês e os seguintes contam as duas. O limite é exato: 1,00 é reconhecido, 1,01 não
   (`src/domain/importacao/reconhecer-compras.ts:75`).
3. **Falta um caso: diferença de até R$ 1,00.** A importação regrava aquela parcela **e as seguintes**
   com o valor da aba (`src/domain/parcelamento/reprecificar-parcelas.ts:36`). Uma edição já feita num
   mês mais à frente da mesma compra se perde.

A limitação de duas pessoas editando a mesma compra confere: action.test `:862` e `:868` mostram o erro
e a parcela sem mudança. Se as duas editam a **mesma** parcela, o total fecha e vale a última.

**Correção**: reescrever essas linhas da spec e avisar o dono. Não muda código.

### G2 (média-baixa, teste): a conferência das rotas não vê o segundo argumento

O dublê em `src/app/actions/lancamentos.integration.test.ts:29` descarta o `"page"`. A documentação do
Next exige esse argumento em rota com segmento dinâmico, então perdê-lo quebraria a revalidação com o
teste verde. O e2e pega a falta em Lançamentos, onde a linha atualiza sem recarregar, mas não na Visão
geral nem em Simular. O dublê é anterior a esta fatia.

**Correção**: repassar os dois argumentos no dublê e comparar os pares.

### G3 (baixa, spec não define): desistir com a gravação em curso

Sonda: Enter, Escape antes da resposta, reabrir o campo e digitar. A primeira gravação acontece mesmo
assim e, ao terminar, fecha o campo reaberto e descarta o que foi digitado
(`src/components/campo-de-valor.tsx:54`). A janela é a da resposta do servidor. O fixo já era assim.

**Correção possível**: ignorar "Cancelar" e Escape enquanto grava.

### G4 (baixa, spec não define): "Editar valor" com o campo da linha já aberto

Sonda: o menu fecha e o foco fica no "⋯", sem ir ao campo, porque o botão procurado pelo id saiu da
tela (`src/components/valor-editavel.tsx:98`).

**Correção possível**: se o botão não existe, focar `editar-<id>`.

### G5 (baixa, teste): fixo sem valor previsto

O ramo de `src/components/tabela-lancamentos.tsx:446` mostra o valor como texto. Nenhum teste monta essa
linha. O app sempre grava o previsto, mas a coluna aceita nulo. Se o ramo quebrasse, o servidor ainda
recusaria a edição.

### G6 (baixa, teste e código): Enter repetido grava duas vezes

"Salvar" desabilita enquanto grava, sem teste. O Enter não tem essa trava
(`src/components/campo-de-valor.tsx:73`): a sonda com dois Enter chamou a action duas vezes. O valor é o
mesmo, então o resultado também é. O fixo já era assim.

### G7 (baixa, teste): parcela anterior excluída

O edge case diz "anterior ou seguinte", e só a seguinte tem teste. O comportamento está certo.

---

## Leitura crítica

- **Confirmação do fixo**: sem regressão. `valor-confirmavel.test.tsx` não mudou e passa, e o nome do
  campo, o marcador, o botão e a chamada são os mesmos. Há uma diferença, para melhor: depois de
  desistir, reabrir traz o campo vazio, e antes trazia o texto abandonado. Isso não tem teste. Ao
  fechar, o foco do fixo continua sem voltar ao valor, como antes; a spec deixa o fixo de fora.
- **Nomes acessíveis**: o botão é lido "R$ 10,00 de despesa, editar o valor de Compra A" e o campo,
  "Valor de Compra A". Eles se distinguem do fixo ("confirmar o valor de") e da categoria ("Categoria
  de"). O erro é anunciado por `role="alert"`, mas o campo não recebe `aria-invalid`.
- **Toque**: "Editar valor" no menu tem 44 px de altura mínima. "Salvar" e "Cancelar" são texto de
  13 px, herdado do fixo. Não medi, e nenhum critério desta spec pede.
- **E2e, por leitura**: cobre o fluxo pelo "⋯", o valor de fevereiro, o total do bloco, a Visão geral, a
  entrada paga e as três larguras. A Visão geral é aberta por navegação completa, então esse passo não
  prova a revalidação.

## Qualidade do código

| Princípio | Situação |
| --- | --- |
| Código mínimo, sem escopo a mais | ✅ Reusa `reprecificarSoAParcela`, `reprecificar` e `confirmarValorReal`; `CampoDeValor` tem dois usos |
| Mudança cirúrgica | ✅ |
| Segue os padrões | ✅ `requireSession` primeiro, Zod no servidor, erros em união fechada (AGENTS.md) |
| Dinheiro em centavos, domínio puro, sem dado real | ✅ AD-001, AD-006 e AD-009 |
| Asserções batem com a spec | ✅ |
| Todo teste tem critério | ✅ |

## Gate

Rodado por mim no worktree à parte, em `b09ce09`:

| Verificação | Resultado |
| --- | --- |
| Domínio e componentes | 2.428 passaram, 0 falharam (antes da fatia: 2.378; +50) |
| Integração, só `lancamentos.integration.test.ts` | 45 passaram, 0 falharam (antes: 37; +8) |
| Biome em `src` e no e2e novo | Sem apontamentos |
| `tsc --noEmit` | Só faltaram `PageProps` e `LayoutProps`, que o `next typegen` gera e eu não rodei |
| Integração completa, build e e2e | **Não rodei**: ficam com o autor, na sessão principal |

Nenhum teste foi removido, enfraquecido ou pulado. Não há `tasks.md`; os dois passos da spec estão nos
commits `0379706` e `b09ce09`.

## Rastreabilidade

| Requisito | Situação |
| --- | --- |
| EDV-01 | Verified |
| EDV-02 | Verified, condicionado ao e2e verde no AC 13 |

---

## Depois do relatório (nota do autor, não do Verifier)

- **AC 13:** `e2e/editar-valores.spec.ts` passou inteiro (2026-12-23), já com as correções abaixo. A
  condição do veredito foi cumprida.
- **G1:** o texto da spec foi corrigido e diz o que acontece no reenvio com o avulso feito à mão.
- **Demais lacunas:** ganharam teste ou correção em `fix(lancamentos)`: o campo ignora gravar, Escape e
  Cancelar enquanto grava; "Editar valor" com o campo aberto leva o foco a ele.
