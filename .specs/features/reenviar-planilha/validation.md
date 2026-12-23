# Reenviar a planilha de um mês já importado — Validação

## Validation: reenviar-planilha — **FAIL** ❌

**Data**: 2026-12-23
**Spec**: `.specs/features/reenviar-planilha/spec.md`
**Intervalo do diff**: `fde68b6..788635e`
**Verifier**: subagente independente (autor ≠ verificador)

O gate está verde, mas o reenvio **falha inteiro em Postgres real** quando a planilha nova tira uma
compra que começou no próprio mês (`1/N`), que é o caso do pedido, e **não é idempotente** com dois
fixos ou duas entradas fixas de mesmo nome e meio. Os dois foram provados por teste no scratch. Nenhum
dos dois perde dado em silêncio: o primeiro desfaz tudo e mostra erro; o segundo aparece na conferência.

---

## Tasks

T1 a T8 marcadas como feitas em `tasks.md`. T3 e T5 ficam parciais por causa de F1 e F2.

---

## Checagem ancorada na spec

`PR` = `src/domain/importacao/planejar-reenvio.test.ts`; `GR` =
`src/application/importacao/gravar-reenvio/handler.test.ts`; `PV` =
`src/application/importacao/prever-importacao/handler.test.ts`; `AI` =
`src/app/actions/importacao.integration.test.ts`; `CT` = `src/application/ports/reenvio.contrato.ts`
(fake e Postgres); `CR` = `src/components/importacao/passo-conferencia-reenvio.test.tsx`. A linha é a do
início do teste.

