# Reenviar a planilha de um mês já importado — Design

**Spec**: `spec.md` (aprovada pelo dono em 2026-12-23, com push autorizado)

## Visão geral

`preverImportacao` passa a decidir entre dois caminhos pela competência recebida: a seguinte à última
importada segue o plano de hoje (`planejarImportacao`); uma já importada segue `planejarReenvio`, que
compara a aba com **o que o mês tem no banco**, e não com o mês anterior. A gravação continua
recalculando o plano dentro da transação, depois da trava.

## Decisões

1. **Origem em tabela própria (`importacao_origem`).** Uma linha por fixo ou compra criada por
   planilha. Uma coluna em `recorrencia` e `compra_parcelada` entraria em todo `SELECT` do app, e a
   Vercel publica o código **antes** de o CI aplicar a migration: o app inteiro falharia nesse
   intervalo. Com a tabela, só a importação depende da migration. Avulso já tem `origem_dado`.
2. **Backfill na migration.** Compra: `criado_em = importada_em`, o mesmo `now()` da transação.
   Fixo: dia de vencimento 1 e início num mês importado.
3. **Fixo fora de um mês = ocorrência cancelada.** A unicidade `(recorrência, competência)` inclui a
   cancelada, então a materialização não a recria. Fixo com outro valor só no mês = valor confirmado
   da ocorrência (FIXO-04), que já é protegido contra vigência nova.
4. **Dois regimes para fixos**, decididos por `temMesSeguinte` (existe mês importado depois de M). No
   último mês valem as operações de hoje: vigência, recorrência sem fim, encerramento.
5. **Compras.** Reconhecimento em duas passadas de `reconhecerCompras`: valor igual, depois qualquer
   valor. Retirada usa `planejarExclusaoDestaEmDiante`. A parcela que se junta a uma compra do mês
   seguinte recalcula o amortizado como valor × (n − 1), a regra de IMP-03 AC 6.
6. **Avulsos.** Três passadas: igual vindo de planilha, igual feito à mão, mesmo nome e meio vindo de
   planilha. A chave de origem do avulso novo leva o instante do reenvio, porque o índice único
   alcança o cancelado.
7. **Prévia discriminada por `tipo`** (`IMPORTACAO` ou `REENVIO`); o passo 3 tem um componente para
   cada.

## Componentes

| Camada | Arquivo | Papel |
| --- | --- | --- |
| Banco | `schema.ts`, `drizzle/0005_*.sql` | `importacao_origem` e backfill |
| Domínio | `importacao/resolver-linhas.ts` | O que os dois planos têm em comum: meios, entradas, pendências, categorias |
| Domínio | `importacao/reconhecer-avulsos.ts` | As três passadas |
| Domínio | `importacao/planejar-reenvio.ts` | O plano do reenvio |
| Aplicação | `carregar-estado-do-reenvio.ts`, `gravacao.ts`, `gravar-reenvio/handler.ts` | Leitura do mês e execução |
| Ports | `ImportacaoRepository`, `MovimentoRepository`, `CompraRepository` | Origem, ocorrências do mês, cancelar e reativar ocorrência, parcela anterior |
| Tela | `passo-arquivo.tsx`, `passo-conferencia-reenvio.tsx`, `resultado-importacao.tsx` | Aviso, conferência e resultado |

## Erros

Nenhum código novo. `IMPORTACAO_FORA_DE_ORDEM` ganha a frase sobre o reenvio.
