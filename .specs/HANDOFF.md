# myBilling — contexto para continuar

> Documento de retomada. Cole ou aponte este arquivo ao iniciar uma nova sessão.
> Última atualização: 2026-10-28, branch `feat/editar-fixos`, na worktree `.worktrees/editar-fixos`.

> [!IMPORTANT]
> **2026-12-23: um mês já importado aceita a planilha de novo** (fatia `reenviar-planilha`, AD-029,
> branch `feat/reenviar-planilha`): o reenvio compara a aba com o que o mês tem e grava só a
> diferença; o pago e o feito à mão não saem, e os fixos dos meses seguintes não mudam. A migration
> `0005` cria `importacao_origem`, e a `0006` aceita compra de total zero. Spec em `.specs/features/reenviar-planilha/spec.md`.
>
> **2026-11-02: o app também virou Jano** (fatia `renomear-jano`, AD-028, branch `feat/renomear-jano`,
> worktree `.worktrees/renomear-jano`): login com o herói da landing, marca de dois arcos no menu e na
> aba, nenhuma tela ou mensagem com "myBilling". Banco, contêiner, pacote, repositório e chave do tema
> continuam `mybilling`. Spec em `.specs/features/renomear-jano/spec.md`.
>
> **2026-11-02: a landing virou Jano** (fatia `landing-jano`, AD-026, branch `feat/landing-jano`,
> worktree `.worktrees/landing-jano`): manchete "Antes de parcelar, pergunte ao Jano.", o simulador
> "Dá pra comprar?" funcionando no herói com a conta do app empacotada em `site/simulador.js`
> (`pnpm site:construir`), "O que vem a seguir" fora e capturas sem o menu lateral. Só a landing
> mudou de nome: o app continua myBilling até domínio e INPI. Spec em
> `.specs/features/landing-jano/spec.md`; handoff curto em `.specs/STATE.md`.
>
> **2026-11-01, à noite: a landing abriu pela dor** (fatia `landing-dor`, AD-025, branch
> `feat/landing-dor`, que é `feat/campanha-lista-de-espera` rebaseado sobre a `main`, worktree
> `.worktrees/landing-dor`): parágrafo de abertura nas palavras da pessoa, a cena "Dá pra comprar?"
> em destaque, cinco números de 2026 numa seção só, perguntas frequentes sem script, público sem
> fechar o nicho em casais ("Sozinho ou a dois") e sem a história de origem. Spec em
> `.specs/features/landing-dor/spec.md`; handoff curto em `.specs/STATE.md`. A fatia
> `landing-simulador` entra depois do hero declarando `simulador` na lista `SECOES` do teste.
>
> **2026-11-01: o diferencial do produto foi decidido com o dono: "o app sabe o que vem".** Um
> simulador chamado **"Simular"** (título "Dá pra comprar?") mostra, por mês, quanto vai sobrar antes
> e depois de uma compra parcelada, diz em quantas vezes caberia quando não cabe, e lança a compra
> com um clique. Plano aprovado em `~/.claude/plans/estou-sentindo-que-ainda-ancient-cosmos.md`,
> em três fatias: `horizonte-doze-meses` (feita, branch `feat/horizonte-doze-meses`, AD-023),
> `simular` (feita em 2026-11-01, branch `feat/simular` a partir do anterior, AD-024: a tela
> `/[competencia]/simular`, o quinto item da navegação e o bloco de resposta dentro do cadastro de
> compra) e `landing-simulador` (a próxima; depende de `feat/campanha-lista-de-espera`). O dono
> autorizou o merge dos dois branches no `main` e o push quando a fatia 2 terminar. O handoff curto
> está em `.specs/STATE.md`.
>
> **2026-11-01: a campanha foi reposicionada para "o app sabe o que vem"** (fatia
> `campanha-o-que-vem`, no branch `feat/campanha-lista-de-espera`): posicionamento, landing e kit de
> copy abrem pela cena "dá pra comprar?", respondida só com o que existe, e a landing ganhou a seção
> "O que vem a seguir", que diz que o simulador "Dá pra comprar?" ainda não existe. Spec em
> `.specs/features/campanha-o-que-vem/spec.md`. O diferencial e as três fatias de produto
> (`horizonte-doze-meses`, feita no branch `feat/horizonte-doze-meses`; `simular`;
> `landing-simulador`) estão no plano aprovado em
> `~/.claude/plans/estou-sentindo-que-ainda-ancient-cosmos.md`.
>
> **A edição de gasto fixo e entrada fixa está implementada no branch `feat/editar-fixos`**, à
> espera do Verifier. Ela **só entra no `main` depois das três importações em produção**, por
> decisão do dono: editar um fixo importado entre uma aba e a seguinte faria a importação seguinte
> criar outro. Spec, tasks e traceability em `.specs/features/editar-fixos/`.
>
> **O deploy automático da Vercel pode não estar disparando nos pushes.** O app da Vercel no GitHub
> tem um pedido de permissão pendente, e o dono está resolvendo. Depois de um push, confira na
> Vercel se o deploy saiu antes de testar em produção.
>
> **A importação da planilha está pronta e verificada** (Verifier PASS em 2026-10-26). O próximo
> passo é do dono: testar em localhost com as três abas reais pelo roteiro `docs/importacao.md`, e
> só então importar em produção. A fatia seguinte é editar qualquer item lançado, incluindo trocar
> a categoria.
>
> **O CI de `main` está vermelho, e só no job `migrate`.** No run #20 (`af1264f`) o `verify`
> passou inteiro; o `migrate`, novo nesse commit, recebeu a URL vazia porque o secret da migration
> não existe, e o `drizzle-kit` saiu com código 1 sem dizer por quê. O job passou a conferir o
> secret antes — ver a pendência 5. O último run inteiro verde é o #18 (`76dd047`). Os commits
> desta atualização estão só no `main` local; `git push` continua exigindo autorização explícita e
> separada, como toda operação remota.
>
> **Duas fatias já foram integradas em paralelo neste repositório:** `lancamento-avulso` e
> `home-do-ano`, conduzidas por sessões diferentes. A segunda consome o `BlocoDoMes` que a
> primeira criou. Se duas sessões voltarem a trabalhar aqui ao mesmo tempo,
> vale lembrar que o gate de cobertura é global: código não commitado de uma derruba o gate da
> outra.