| Critério | Resultado definido na spec | Evidência | Resultado |
| --- | --- | --- | --- |
| REEN-01 AC 1 | texto "Você também pode reenviar…" | `src/components/importacao/passo-arquivo.test.tsx:175` `getByText(PODE_REENVIAR)` | ✅ |
| REEN-01 AC 2 | aviso com o mês, e continua | `src/components/importacao/passo-arquivo.test.tsx:187` `getByText(JA_IMPORTADO)`, `aoContinuar` com `2026-10` | ✅ |
| REEN-01 AC 3 | importado é reenvio | `PV:174` e `PV:182` `tipo` = `"REENVIO"` | ✅ |
| REEN-01 AC 4 | `IMPORTACAO_FORA_DE_ORDEM` com a esperada e a frase do reenvio, sem gravar | `PV:197` `{ esperada: "2026-12" }`; `AI:527` mensagem exata e `fotografia()` igual | ✅ |
| REEN-02 AC 1 | reconhece, não cria | `PR:194` `escritas` = `{}` | ✅ (sem homônimos; ver F2) |
| REEN-02 AC 2 | valor só na ocorrência de M | `PR:222` `valoresDoMes`; `GR:189` novembro igual; `GR:207` versões | ✅ |
| REEN-02 AC 3 | início e fim em M | `GR:207` `inicio` e `fim` = `2026-10` | ✅ |
| REEN-02 AC 4 | cancela só a de M, não recria | `PR:251` `foraDoMes`; `CT:81` | ✅ |
| REEN-02 AC 5 | vigência, sem fim, encerramento | `PR:290`; `GR:259` `fim` = `2026-09` | ✅ |
| REEN-02 AC 6 | reativa com o valor da linha | `PR:259`; `GR:223` `12500`; `CT:106` | ✅ |
| REEN-02 AC 7 | mantém e lista como não lida | `PR:277` `escritas` = `{}`, `naoLidas` | ✅ |
| REEN-03 AC 1 | reconhece com qualquer diferença, a mais próxima | `PR:319`, `PR:329` | ✅ |
| REEN-03 AC 2 | só a parcela `n`; total refeito | `GR:355` `total: 215000` | ✅ |
| REEN-03 AC 3 | parcelas de `n` a `t` | `GR:331` três parcelas de 7000 | ✅ |
| REEN-03 AC 4 | junta-se à compra de M + 1, até 100 centavos | `PR:377` (diferença de 100), `PR:413`; `GR:376`; `CT:154` | ✅ |
| REEN-03 AC 5 | cancela a de M e as seguintes não pagas | `PR:428`, `GR:398` (fake, compra `2/5`); `AI:695` (Postgres, `2/5`). **Com `1/N`, em Postgres, dá `ERRO_INESPERADO`** | ❌ **F1** |
| REEN-03 AC 6 | conservação violada desfaz tudo | `CT:184` `CONSERVACAO_VIOLADA`; `AI:732` | ✅ |
| REEN-04 AC 1 | igual de planilha: sem alteração | `PR:460` | ✅ |
| REEN-04 AC 2 | igual à mão: não cria, marca | `PR:475` `JA_LANCADO_A_MAO`; `GR:496` | ✅ |
| REEN-04 AC 3 | grava no avulso de planilha | `PR:487`; `GR:455` mesmo id, `9000` | ✅ |
| REEN-04 AC 4 | cria avulso com origem de planilha | `PR:497`; `GR:470` `fonte` = `PLANILHA` | ✅ |
| REEN-04 AC 5 | cancela o não reconhecido | `PR:534`; `GR:455` | ✅ |
| REEN-04 AC 6 | um avulso por linha | `PR:541`; `GR:482` três avulsos | ✅ |
| REEN-05 AC 1 | pago fora da planilha fica | plano: `PR:578`; compra `GR:407`; avulso `GR:508`. **Fixo: a carga não é testada (M27 vivo)** | ⚠️ **F4** |
| REEN-05 AC 2 | feito à mão fica | plano: `PR:578`, `PR:604`; compra `GR:417`; avulso `GR:508`. **Fixo: idem (M34 vivo)** | ⚠️ **F4** |
| REEN-05 AC 3 | preserva a data de pagamento | `GR:278`, `GR:520` | ✅ |
| REEN-05 AC 4 | nada antes de M | `GR:302` outubro igual | ✅ |
| REEN-06 AC 1 | falha desfaz tudo | `AI:782` `fotografia()` igual | ✅ |
| REEN-06 AC 2 | mesmo arquivo: zero, zero, zero | `GR:140`, `AI:746`, sem fixos homônimos. **Com homônimos: 2 alterados** | ❌ **F2** |
| REEN-06 AC 3 | um depois do outro | `AI:764` `[[0,0],[3,3]]`; `AI:590` | ✅ |
| REEN-06 AC 4 | próximo continua o mesmo | `GR:140` `proxima: "2026-12"` | ✅ |
| REEN-06 AC 5 | meses atualizados sem recarga | `AI:798` `revalidatePath("/", "layout")`; `e2e/reenviar-planilha.spec.ts:118` | ✅ |
| REEN-07 AC 1 | título, totais, confirmação | `CR:56`, `CR:65`; `GR:542` | ✅ |
| REEN-07 AC 2 | os oito destinos | `CR:77`, `CR:88`, `CR:99`, `CR:112` textos exatos | ✅ |
| REEN-07 AC 3 | "Sai de", com parcelas e último mês | `CR:124` | ✅ |
| REEN-07 AC 4 | "Fica…", com o motivo | `CR:133` | ✅ |
| REEN-07 AC 5 | "Atualizar <mês>" | `CR:65` | ✅ |
| REEN-07 AC 6 | "Nada mudou…", desabilitado | `CR:151` | ✅ |
| REEN-07 AC 7 | "<mês> atualizado" e as três contagens | `src/components/importacao/dialogo-importacao.test.tsx:415` | ✅ |

**Total**: 39 ACs; 35 ✅, 2 com defeito (REEN-03 AC 5, REEN-06 AC 2), 2 com lacuna de teste (REEN-05
AC 1 e 2, no caso do fixo).

### Edge cases

