# Reenviar a planilha de um mês já importado — Tasks

**Spec**: `.specs/features/reenviar-planilha/spec.md`
**Design**: `.specs/features/reenviar-planilha/design.md`
**Status**: In Progress (aprovado pelo dono em 2026-12-23, com push na `main` autorizado)

## Execution Protocol (MANDATORY -- do not skip)

Implementar com a skill `tlc-spec-driven`, ativada pelo nome: testes derivados dos ACs, gate, revisão
de adequação, um commit por task e Verifier independente no fim.

## Test Coverage Matrix

> Gerada do código, de `AGENTS.md` e de `vitest.config.ts`.

| Code Layer | Required Test Type | Coverage Expectation | Location Pattern | Run Command |
| --- | --- | --- | --- | --- |
| `src/domain/**` | unit | 100% de branches; 1:1 com os ACs | `src/domain/**/*.test.ts` | `pnpm test:unit` |
| `src/application/**` | unit | Todos os ramos, com fakes | `src/application/**/*.test.ts` | `pnpm test:unit` |
| `src/infrastructure/db/**`, `src/app/actions/**` | integration | Caminhos e erros em Postgres real | `*.integration.test.ts` | `pnpm test:integration` |
| `src/components/**` | unit | Todo texto e estado dos ACs | `src/components/**/*.test.tsx` | `pnpm test:unit` |
| Percurso na tela | e2e | Teste independente de REEN-07 | `e2e/*.spec.ts` | `pnpm test:e2e` |

## Gate Check Commands

| Gate Level | When to Use | Command |
| --- | --- | --- |
| Quick | Só unit | `pnpm typecheck && pnpm lint && pnpm test:unit` |
| Full | Com banco | `pnpm typecheck && pnpm lint && pnpm test:unit && pnpm test:integration` |
| Build | Fim de fase | `pnpm verify && pnpm test:e2e` |

## Execution Plan

### Phase 1: Base

```
T1 → T4
T2 → T3
```

### Phase 2: Fluxo e tela

```
T3 → T5
T4 → T5
T5 → T6 → T7 → T8
```

## Task Breakdown

### T1: Tabela de origem com backfill

**What**: `importacao_origem`, a migration com o backfill e a limpeza que a alcança
**Where**: `src/infrastructure/db/schema.ts`
**Depends on**: None
**Requirement**: REEN-05

**Done when**:

- [x] Backfill marca a compra da importação e o fixo de dia 1, e não marca os feitos à mão
- [x] O script de limpeza esvazia a tabela nova

**Tests**: integration
**Gate**: full

### T2: Extrair o que os dois planos têm em comum

**What**: `resolver-linhas.ts`, sem mudança de comportamento
**Where**: `src/domain/importacao/resolver-linhas.ts`
**Depends on**: None
**Requirement**: REEN-02

**Done when**:

- [x] Os testes de `planejar-importacao` passam sem alteração

**Tests**: unit
**Gate**: quick

### T3: Plano do reenvio

**What**: `planejarReenvio`, com o reconhecimento de avulsos
**Where**: `src/domain/importacao/planejar-reenvio.ts`
**Depends on**: T2
**Requirement**: REEN-02, REEN-03, REEN-04, REEN-05

**Done when**:

- [x] Um teste por AC de REEN-02 a REEN-05 e pela ordem trocada das linhas

**Tests**: unit
**Gate**: quick

### T4: Ports e repositórios

**What**: origem, meses importados, ocorrências do mês, cancelar e reativar ocorrência, parcela anterior
**Where**: `src/application/ports/repositories.ts`
**Depends on**: T1
**Requirement**: REEN-01, REEN-02, REEN-03, REEN-05

**Done when**:

- [x] Fake e Drizzle com o mesmo comportamento; a ocorrência cancelada não é rematerializada

**Tests**: integration
**Gate**: full

### T5: Prever e gravar o reenvio

**What**: a escolha entre importação e reenvio, o estado do mês e a execução do plano
**Where**: `src/application/importacao/gravar-reenvio/handler.ts`
**Depends on**: T3, T4
**Requirement**: REEN-01, REEN-02, REEN-03, REEN-04, REEN-05, REEN-06

**Done when**:

- [x] Cada operação do plano muda o estado esperado; o segundo envio igual não muda nada

**Tests**: unit
**Gate**: quick

### T6: Actions do reenvio

**What**: prévia discriminada, revalidação de todos os meses e a mensagem de ordem
**Where**: `src/app/actions/importacao.ts`
**Depends on**: T5
**Requirement**: REEN-01, REEN-06

**Done when**:

- [x] Rollback, concorrência e idempotência provados em Postgres real

**Tests**: integration
**Gate**: full

### T7: Telas do reenvio

**What**: aviso no passo 1, conferência do reenvio e resultado
**Where**: `src/components/importacao/passo-conferencia-reenvio.tsx`
**Depends on**: T6
**Requirement**: REEN-01, REEN-07

**Done when**:

- [x] Todo texto de REEN-01 AC 1 e 2 e de REEN-07 asserido na sua seção

**Tests**: unit
**Gate**: quick

### T8: Percurso e2e e decisão registrada

**What**: e2e do reenvio, AD-029 e o pacote do site regenerado
**Where**: `e2e/reenviar-planilha.spec.ts`
**Depends on**: T7
**Requirement**: REEN-07

**Done when**:

- [x] Outubro atualizado e novembro igual, pela tela

**Tests**: e2e
**Gate**: build

### F1 a F4: Correções da rodada 1 da verificação

**What**: compra `1/N` sai inteira (migration `0006`), fixos homônimos sem troca, linha não lida
protege o item, fixo pago e feito à mão testados até a gravação; categoria só de item novo
**Where**: `src/domain/importacao/planejar-reenvio.ts`
**Depois de**: T8
**Requirement**: REEN-02, REEN-03, REEN-05, REEN-06, REEN-07

**Done when**:

- [x] Cada defeito da rodada 1 tem um teste que falhava antes da correção

**Tests**: unit, integration
**Gate**: full

### F5 a F7: Correções da rodada 2 da verificação

**What**: entrada avulsa ilegível fica mesmo com "Tipo" vazio lembrado; fixo que está no mês antes do
que um reenvio tirou; testes da categoria de fixo novo e de compra nova e do total negativo
**Where**: `src/domain/importacao/planejar-reenvio.ts`
**Depois de**: F1 a F4
**Requirement**: REEN-02, REEN-05

**Done when**:

- [x] Cada lacuna da rodada 2 tem um teste que falha sem a correção

**Tests**: unit, integration
**Gate**: full

## Conferências

| Task | Granularidade | Diagrama = `Depends on` | Teste = matriz |
| --- | --- | --- | --- |
| T1 | uma tabela | ✅ | ✅ integration |
| T2 | um módulo | ✅ | ✅ unit |
| T3 | uma função | ✅ | ✅ unit |
| T4 | uma fronteira | ✅ | ✅ integration |
| T5 | um caso de uso | ✅ (T3 e T4 são da fase 1) | ✅ unit |
| T6 | um arquivo de actions | ✅ | ✅ integration |
| T7 | um diálogo | ✅ | ✅ unit |
| T8 | um percurso | ✅ | ✅ e2e |