## O projeto

App web de finanças domésticas para duas pessoas, substituindo uma
planilha do Google Sheets com uma aba por mês. **A dor central:** compras parceladas
precisam ser redigitadas em cada aba futura; esquecer uma corrompe o saldo. O app
cadastra a compra **uma vez** e distribui as parcelas sozinho.

Repositório: `/Users/moisesmenezes/Documents/myBilling`, espelhado em
`github.com/mgmenezes/myBilling` (privado).

## Stack

Next.js 16.3.5 (App Router, Turbopack) · React 19.2.8 · TypeScript strict · Tailwind v4 ·
Drizzle ORM · Postgres 17 em Docker (porta **5433**) · Auth.js v5 + Google OAuth ·
Vitest · Playwright · Biome · pnpm.

Animação: `motion` 13.2.0 (`motion/react`) e `gsap` 3.15.0 + ScrollTrigger.
Ícones: `@phosphor-icons/react`. Fontes: **Inter** (corpo e display) e **JetBrains Mono** (toda
grandeza numérica).

## Regras invioláveis (`AGENTS.md`)

1. **Nenhum dado financeiro real da família** em código, seed, fixture, screenshot ou commit.
2. **Dinheiro é inteiro em centavos**, sufixo `_centavos` obrigatório em coluna monetária.
3. **Competência é `'YYYY-MM'`**, string branded. Aritmética de mês em inteiros
   (`ano*12+mes`). **Nunca `Date`** — mata os bugs de 31/03→31/04 e de UTC−3 virando o
   mês à meia-noite.
4. **`src/domain` é puro**: sem `next`, `react`, `drizzle`, `zod`, `Date`, sem async, sem
   exceção. Retorna `Result<T, DomainError>`. Enforçado por
   `src/domain/shared/arquitetura.test.ts`, não por documentação.
5. **Só `movimento` é somável.** `compra_parcelada` e `recorrencia` são planos de geração
   e jamais entram em `SUM`.

## Decisões que não devem ser reabertas sem motivo