- [x] Banco com lançamentos e sem importação: `PV:79` `IMPORTACAO_BANCO_NAO_VAZIO`
- [x] Ocorrência não materializada: `GR:241`, resumo e mês iguais
- [x] "Tipo" desconhecido: `PR:653`, `GR:555`. O diálogo leva ao passo 2 pelo caminho comum aos dois
      tipos de prévia; não há teste de tela com prévia de reenvio pendente
- [ ] Linhas em outra ordem: `PR:625` passa, mas seus fixos têm nomes diferentes. Com homônimos,
      altera (**F2**)

---

## Defeitos de comportamento

### F1 (Blocker): tirar uma compra `1/N` derruba o reenvio inteiro

- **Onde**: `src/application/importacao/gravar-reenvio/handler.ts:73` chama `excluirParcelas`, que grava
  o total em `src/infrastructure/db/repositories/compra.repository.ts:245`.
- **Causa**: sem parcela paga e sem amortizado, o total novo é 0. O `CHECK`
  `compra_parcelada_parcela_min_um_centavo` (`drizzle/0000_init.sql:32`, `src/infrastructure/db/schema.ts:170`)
  exige `qtd_parcelas <= valor_total_centavos`. O fake não tem o `CHECK`, e o teste em Postgres só tira
  uma compra `2/5`, que tem amortizado.
- **Reproduzir**: importar outubro (com ou sem novembro) e reenviar outubro sem a linha `Fone 1/3`.
  Resultado: `ERRO_INESPERADO`, nada gravado. O mesmo vale para renomear, trocar o meio ou corrigir o
  `n/t` de qualquer compra que começou no mês. A conferência mostra a mudança normalmente; o erro só vem
  ao gravar.
- **Já existe em produção**: "excluir desta em diante" a partir da parcela 1 (fatia `excluir-compra`,
  na `main`) falha igual. Provado em Postgres com `excluirCompraDestaParcela` na 1/4.
- **Pronto quando**: há teste em Postgres da retirada de `1/N` nas duas portas (reenvio e exclusão).

### F2 (Major): fixos ou entradas fixas homônimos quebram a idempotência

- **Onde**: `src/domain/importacao/planejar-reenvio.ts:253` usa `reconhecerRecorrencias` numa passada só,
  sem olhar o valor. A ordem dos gravados é início e `id` (`src/application/importacao/carregar-estado.ts:19`),
  e o `id` é UUID aleatório. Compras e avulsos têm a passada de valor igual; os fixos não.
- **Reproduzir**: dois "Academia" no Débito, de R$ 120,00 e R$ 130,00; importar e reenviar o mesmo arquivo.
  Em 12 bancos novos, 7 reenvios alteraram 2 fixos cada.
- **Consequências**: viola REEN-06 AC 2 e o edge case da ordem; no último mês, as vigências dos dois se
  invertem. Pior: com o de 1000 pago e só a linha de 2000 na aba, o plano muda o **pago** para 2000 e tira
  o de 2000, em vez de manter o pago e reconhecer o outro (provado no plano).
- **Mesma raiz, menor**: um fixo cancelado por reenvio ganha de um ativo feito à mão de mesmo nome e meio;
  a linha reativa o cancelado e o mês fica com os dois (provado no plano).
- **Pronto quando**: o plano reconhece primeiro valor igual, e o ativo antes do cancelado.

### F3 (Major, lacuna da spec; decisão do dono): célula de valor ilegível tira compra e gasto

- **Onde**: `src/domain/importacao/resolver-linhas.ts:172` só devolve ao plano as não lidas de Fixos e de
  entrada fixa. Compra, gasto e entrada avulsa com valor vazio, zero ou parcela malformada somem.
- **Reproduzir**: reenviar outubro com o valor de `Óculos 2/5` vazio. A linha está na aba, mas as quatro
  parcelas (outubro a janeiro) são canceladas, provado em Postgres.