| ID | Decisão |
|---|---|
| AD-001 | Formatação monetária só em `src/lib/formatar.ts` (há teste de fronteira que pega `toFixed` fora dali) |
| AD-003 | Razão único: `movimento`. `pagamento_fatura` é tabela separada **sem `natureza` nem `categoria_id`** — dupla contagem vira impossível de compilar, e há teste de `information_schema` nos dois sentidos |
| AD-004 | Resíduo do rateio nas **primeiras** parcelas: 1.000,00/3 → `33334, 33333, 33333` (é o que a operadora faz, então bate com a fatura real) |
| AD-005 | Compra em andamento (8/10) persiste só as parcelas ≥ inicial, com `valorAmortizadoAnterior` no pai — que nunca entra em soma |
| MOV-03 | **Competência e caixa nunca aparecem juntos na tela.** É por isso que existe o alternador |
| AD-011 | Dois mutantes obrigatórios: truncar o resíduo do rateio, e remover a virada de ano de `addMeses`. Se sobreviverem, a suíte não vale nada |

Restrição técnica: **GSAP e Motion nunca compartilham árvore de componente** (brigam por
frame, e um ancestral com `transform` quebra o cálculo de posição do ScrollTrigger).
`HorizonteFuturo` (GSAP) fica fora do `TransicaoMes` (Motion) — o `page.tsx` estava
violando isso, e era uma das duas causas dos cartões do horizonte ficarem invisíveis.

Restrição de animação por scroll: **nenhuma revelação pode depender de rolagem que a
página talvez não tenha.** O horizonte é a última seção da tela do mês; com `scrub` de
`top 85%` a `top 45%` o progresso empacava perto de zero e o conteúdo ficava apagado.
O gatilho válido é `top bottom`: página que não rola é página onde a seção já está
visível, e o ScrollTrigger dispara na criação.

Restrição de transbordo: o `TransicaoMes` translada o conteúdo 28px, e **translação para a
direita cria área rolável**. O invólucro tem `overflow-x: clip` — que recorta o `transform`
de uma animação, e não é o `overflow-x: hidden` de página inteira que o projeto proíbe
(esse esconderia transbordo de layout de verdade e faria a medição de 400px passar sem
significar nada).

Restrição de tema: a **ausência** de `data-tema` no `<html>` é o estado "sistema", e é
significativa — sem atributo, `color-scheme: light dark` deixa o sistema operacional
decidir, inclusive sem JavaScript. **Nunca escrever `data-tema="sistema"`.**

Restrição de materialização: as ocorrências de recorrência nascem **durante a leitura** da
página do mês. É um GET que escreve, aceito com a razão registrada na spec — a alternativa
deixaria buraco em todo mês fora da janela daquele momento. Ele só é seguro porque a
idempotência vem da restrição única `movimento_recorrencia_competencia_uq`, e **não** de
consultar antes de inserir: consultar-e-inserir perderia a corrida entre dois carregamentos
simultâneos. Há teste de integração disparando três materializações concorrentes.

Restrição de encerramento: `recorrencia.competencia_fim` é a **última competência em que ela
ainda vale**; a pessoa informa a partir de qual mês ela para. Encerrar a partir de maio grava
abril. A tradução vive num ponto único — o caso de uso `encerrar` — porque espalhada viraria
duas verdades, e a segunda estaria errada por um mês.

Regra de dívida: **função de domínio sem chamador é dívida, não prevenção.** A fatia de
recorrências recusou três tentativas de fabricar chamador, e a quarta — `ocorrenciaProtegida` —
virou especificação executável, com teste de concordância que confronta a função pura contra o
`WHERE` do `UPDATE`. Se um dia esse teste sumir, a função vira dívida de novo.

## Onde está o trabalho

```
.specs/STATE.md                                  decisões AD-001..AD-017 + handoff curto
.specs/HANDOFF.md                                este arquivo
.specs/features/mvp-gestao-financeira/           54 tasks, todas concluídas, Verifier PASS
.specs/features/painel-e-lancamentos/spec.md     20 requisitos EARS (fatia 1); rastreabilidade
                                                 recortada por AC, 13 dos 20 verificados
.specs/features/painel-e-lancamentos/validation.md   o FAIL que originou a fatia das lacunas
.specs/features/lacunas-do-painel/                spec (VENC/MES/VAZIO/TOQUE/REDE) + 15 tasks,
                                                 todas concluídas, Verifier PASS
.specs/features/recorrencias/                    spec (FIXO-01..06) + 22 tasks, todas concluídas
.specs/features/lancamento-avulso/               spec (AVUL-01..05, BLOCO-01..02, ENTR-01..03)
                                                 + 28 tasks, todas concluídas
.specs/features/home-do-ano/                     fatia integrada em paralelo por outra sessão
.specs/features/importar-planilha/               spec (IMP-01..09) + 27 tasks e 12 correções da
                                                 verificação, todas concluídas, Verifier PASS
.specs/features/editar-fixos/                    spec (EDF-01..06) + 10 tasks, todas concluídas,
                                                 à espera do Verifier; só entra no main depois
                                                 das três importações em produção
.specs/features/editar-lancamentos/context.md    rascunho da edição de avulso e compra
.specs/features/campanha-lista-de-espera/        spec (CAMP-01..07) + 6 tasks: a landing da lista
                                                 de espera, o posicionamento e o kit de copy
site/                                            a landing estática (README.md explica como colar
                                                 a URL do formulário, regenerar capturas e verificar)
docs/marketing/                                  posicionamento.md e kit-de-copy.md
docs/importacao.md                               roteiro de uso da importação: baixar a aba,
                                                 testar em localhost, limpar e importar no Neon
docs/qa.md                                       roteiro de QA em modo produção; estágio 1 executado
DESIGN.md                                        referência de linguagem visual (Coinbase), não rastreado
docs/design.md                                   identidade visual normativa, derivada dela, com contraste medido
docs/referencias/LEIA-ME.md                      o que da referência entra e o que nunca entra
docs/roadmap.md                                  o que ficou para depois, em 2 fatias
AGENTS.md                                        as 5 regras acima

src/app/actions/                                 compras · categorias · meios-de-pagamento ·
                                                 pagamentos · recorrencias · lancamentos ·
                                                 importacao
src/domain/importacao/                           leitura da aba, conferência, reconhecimento
                                                 entre abas e plano, puros; fixtures sintéticas
src/components/importacao/                       o diálogo da importação e os três passos
src/components/cadastro-de-meio-inline.tsx       o cadastro de meio, extraído do avulso para reuso
src/infrastructure/db/sql/limpar-para-importar.sql  o script de limpeza para recomeçar a importação
src/application/recorrencias/                    materializar · criar · registrar-versao · encerrar ·
                                                 editar
src/application/schemas/nome.ts                  normalização de nome compartilhada pelos cadastros
src/components/cadastro-inline.tsx               o padrão "criar sem sair do formulário"
src/components/botao-pago.tsx                    o selo de situação que é botão
src/components/botao-excluir.tsx                 excluir em dois toques, sem modal
src/components/dialogo-de-cadastro.tsx           o <dialog> nativo que abre o cadastro, e o
                                                 `Dialogo` sem botão, que a edição de fixo usa
src/components/seletor-de-formulario.tsx         as abas Avulso ┊ Parcelado, montadas juntas
src/domain/mes/bloco-do-lancamento.ts            a cascata: Fixos → Cartão → Gastos do Mês
src/domain/mes/cancelamento-permitido.ts         só o avulso é cancelável
src/components/valor-confirmavel.tsx             o valor de gasto fixo que abre campo
src/components/alternador-de-tema.tsx            o seletor e o SCRIPT_TEMA do <head>
src/infrastructure/db/limpar.ts                  TRUNCATE compartilhado entre o seed e os testes
drizzle/0001_valor_previsto_positivo.sql         CHECK que faltava; sem ele a transação de criar
                                                 recorrência era infalsificável
drizzle/0002_movimento_valor_positivo.sql        o mesmo no único razão somável; sem ele a
                                                 transação do avulso era infalsificável
```