- **Leitura da spec**: REEN-02 AC 7 protege só o fixo; REEN-03 AC 5 e REEN-04 AC 5 dizem "nenhuma linha",
  sem falar da ilegível. A conferência mostra o item em "Linhas não lidas" e em "Sai de", então há aviso.
- **Sugestão**: manter o item reconhecido pela linha ilegível, como nos fixos.

### Menores, provados

- **F5**: compra com a parcela de M não paga e a seguinte **paga**: sai de M, e quando a linha volta nasce
  outra compra inteira; novembro fica com duas parcelas 3 de "Óculos". REEN-03 AC 3 permite pela letra.
- **F6**: categoria arquivada no Jano é reativada por um reenvio que mude qualquer outra coisa, porque
  `planejarCategorias` lê também a tabela e as linhas sem mudança (`planejar-reenvio.ts:421`). A
  conferência não avisa, e o Out of Scope diz que a categoria da planilha só vale para linha nova.

### Por leitura, não provado

- `MovimentoRepository.cancelar` não exige `pago_em IS NULL`. Um gasto marcado como pago entre o cálculo
  do plano e a retirada, na mesma transação, seria cancelado. Janela de milissegundos.

### Verificado e correto

Compra excluída no Jano de novembro em diante não volta nem impede a troca de valor em outubro; valor
confirmado à mão em novembro sobrevive; fixo pago e encerrado no último mês recebe valor novo sem erro. O
layout só lê `importacao`, então o app não depende da migration `0005`; até ela rodar, uma importação falha
com rollback.

---

## Sensor de discriminação

35 mutações, uma por vez, em `git worktree` separado, com banco próprio.

| # | Alvo | Falha injetada | Resultado |
| --- | --- | --- | --- |
| M01 | `planejar-reenvio.ts` | pago deixa de proteger | ✅ morto |
| M02 | `planejar-reenvio.ts` | sempre encerra, mesmo com mês seguinte | ✅ morto |
| M03 | `planejar-reenvio.ts` | primeira passada de compras sem exigir valor igual | ✅ morto |
| M04 | `planejar-reenvio.ts` | compra seguinte aceita duas linhas | ✅ morto |
| M05 | `planejar-reenvio.ts` | tolerância `<=` vira `<` | ✅ morto |
| M06 | `planejar-reenvio.ts` | amortizado com `n` em vez de `n − 1` | ✅ morto |
| M07 | `reconhecer-avulsos.ts` | valor novo atinge o feito à mão | ✅ morto |
| M08 | `gravar-reenvio/handler.ts` | reajuste não grava a ocorrência paga | ✅ morto |
| M09 | `gravar-reenvio/handler.ts` | chave de origem sem o instante | ✅ morto |
| M10 | `gravar-reenvio/handler.ts` | fixo novo sem fim | ✅ morto |
| M11 | `carregar-estado-do-reenvio.ts:43` | cancelada conta em fixo encerrado | ❌ vivo, sem efeito alcançável: encerrar apaga as não pagas, inclusive a cancelada |
| M12 | `carregar-estado-do-reenvio.ts` | valor da vigência, não da ocorrência | ✅ morto |
| M13 | `prever-importacao/handler.ts` | sempre há mês seguinte | ✅ morto |
| M14 | `reprecificar-parcelas.ts` | altera as seguintes também | ✅ morto |
| M15 | `gravacao.ts` | não marca a origem das compras | ✅ morto |
| M16 | `gravacao.ts` | não marca a origem dos fixos | ✅ morto |
| M17 | `gravar-reenvio/handler.ts` | não materializa antes | ✅ morto |
| M18 | `planejar-reenvio.ts` | `mudancas` ignora o que sai | ✅ morto |
| M19 | `planejar-reenvio.ts` | cancelado sai outra vez | ✅ morto |
| M20 | `planejar-reenvio.ts` | exclusão a partir da parcela 1 | ✅ morto |
| M21 | `movimento.repository.ts` | cancela ocorrência paga | ✅ morto |
| M22 | `compra.repository.ts` | `comecamEm` aceita cancelada | ✅ morto |
| M23 | `compra.repository.ts` | sem conferir a conservação | ✅ morto |
| M24 | `transacao-da-importacao.ts` | sem a trava | ✅ morto |
| M25 | `app/actions/importacao.ts` | revalida só o mês | ✅ morto |
| M26 | `0005_origem_da_planilha.sql` | backfill sem o dia 1 | ✅ morto |
| M27 | `carregar-estado-do-reenvio.ts:54` | fixo pago carregado como não pago | ❌ **vivo → F4** |
| M28 | `carregar-estado-do-reenvio.ts` | procura a compra em M + 2 | ✅ morto |
| M29 | `0005_origem_da_planilha.sql` | backfill marca toda compra | ✅ morto |
| M30 | `importacao.repository.ts` | origem de avulso de qualquer mês | ✅ morto |
| M31 | `carregar-estado-do-reenvio.ts` | compra paga como não paga | ✅ morto |
| M32 | `carregar-estado-do-reenvio.ts` | avulso pago como não pago | ✅ morto |
| M33 | `carregar-estado-do-reenvio.ts` | cancelada como ativa | ✅ morto |
| M34 | `carregar-estado-do-reenvio.ts:56` | fixo à mão como de planilha | ❌ **vivo → F4** |
| M35 | `carregar-estado-do-reenvio.ts` | compra à mão como de planilha | ✅ morto |