**Toda Server Action segue a mesma forma** (`compras.ts` é a referência): `requireSession()`
na primeira instrução mesmo havendo proxy, payload revalidado no servidor com o **mesmo**
schema Zod que o formulário usou, e nada lança para o cliente — todo caminho sai no envelope
`ResultadoAction`, e falha não prevista vira `ERRO_INESPERADO` com identificador de
correlação. Stack trace não chega ao navegador.

`pnpm verify` sai 0 na worktree da edição de fixo: **1.243 testes unitários, 307 de integração**,
e `pnpm test:e2e` passa **62 e2e**.
Os e2e que mais importam provam as re-digitações que a planilha impunha: cadastrar
1.000,00 em 3x em `2026-03` e achar as parcelas em abril e maio sem ação nenhuma; cadastrar um
gasto fixo uma vez e vê-lo em três meses; e agora o avulso no cartão caindo no bloco da fatura em
vez de "Gastos do Mês".

**Duas armadilhas de teste desta fatia, para não serem reintroduzidas.** O project `domain` do
Vitest capturava `*.integration.test.ts` pelos globs `**/*.test.ts` e os rodava em paralelo — dois
arquivos chamando `recriarBancoDeTeste` ao mesmo tempo, corrida que passava por sorte. E com as duas
abas do cadastro montadas juntas, **campo homônimo existe na árvore**: toda busca de interface
precisa ser escopada ao formulário, ou casa dois nós.

## Estado da UI

- Navegação por áreas: **Visão geral**, **Lançamentos** e **Todo mês** (lateral no desktop, barra
  fixa no mobile). Área sem implementação não entra na lista (NAV-03, AC 5). A área se chama
  "Todo mês" e o bloco da lista continua "Fixos" — os dois descrevem conjuntos diferentes, porque
  a área administra também receita recorrente (AD-013)
- Painel com **alternador Planejamento ┊ Movimentações**, estado na URL
  (`?visao=movimentacoes`), 4 indicadores que trocam de rótulo junto
- Cada indicador é link para a lista já filtrada; painel e lista usam **o mesmo
  predicado** (`src/application/mes/filtrar-lancamentos.ts`) para que os totais não
  divirjam
- Gráfico de categorias em barras horizontais, **uma cor neutra só**; o estouro de orçamento
  é sinalizado por ícone mais texto, nunca por preenchimento colorido
- Lançamentos com busca (debounce de 250ms) e filtros por categoria, meio, pessoa e
  situação — tudo na URL
- **Cadastro num `<dialog>` nativo**, aberto por "+ Novo lançamento" no topo da área, com abas
  Avulso ┊ Parcelado. Ele **não fecha ao gravar** (AD-014): a confirmação vive dentro do formulário
  e ia embora junto. As duas abas ficam montadas para não perder o que foi digitado na outra
- Cadastro de compra (1 parcela é a compra avulsa no cartão, n é o parcelamento) com preview
  ao vivo das parcelas
- **Lançamento avulso e receita à vista**, com exclusão lógica em dois toques na própria linha —
  só no avulso, porque parcela quebraria a conservação da soma da compra e ocorrência de
  recorrência renasceria na materialização seguinte
- **Blocos da lista por meio de pagamento** (AD-012): "Cartão de Crédito" quer dizer "vai cair na
  fatura". Consequência assumida: parcela em carnê caiu para "Gastos do Mês"
- **"Entradas" no topo e sempre visível.** Antes ela só existia com conteúdo, enquanto os blocos de
  despesa apareciam vazios — o dinheiro que entra era o único que sumia quando faltava
- **Receita tem vocabulário e opções próprios** (AD-015): "Onde o dinheiro cai", só contas. Antes o
  formulário oferecia cartão de crédito como destino de salário e dizia "Cadastrar gasto fixo"
- Lista com **pílula de categoria** em todo bloco; a coluna "Parcela" existe **só** no bloco de
  compra parcelada, onde carrega informação. Fora dele ela era coluna permanentemente vazia,
  empurrando descrição e valor para pontas opostas da tela
- **Editar um fixo**, pelo "Editar" de cada cartão de "Todo mês" (branch `feat/editar-fixos`). Abre
  o formulário do cadastro num diálogo só, da lista inteira: a lista é ordenada pela descrição, e um
  `<dialog>` modal movido no DOM perde o modo modal. Natureza e início travados; "Vale a partir de"
  só aparece quando o valor deixa de ser o vigente no mês exibido
- **Gastos fixos e receita recorrente**, na área "Todo mês". Cadastrar uma vez e aparecer em todo mês;
  reajustar a partir de um mês **sem reescrever o passado** (versionamento por vigência); confirmar o
  valor real quando a conta chega, com a previsão ainda visível ao lado; encerrar preservando o que
  foi pago. As ocorrências são materializadas **na abertura do mês**, para a competência visível mais
  a janela de projeção — é um GET que escreve, e só é seguro porque a garantia é a restrição única
  `movimento_recorrencia_competencia_uq`, não uma consulta prévia
- **Marcar pago e desfazer**: o selo de situação **é** o botão, com estado otimista. Marcar move o
  indicador do painel, não só a lista — a action revalida as duas rotas
- **Criar categoria e meio de pagamento dentro do formulário**, pelo "+ nova"/"+ novo" ao lado do
  rótulo. Os dois usam `CadastroInline` (`src/components/cadastro-inline.tsx`), que carrega o padrão
  inteiro: atalho, bloco que abre, foco na transição, `Enter` que não submete o formulão, estado de
  gravação e erro. O terceiro cadastro sai de graça. Detalhes que não são óbvios:
  - **Categoria vale para todo mês sem nenhum código de sincronização**, porque `categoria` não tem
    competência. Era a segunda re-digitação da planilha e ela morreu por construção, não por feature
  - Nome de categoria repetido **nunca duplica**: a action compara **sem caixa** (o `UNIQUE` do
    Postgres não ignora) e **reativa** categoria arquivada, que continua ocupando o nome sem
    aparecer em lista nenhuma
  - Meio de pagamento é **união discriminada pelo tipo**, espelhando o `CHECK` bicondicional do
    banco: cartão exige os dois dias de ciclo, conta e rótulo os proíbem. Campo opcional aqui
    morreria só na constraint do Postgres, como erro genérico no lugar errado
  - Nome de meio repetido vira **erro**, e não reaproveitamento como em categoria: um cartão carrega
    dias de ciclo, e devolver outro jogaria fora o que a pessoa digitou. A busca dele ignora
    arquivado, porque `meio_pagamento.nome` não tem `UNIQUE` e recriar cartão encerrado é legítimo
  - `fechamentoVaiParaFaturaSeguinte` é fixo em `true` por decisão de produto: a alocação de fatura
    não tem tela, então seria um botão cujo efeito ninguém consegue observar
- **Identidade derivada do `DESIGN.md` (Coinbase)**: canvas branco, azul `#0052ff` como única cor
  de ação e escassa, cartão chapado com hairline em vez de sombra, geometria de pílula, display em
  peso 400, mono em toda grandeza numérica, e verde/vermelho semânticos **só como cor de texto**,
  sempre acompanhados de rótulo e sinal. Três cores do documento reprovaram em contraste no uso
  deste app e foram derivadas — a tabela está em `docs/design.md`. A largura de conteúdo
  (`--container-conteudo`, 1440px) também diverge do documento, que pede ~1200px: lá o conteúdo é
  parágrafo e foto, aqui é tabela lida todo dia
- **Tema claro, escuro ou do sistema**, no cabeçalho. A paleta é declarada uma vez só, com
  `light-dark()`; quem escolhe o lado é `color-scheme`, o que leva junto barra de rolagem,
  `<select>` e `<input type=date>`. A ausência de `data-tema` no `<html>` **é** o estado
  "sistema" — nunca escrever `data-tema="sistema"`. Um script inline no `<head>`
  (`SCRIPT_TEMA`) aplica a escolha antes da primeira pintura

## Pendências reais

1. **Eixo Movimentações parcial**, e agora com a consequência medida (AD-017): o indicador exige
   `pagoEm` **dentro** da competência aberta, e o filtro da lista aceita qualquer `pagoEm`. Um
   lançamento do mês aberto **pago fora dele** conta na lista e não no indicador — que é o que
   acontece ao quitar hoje uma conta atrasada, porque a action carimba `hojeEm()`. Segue sem
   `pagamento_fatura`. Clicar num indicador do eixo caixa pode abrir uma lista cuja soma não bate
   com ele, e fechar isso é reescrever o que Movimentações significa — fatia própria.