**Profundidade**: P0. **Resultado do sensor**: 32 mortos, 3 vivos (1 sem efeito alcançável).

### F4 (Major, só teste): fixo pago e fixo feito à mão, da carga à gravação

Com M27 ou M34, no último mês importado, o reenvio encerraria um fixo pago ou apagaria um feito à mão, e a
suíte passaria. O código está certo hoje; falta em `GR` um teste de cada, com o fixo fora da planilha e o
mês sendo o último.

---

## Gate

| Parte | Resultado |
| --- | --- |
| `pnpm typecheck`, `pnpm lint` | ✅ |
| `pnpm test:unit` | ✅ 2345, cobertura dentro do limite. Na primeira rodada, junto com o resto e com carga 34 na máquina, 19 testes de tela estouraram 5 s; sozinha, passou inteira |
| Integração (3 bancos) | ✅ 458 (149 + 150 + 159) |
| `pnpm build` | ✅ |
| e2e `reenviar-planilha` e `importacao` | ✅ 3 |
| Testes de Node do site | ✅ 59 |

Nenhum teste apagado, pulado ou enfraquecido. Os trocados ("repetir outubro é recusado" virou "dezembro é
recusado"; a gravação simultânea agora termina em reenvio sem mudança) seguem REEN-01 AC 3 e REEN-06 AC 3, e
as notas em IMP-02 AC 5 e 7 são coerentes. AD-009: só nomes e valores sintéticos no diff.

**Não rodado aqui**: a suíte e2e inteira e `site/verificar-navegador.mjs` (o autor relatou verdes), e o
backfill sobre uma cópia dos dados de produção.

---

## Qualidade de código

| Princípio | Status |
| --- | --- |
| Mínimo, cirúrgico, no padrão do projeto | ✅ |
| `AGENTS.md`: centavos, competência, domínio puro, sessão e Zod nas actions | ✅ |
| Fake fiel ao banco | ❌ não reproduz o `CHECK` do total (F1) |
| Valor asserido igual ao da spec | ✅ |

---

## Ordem de correção

1. **F1**, com teste em Postgres para reenvio e para `excluir-compra`.
2. **F2**.
3. **F4** (teste).
4. **F3**, depois da decisão do dono.
5. **F5** e **F6**, a critério do dono.

`spec.md` não foi alterado: REEN-02, REEN-03, REEN-05 e REEN-06 precisam de correção; REEN-01, REEN-04 e
REEN-07 estão verificados.