2. **Renomear e arquivar cadastro seguem sem tela.** Orçamento, faturas e edição de compra com
   escopo são a fatia 1 do roadmap agora.
3. **Domínio com código sem chamador**: `avaliarOrcamento`, `regenerarParcelas`,
   `resolverCicloFatura` e `confirmarValorReal`. Duas tabelas ainda sem repositório:
   `orcamento_categoria` e `pagamento_fatura`. `resolverValorEfetivo` saiu desta lista com a fatia
   de recorrências — ela decide o que exibir na linha de um gasto fixo.
4. **O estágio 2 do QA está destravado e ainda não foi executado.** Não é mais bloqueio de
   credencial — `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` e `EMAILS_PERMITIDOS` já estão preenchidos
   em `.env.local` com valores reais, e `docs/qa.md` foi corrigido em `7538068`. O que falta é o
   gesto humano: login pelo Google e inserção à mão em build de produção, na porta 3000, com
   `source .env.local`. Nenhum agente faz isso. O estágio 1 já foi executado: banco `mybilling_qa`
   limpo, três migrations do zero, build de produção subindo e redirecionando para `/login`.
   Em build de produção o único provider registrado é o Google, e `AUTH_PROVIDER_DE_TESTE`
   **derruba o boot** por desenho — degradar em silêncio exporia um provider sem senha.
5. **Deploy: no ar desde 2026-10-24**, em `https://my-billing-pearl.vercel.app` (Vercel na região
   `gru1`, Neon em São Paulo). As duas pessoas entram pelo Google, e a garantia do AD-007 foi vista
   em produção: o primeiro login recusado não criou linha em `usuario`. Roteiro em
   `docs/deploy.md`, que agora traz a tabela "Quando o login falha". O job `migrate` do CI roda
   `pnpm db:migrate` depois do gate completo e só em `main` — o que também resolve a rede, já que a
   5432 de saída é bloqueada da máquina de desenvolvimento.
   **Falta:** o item 5 do teste de fumaça (cadastrar um lançamento e ver o indicador do painel se
   mover), e confirmar o CI — o secret `NEON_DATABASE_URL_DIRETA` e o "Re-run failed jobs" no run
   #20 não foram confirmados nesta sessão.
   **A primeira entrada falhou por um motivo que vai se repetir:** `EMAILS_PERMITIDOS` foi corrigida
   e o deploy no ar continuou com o valor antigo. Variável na Vercel só vale a partir do deploy
   seguinte — vale lembrar ao acrescentar alguém à lista.
   **Duas URLs, de propósito:** o app fala pelo endpoint `-pooler`; a migration precisa do direto,
   porque o PgBouncer opera em modo transação e DDL por ele falha de forma intermitente.
6. **Não há ordem garantida entre o deploy da Vercel e a migration.** A Vercel publica assim que o
   push chega; o job do GitHub roda em paralelo. Para migration aditiva — tudo que este projeto
   teve até hoje — é inofensivo. Para uma que remova ou renomeie, existe uma janela de código novo
   contra schema velho. O caminho recomendado é *expand/contract* em dois merges, e não acoplar a
   publicação ao CI; a alternativa (desligar o auto-deploy e disparar por Deploy Hook) está
   documentada em `docs/deploy.md`.
7. **`DESIGN.md` está versionado desde `9518dba` (2026-09-14)**, e não "sem commit" como esta nota
   dizia. O mesmo commit que escreveu em `docs/referencias/LEIA-ME.md` que ele estava "não
   rastreado" incluiu o arquivo, e ele já está em `origin`. A decisão ficou tomada sem ter sido
   decidida: tirá-lo agora o remove das versões futuras, não do histórico nem de clones. A
   referência anterior (`DESIGN-mastercard.md`) segue fora do repositório. Continua sendo escolha
   do dono do repositório se o `DESIGN.md` fica.
8. **A rastreabilidade de `recorrencias` e `home-do-ano` não recorta por AC.** É a mesma dívida que
   `painel-e-lancamentos` tinha e que a fatia `lacunas-do-painel` pagou: a tabela liga cada
   requisito a uma *história*, e três requisitos apontando para os seis ACs da mesma história
   tornam "quantos estão cobertos" uma pergunta sem resposta — foi assim que aquela fatia conseguiu
   parecer completa com 6 de 20 requisitos realmente provados. Consertar exige o mesmo trabalho:
   reconstruir o recorte pelas âncoras existentes (citações de ID em `design.md` e em comentários
   de código) e conferir cada AC contra o teste que o prova.

9. **A tabela espalha as colunas por igual.** Com 1440px de largura, descrição e valor ficam em
   pontas opostas. A pílula de categoria reduziu o sintoma ao ocupar o vão, mas a correção real é
   deixar a descrição absorver a folga e as demais colunas ocuparem só o que precisam.

## Como subir, localmente

```bash
pnpm install
pnpm db:up && pnpm db:migrate && pnpm db:seed
pnpm dev          # http://localhost:3000 redireciona para o mês corrente
pnpm verify       # gate completo
```

## Banco gerenciado

O projeto `mybilling` no Neon existe desde 2026-09-15: São Paulo, Postgres 18, plano gratuito,
branch `production`. As três migrations foram aplicadas pelo SQL Editor do console, a partir de
`pnpm db:sql`, porque a 5432 de saída é bloqueada da máquina de desenvolvimento. O bloco grava em
`drizzle.__drizzle_migrations` o mesmo `hash` e o mesmo `created_at` que o drizzle gravaria, então o
primeiro `db:migrate` do CI não tem nada a aplicar. As dez tabelas existem e estão vazias. Nenhum
recurso foi criado por agente — criação de recurso em nuvem exige autorização explícita e separada,
como `git push`.

Coisas que o app exige e que continuam valendo:

- **Neon Auth desligado.** A autenticação é do app: Auth.js v5 com Google OAuth e allowlist de
  dois e-mails (AD-007). O "Get started" do Better Auth no painel liga esse serviço, e ele
  acrescentaria uma peça que nada no código usa.
- **Arquivamento por inatividade.** O plano gratuito arquivou o branch `production` em
  2026-09-29. A primeira consulta desarquiva sozinha, sem perder nada.
- **Região São Paulo**, e não só por latência: competência e data de pagamento são resolvidas em
  `America/Sao_Paulo` explicitamente, nunca no fuso da máquina. Banco e fuso na mesma região
  evitam uma classe inteira de confusão de virada de mês.
- **"Scales to zero" tem custo específico aqui.** Toda abertura de mês faz uma escrita — a
  materialização de recorrências roda durante a leitura da página. Com o banco hibernando, o
  primeiro acesso do dia paga o cold start em cima disso. Não quebra nada: a materialização é
  idempotente e a janela é de quatro meses.

Daqui em diante, migration de produção passa pelo job `migrate` do CI, pelo endpoint direto. As
três migrations aplicam num banco limpo, e `recriarBancoDeTeste` prova isso a cada execução da
suíte de integração.

**O Next 16 recusa um segundo `next dev` no mesmo diretório.** Com `pnpm dev` de pé, tanto o
`pnpm test:e2e` (que sobe o próprio servidor na 3100) quanto qualquer inspeção manual falham com
"Another next dev server is already running". Ou se derruba o primeiro, ou se roda a partir de uma
cópia da árvore em outro diretório — nesta sessão foi o segundo caminho, com `pnpm install
--offline` na cópia, porque `node_modules` por symlink quebra o Turbopack.

`pnpm db:seed` **esvazia o banco antes de popular** e ancora os meses no relógio: de dois
meses atrás a três à frente, com compras parceladas que alcançam a régua de
comprometimento futuro. O módulo `seed.ts` continua sem saber que dia é hoje — quem
calcula a competência-base é a CLI (`--base=AAAA-MM` sobrescreve, `--manter` não limpa).

## Processo combinado

Superpowers para descoberta e planejamento, `tlc-spec-driven` para execução e revisão.
Uma task = um commit atômico; Verifier independente ao fim de cada fase; teste de mutação
como sensor de discriminação em `git worktree` isolado (**nunca `git stash`**).
Não presumir que algo está implementado porque a documentação menciona; não presumir
fórmula a partir de imagem.
