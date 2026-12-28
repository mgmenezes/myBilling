# Project State — myBilling

## Decisions

### AD-001
- **Decision**: Todo valor monetário é `BIGINT` em centavos, com sufixo `_centavos` obrigatório em nome de coluna e de campo. Nenhum `DECIMAL`, nenhum float, em nenhuma camada.
- **Reason**: O rateio de parcelas é aritmética inteira — `base × n + resto == total` é identidade, não teorema a provar. O gargalo real não é o Postgres (onde `DECIMAL` é exato) e sim a fronteira HTTP/JSON/JavaScript: `JSON.parse("1234.56")` vira IEEE-754 e reintroduz ponto flutuante silenciosamente no front. Inteiro abaixo de 2^53 é exato em JS.
- **Trade-off**: SQL manual fica menos legível e existe risco de esquecer a divisão por 100 na apresentação. Mitigado pelo sufixo obrigatório (uma coluna `valor` que compile é sinal de bug) e por formatação isolada em `src/lib/formatar.ts`.
- **Scope**: Todas as features, todas as camadas, schema do banco.
- **Date**: 2026-09-13
- **Status**: active

### AD-002
- **Decision**: Competência é a string branded `'YYYY-MM'` no domínio e `DATE` no dia 1 do mês no banco. Aritmética de meses é feita em inteiros (`ano × 12 + mes`), sem `Date`, sem `setMonth`, sem fuso implícito.
- **Reason**: A planilha cruza anos (JAN/27, FEV/27, MAR/27) e o parcelamento precisa atravessar a virada de ano. `Date` nativo carrega duas famílias de bug: overflow de dia (31/03 + 1 mês vira 01/05) e deslocamento de fuso (UTC−3 vira o mês à meia-noite). Aritmética inteira não tem nenhuma das duas.
- **Trade-off**: Exige uma função de conversão explícita `dataParaCompetencia(dataISO, tz)` na fronteira, em vez de usar `Date` livremente.
- **Scope**: Camada de domínio, schema do banco, roteamento (`/[competencia]`).
- **Date**: 2026-09-13
- **Status**: active

### AD-003
- **Decision**: Um único razão materializado (tabela `movimento`) é a única fonte somável do sistema. `compra_parcelada`, `recorrencia` e `recorrencia_versao` são planos de geração e nenhuma coluna delas entra em qualquer somatório. O pagamento de fatura vive em tabela própria (`pagamento_fatura`), sem `natureza` e sem `categoria_id`.
- **Reason**: Dupla contagem é o erro que mais corrompe controle financeiro doméstico — somar a compra no cartão e o pagamento da fatura, ou somar o total da compra e suas parcelas. Com razão único, todo total é um `SUM` sobre uma tabela. Com `pagamento_fatura` sem as colunas que uma consulta de gasto exige, o erro fica impossível de compilar em vez de apenas improvável.
- **Trade-off**: `movimento` acumula colunas nullable específicas de cada origem (`compra_id`, `numero_parcela`, `recorrencia_id`, `fatura_id`), disciplinadas por `CHECK` condicionais. A alternativa — três tabelas de despesa — exigiria `UNION ALL` em cada total, ou seja, três oportunidades de errar por tela.
- **Scope**: Modelo de dados inteiro e toda consulta de agregação.
- **Date**: 2026-09-13
- **Status**: active

### AD-004
- **Decision**: O resíduo do rateio de parcelas é alocado nas **primeiras** parcelas, um centavo por parcela. R$ 100,00 em 3x gera 33,34 / 33,33 / 33,33.
- **Reason**: É a prática dominante dos emissores brasileiros, então o valor exibido bate com a fatura real — o único critério que o usuário consegue conferir de fato. Também mantém o saldo devedor monotônico, o que torna trivial a redistribuição ao editar uma compra com parcelas já pagas.
- **Trade-off**: Alguns lojistas alocam o resíduo na última parcela. Mitigado por um enum `politica_residuo` por compra, configurável sem deploy.
- **Scope**: `src/domain/parcelamento`, entidade `compra_parcelada`.
- **Date**: 2026-09-13
- **Status**: active

### AD-005
- **Decision**: Compra já em andamento persiste apenas as parcelas a partir da parcela inicial informada, e registra a soma das anteriores em `valor_amortizado_anterior_centavos` no plano. Nenhum lançamento é criado em competências anteriores.
- **Reason**: O app nasce em uma competência específica; as competências anteriores não existem no sistema. Criar as parcelas 1 a 7 de uma compra `8/10` inventaria meses fantasmas com totais parciais que apareceriam em qualquer gráfico anual, violando a exigência do usuário de não alterar histórico silenciosamente.
- **Trade-off**: O gráfico anual do ano de início subestima os gastos passados. É correto — o app não tem esses dados e não deve fingir que tem. A informação completa da compra vive na tela de detalhe.
- **Scope**: `src/domain/parcelamento`, entidade `compra_parcelada`, toda agregação histórica.
- **Date**: 2026-09-13
- **Status**: active

### AD-006
- **Decision**: A camada `src/domain/**` é pura: proibida de importar `next`, `react`, `drizzle-orm`, `zod`, `src/infrastructure`, `src/app` e módulos do Node. Não lança exceção (retorna `Result<T, DomainError>`), não é `async` e não conhece `Date.now()`. A proibição é enforçada por um teste que lê os imports de todos os arquivos da camada.
- **Reason**: Todo o risco do produto é aritmético — rateio, competência, virada de ano, ciclo de fatura. Isolar essa aritmética num lugar sem I/O permite testá-la exaustivamente em milissegundos, antes de existir banco ou tela, e permite o teste de propriedade sobre a conservação da soma. Enforçar por teste em vez de por convenção impede a erosão silenciosa da fronteira.
- **Trade-off**: Exige mapear entidades do banco para tipos de domínio na camada de infraestrutura, em vez de passar linhas do ORM adiante. É o custo que compra a testabilidade.
- **Scope**: Toda a arquitetura de código.
- **Date**: 2026-09-13
- **Status**: active

### AD-007
- **Decision**: Autorização é uma allowlist de e-mails em variável de ambiente, com Google OAuth. Não há isolamento de dados entre os dois usuários: `usuario_id` no lançamento é classificação de quem gastou, não permissão.
- **Reason**: As finanças são de fato conjuntas. Row-level security entre dois cônjuges que dividem conta é cerimônia sem ameaça correspondente. Google OAuth elimina senha armazenada, SMTP, fluxo de reset e traz 2FA de graça.
- **Trade-off**: Adicionar uma terceira pessoa ou um lançamento privado exige mudança (coluna `visibilidade` com default e um `WHERE` — aditiva, custo zero de retrabalho).
- **Scope**: Autenticação, autorização, toda Server Action.
- **Date**: 2026-09-13
- **Status**: active

### AD-008
- **Decision**: Agregações mensais são calculadas sob demanda em memória. Sem view materializada, sem coluna de saldo, sem tabela de resumo.
- **Reason**: Cerca de 300 lançamentos por mês; a consulta com índice em `(competencia)` retorna em menos de 5 ms e a soma pura leva cerca de 0,05 ms. Saldo materializado só adicionaria um mecanismo de invalidação, e invalidação incorreta é a causa número um de "o saldo está errado" — exatamente a dor que motivou o projeto.
- **Trade-off**: Não escala para volume alto. Critério de reavaliação registrado: p95 da página do mês acima de 300 ms, ou mais de 5.000 lançamentos por mês.
- **Scope**: Camada de leitura, `src/application/mes`.
- **Date**: 2026-09-13
- **Status**: active

### AD-009
- **Decision**: Nenhum valor financeiro real da família pode aparecer em seed, fixture, teste e2e, screenshot ou qualquer artefato versionado. Seeds usam PRNG com semente fixa e nomes genéricos; fixtures de teste buscam propriedade matemática, não realismo.
- **Reason**: Pedido explícito do usuário. O repositório pode virar público ou ser compartilhado, e dado financeiro doméstico em git é irreversível — reescrever histórico não desfaz clones.
- **Trade-off**: Testes ficam menos ilustrativos do uso real. Compensado por fixtures escolhidas por valor de teste (R$ 1.000,00 em 3x pelo resíduo, R$ 0,01 em 3x pelo caso degenerado, compra em 31/12 pela virada de ano).
- **Scope**: `src/infrastructure/db/seed.ts`, todos os testes, toda documentação versionada.
- **Date**: 2026-09-13
- **Status**: active

### AD-010
- **Decision**: Os testes de integração rodam contra Postgres real em Docker. SQLite em memória é proibido para esse fim.
- **Reason**: Divergência de dialeto — `ON CONFLICT`, tipos de data, `CHECK` condicionais, índices parciais — faria os testes passarem exatamente onde a confiança importa. O Docker já está instalado na máquina.
- **Trade-off**: Testes de integração exigem um contêiner rodando, então não são executáveis em qualquer ambiente sem preparo. Mitigado por `docker compose up -d db` num script npm e pelo `services: postgres` no CI.
- **Scope**: Estratégia de teste, CI.
- **Date**: 2026-09-13
- **Status**: active

### AD-011
- **Decision**: Dois mutantes são alvo obrigatório do discrimination sensor do Verifier: (a) trocar a política de resíduo do rateio, de "primeiras parcelas" para truncamento simples; (b) remover a virada de ano do deslocamento de competência.
- **Reason**: Esses dois mutantes atingem exatamente a dor central do produto. Se ambos sobreviverem à suíte, a cobertura do núcleo é decorativa, por mais verde que esteja.
- **Trade-off**: Nenhum relevante — o custo é um punhado de mutações por execução de verificação.
- **Scope**: Fase de verificação de toda feature que toque `src/domain/parcelamento` ou `src/domain/shared/competencia.ts`.
- **Date**: 2026-09-13
- **Status**: active

### AD-012
- **Decision**: O bloco de despesa em que um lançamento aparece é decidido por cascata de três ramos, numa única função pura (`blocoDoLancamento`): origem recorrente vira Fixos; meio de pagamento do tipo cartão vira Cartão de Crédito; o resto vira Gastos do Mês. O conjunto de cartões inclui os **arquivados**.
- **Reason**: Os blocos agrupavam por `origem`, então "Cartão de Crédito" significava "veio de compra parcelada" e uma despesa avulsa no cartão caía em "Gastos do Mês" — fora da fatura, que é o oposto do que a pessoa espera e do que a fatia de Faturas vai consumir. O critério correto é o meio, porque a pergunta que o bloco responde é "vai cair na fatura". A precedência de Fixos preserva o bloco que administra ciclo de vida. Incluir arquivados evita que arquivar um cartão **reclassifique o passado** e mude indicadores de meses fechados.
- **Trade-off**: Parcela paga em carnê sai do bloco do cartão e vai para Gastos do Mês. É correto — ela não vai em fatura nenhuma — mas é mudança visível para quem já usava. O indicador do painel e a lista passam a depender da mesma função, com teste de concordância obrigatório: se um dia ele sumir, os dois voltam a poder divergir.
- **Scope**: `src/domain/mes/bloco-do-lancamento.ts`, `resumoMensal`, `obterVisaoMensal`, `TabelaLancamentos`, e a barra de composição da home.
- **Date**: 2026-09-14
- **Status**: active

### AD-013
- **Decision**: O invariante "a área de navegação tem o mesmo nome do bloco da lista que ela administra" é abandonado. A área passa a se chamar "Todo mês"; o bloco continua "Fixos".
- **Reason**: O invariante já estava quebrado, em silêncio, desde a fatia de recorrências: aquela área administra também **receita recorrente**, e a ocorrência de um salário nunca aparece no bloco "Fixos", que filtra por despesa — ela aparece em "Entradas". Os dois nomes descrevem conjuntos diferentes, e insistir na igualdade era o que fazia o salário parecer não ter casa. Quem procura onde cadastrar o que entra não clica numa palavra que promete conta a pagar.
- **Trade-off**: Há dois nomes na interface para coisas relacionadas, e quem já usava aprendeu o antigo. A rota continua `/fixos`, para não quebrar link salvo nem histórico.
- **Scope**: `NavegacaoPrincipal`, página de recorrências.
- **Date**: 2026-09-14
- **Status**: active

### AD-014
- **Decision**: O cadastro de lançamento abre num `<dialog>` nativo, por botão no topo da área, e **não fecha ao gravar**. As abas ficam montadas ao mesmo tempo lá dentro.
- **Reason**: O formulário no rodapé exigia rolar a lista inteira para cadastrar, e a lista só cresce. O elemento nativo entrega confinamento de foco, `Escape`, backdrop e inércia da página sem código — um painel feito à mão seria a mesma coisa pior implementada. Fechar ao gravar levava embora a confirmação, que vive dentro do formulário: a pessoa clicava e tudo desaparecia sem dizer que deu certo. Manter aberto também serve o padrão real de lançar várias coisas seguidas ao atualizar o mês. Abas montadas preservam o que foi digitado na outra.
- **Trade-off**: Um clique para fechar. Duas abas montadas significam campos homônimos na árvore, então todo teste de interface precisa ser escopado ao formulário — foi o que quebrou seis e2e na transição.
- **Scope**: `DialogoDeCadastro`, `SeletorDeFormulario`, página de Lançamentos, e a suíte e2e de cadastro.
- **Date**: 2026-09-14
- **Status**: active

### AD-015
- **Decision**: Com natureza receita, os formulários trocam o vocabulário e restringem as opções: "Onde o dinheiro cai" em vez de "Meio de pagamento", listando apenas meios que **não** geram fatura, mais título, botão e rótulo do dia próprios. O campo de meio **não** é removido.
- **Reason**: O formulário dizia "Cadastrar gasto fixo" com "Um dinheiro que entra" marcado, e oferecia cartão de crédito como destino de salário. Contradizia a escolha de quem o preenchia e permitia um estado sem sentido. O campo em si é legítimo: o dinheiro cai em alguma conta, e saber em qual é o que permitirá conciliar depois. Removê-lo exigiria migration, porque `movimento.meio_pagamento_id` é `NOT NULL`.
- **Trade-off**: O vocabulário vive num objeto derivado da natureza, e cada rótulo novo precisa nascer nos dois lados. Filtrar a exibição não basta: a seleção precisa ser reposicionada quando a natureza muda, ou o formulário envia o que a lista não oferece mais.
- **Scope**: `FormRecorrencia`, `FormLancamentoAvulso`.
- **Date**: 2026-09-14
- **Status**: active

### AD-016
- **Decision**: A competência corrente usada para classificar situação vem de `hojeEm()`, resolvida no servidor a cada requisição, e **nunca** do segmento de rota. `situacaoDe` fica como está.
- **Reason**: "Vencido" era opção de filtro que nunca casava com nada, e a causa não era a regra — era o argumento. A página passava a competência da rota como corrente, e **todo lançamento listado é dessa mesma competência**, então `competencia < competenciaCorrente` era falso por construção. Um defeito de argumento não aparece lendo a função: ela estava certa o tempo todo, e um teste de `situacaoDe` sozinho continua verde com a interface morta. O que pega isso é prova que atravessa a fronteira entre página e domínio.
- **Trade-off**: A classificação deixa de ser função só dos dados e passa a depender do relógio, então todo teste que a toca precisa ancorar a data em vez de fixá-la. `TabelaLancamentos` recebe `competenciaCorrente` como prop **obrigatória**: um padrão silencioso ali reintroduziria exatamente este defeito.
- **Scope**: `src/app/(app)/[competencia]/lancamentos/page.tsx`, `TabelaLancamentos`, `PainelIndicadores`, `filtrarLancamentos`.
- **Date**: 2026-09-20
- **Status**: active

### AD-017
- **Decision**: O eixo caixa e a lista de lançamentos **não são reconciliáveis fora da competência aberta**, e isso fica registrado como dívida em vez de corrigido.
- **Reason**: O indicador do eixo caixa e o filtro da lista discordam sobre **quando** um lançamento conta como pago. O indicador usa `realizadoEm`, que exige `pagoEm` **dentro da competência aberta** (`src/domain/mes/resumo-mensal.ts:27`); a lista usa `situacaoDe`, que aceita **qualquer** `pagoEm` (`src/application/mes/filtrar-lancamentos.ts:44`). Um lançamento **do mês aberto, pago fora dele**, aparece na lista como pago e não entra no indicador. É alcançável e corriqueiro, porque a action de marcar pago carimba `hojeEm()`: quitar hoje uma conta de março é exatamente isso — o mesmo cenário para o qual o "Vencido" existe. Não é filtro errado, são recortes diferentes, e MOV-03 diz que competência e caixa nunca se somam. Fechar isso é reescrever o que o eixo Movimentações significa — fatia própria, não conserto.
- **Correção**: A primeira redação desta decisão dizia o contrário — que o eixo caixa alcançaria lançamentos de outras competências, com o exemplo "um de março pago em setembro entra no indicador de setembro". **É falso**, e a verificação independente pegou: `obterVisaoMensal` só entrega `listarPorCompetencia(competencia)` ao `resumoMensal` (`obter-visao-mensal/handler.ts:84,98`), então o eixo caixa nunca sai do mês aberto. O relatório do worker que achou o defeito estava certo; o erro entrou na transcrição para cá. Fica registrado porque o estreitamento do AC 2 de REDE-02 saiu correto por leitura do código, e não pela justificativa escrita ao lado dele.
- **Trade-off**: Fica um caso em que clicar num indicador do eixo caixa abre uma lista cuja soma não bate com ele. O AC 2 de REDE-02 passa a declarar o recorte em que a prova vale — lançamentos da competência aberta, pagos nela — em vez de afirmar uma paridade que o sistema não tem.
- **Scope**: `resumoMensal`, `PainelIndicadores` no eixo movimentações, `filtrarLancamentos`.
- **Date**: 2026-09-20
- **Status**: active

### AD-018
- **Decision**: Cada categoria tem uma cor de uma **paleta fechada de dez** (vermelho, laranja, âmbar, verde, verde-água, ciano, azul, roxo, rosa e marrom), com o **nome sempre impresso ao lado**. A cor aparece na pill de "Todo mês", no seletor da linha e nos chips inativos de Lançamentos, e nas barras de "Gastos por categoria". O banco guarda o nome do matiz, ou nulo; nulo vira uma cor automática derivada do nome normalizado. "Sem categoria" e "Categoria removida" continuam neutras, o chip ativo continua invertido e o estouro continua sinalizado por ícone e texto.
- **Reason**: Revê a regra que deixava toda categoria na mesma neutra (`docs/design.md`, "Escala do gráfico de composição" e "Semântica de valor"; o comentário do gráfico em `globals.css`). O dono pediu cor para reconhecer a categoria de longe e para ligar a linha da lista à barra do gráfico. A objeção antiga era a vinte matizes soltos, que ninguém distingue; dez matizes medidos, com texto ≥ 4,5:1 sobre o fundo e barra ≥ 3:1 sobre o trilho e sobre o canvas nos dois temas, e com o nome como codificação secundária, respondem a ela. Guardar o nome, e não o hex, deixa remedir um tom sem migração; texto com `CHECK`, e não enum do Postgres, porque valor de enum não se remove.
- **Trade-off**: O validador de paleta da skill `dataviz` reprova a separação entre vizinhos (laranja e vermelho em visão normal, âmbar e laranja para quem não distingue cor) e a croma do marrom. Fica aceito porque nenhuma informação depende só da cor: a cor reconhece, o nome identifica. Na primeira medição a barra passava de 3:1 contra o canvas e media cerca de 2,8:1 contra o trilho, que é quem fica encostado nela; a T13 ajustou as vinte barras para passarem dos dois. A automática pode dar a mesma cor a duas categorias; a tela de Categorias é onde a pessoa resolve. Os hex vivem em `globals.css`, a lista de nomes em `src/domain` e no `CHECK`, e um teste amarra cada par.
- **Scope**: `src/domain/categoria/cor-da-categoria.ts`, `categoria.cor` (migration `0004`), tokens `--cat-*` em `globals.css`, `CLASSES_DA_COR`, `Chip`, `ListaDeFixos`, `SeletorDeCategoria`, `ChipsDeCategoria`, `GraficoCategorias`, e a seção "Cor por categoria" de `docs/design.md`.
- **Date**: 2026-10-29
- **Status**: active

### AD-019
- **Decision**: O app inteiro ganha uma moldura só: um **menu encostado na borda esquerda**, da altura da janela e preso ao rolar, com a marca, as áreas e, no pé, "Importar planilha", o nome e o tema. A pílula do topo e o `<main>` de 1.024 px saem. A **Visão geral** passa a ter o mês no centro, sem largura máxima, e uma **coluna de ação** à direita, a partir de 1.280 px, com o cadastro de lançamento **aberto**, a busca que leva a Lançamentos filtrado e os últimos lançamentos do mês. Lançamentos, Todo mês, Categorias e a home continuam em 1.024 px por dentro (`AreaEstreita`).
- **Reason**: O dono usa um monitor de 1.920 px ou mais, e mais da metade da tela ficava vazia. Ao abrir o app ele quer lançar, ver se o mês fecha e achar um lançamento, e só a segunda tarefa morava na Visão geral. Na referência que ele escolheu (a home da Coinbase), a ação fica sempre à mão ao lado do número. Os 1.024 px tinham motivo (linha larga afasta a descrição do valor), e ele continua valendo: a largura extra vira **coluna**, e não linha mais comprida.
- **Revê**: o AD-014 **só na Visão geral** (lá o cadastro fica aberto, sem diálogo; em Lançamentos o diálogo continua), o objetivo de `painel-e-lancamentos` de tirar o formulário de quem só consulta, e o IMP-08, AC 1 (o importar sai do título da Visão geral para o pé do menu, em toda tela).
- **Trade-off**: A Visão geral fica mais alta que a janela, por causa do cadastro, e o menu precisou ficar preso para o pé não sumir. O cadastro aberto põe "Já saiu da conta" na mesma tela do card "Saiu da conta", e o e2e de MOV-03 passou a procurar o rótulo exato do card. Trocar de mês com o cadastro pela metade perde o que foi digitado, como já acontecia com o diálogo. Os cards seguem a largura do centro (`@container`), e não a da janela.
- **Scope**: `src/app/(app)/layout.tsx`, `MenuLateral`, `NavegacaoPrincipal` (competência pela rota), `[competencia]/layout.tsx`, `AreaEstreita`, a Visão geral (`page.tsx`, `loading.tsx`), `CadastroDeLancamento`, `UltimosLancamentos`, `ultimosLancamentos`, `ValorDaNatureza`, `HorizonteFuturo` em linhas, `GradeDeIndicadores`, a barra de filtros compacta, e a seção "Largura do conteúdo" de `docs/design.md`.
- **Date**: 2026-10-30
- **Status**: active

### AD-020
- **Decision**: Lançamentos vira uma **lista densa**:
  - **Linhas:** com ponteiro fino, a partir de 1.280 px, cada linha mede até 48 px. A parcela fica curta, logo depois da descrição ("2/4 · faltam 2"). O selo de situação e o valor confirmável cabem na mesma linha. A previsão do fixo ("confirmado · previa R$ X") fica na linha do valor só a partir de 1.280 px; de 768 a 1.279 px, embaixo dele, como antes (confirmado pelo dono em 2026-10-31).
  - **Excluir:** sai da linha para um menu "⋯" do avulso, em todas as larguras.
  - **Filtros:** a partir de 1.536 px, o cartão de filtros vira uma coluna de 288 px, presa à direita da lista. A lista tem até 1.100 px, e os títulos dos blocos ficam presos ao rolar.
  - **Abaixo de 1.536 px:** filtros no topo e barra compacta, como antes. No toque, os alvos seguem com 44 px.
- **Reason**: É o quadro A que o dono escolheu no protótipo. A tela mostrava poucas linhas por vez, com dois botões em pílula em cada linha e 330 px de filtros antes da primeira linha. A largura extra do monitor vira coluna, como no AD-019. Os limiares foram medidos: em 1.280 px, a coluna deixaria a lista com 656 px; com a lista em 1.000 px e a coluna em 320 px, a linha do fixo confirmado e vencido quebrava.
- **Revê**:
  - o AD-019 em Lançamentos, que deixa a `AreaEstreita` a partir de 1.536 px;
  - LST-05, AC 1 (a parcela);
  - LST-03, ACs 1 e 2 (a barra compacta só abaixo de 1.536 px);
  - AVUL-03, AC 7, e TOQUE-01, AC 2 (o excluir no menu);
  - TOQUE-01, AC 1, em parte (com ponteiro fino, a partir de 768 px, o selo tem 32 px de altura; no toque e abaixo de 768 px, continua com 44 × 44).
- **Trade-off**: Excluir passa a pedir três toques, porque o menu abre antes da confirmação. Em 1.024 px, a parcela de uma descrição longa pode quebrar para baixo, e a linha do fixo continua com a previsão embaixo do valor: na mesma linha, ela levava a tabela Fixos para fora da coluna de conteúdo (LST-05, AC 3). O "⋯" fica ao lado do selo, e não no fim da linha como no protótipo, para não abrir uma coluna vazia em toda linha de parcela e de fixo.
- **Scope**: `lancamentos/page.tsx`, `FiltrosDeLancamentos`, `TabelaLancamentos`, `BotaoPago`, `BotaoExcluir`, `ValorConfirmavel`, `MenuDaLinha`, `BlocoRecolhivel`, `restoDaParcela`.
- **Date**: 2026-10-30
- **Status**: active

### AD-021
- **Decision**: Todo mês vira uma lista em linhas com o fixo aberto num painel:
  - **Linhas:** uma por fixo, sem botão, em "Entradas fixas" e "Saídas fixas", pelo dia de
    vencimento. O valor de cada linha e os totais do alto são os da ocorrência do mês aberto
    (`movimento`); o total de saídas é o do bloco "Fixos" de Lançamentos.
  - **Painel:** abrir um fixo mostra os dados, o valor ao longo dos meses e "Mudar valor", "Editar" e
    "Encerrar". "+ Novo fixo" e "Editar" abrem o formulário no painel, sem diálogo.
  - **A partir de 1.536 px:** o painel é uma coluna de 384 px, presa à direita da lista, que tem até
    1.100 px. Abaixo disso, uma coluna só, com o painel entre os totais e a lista enquanto algo está
    aberto.
  - **Endereço:** o fixo aberto fica em `?fixo=<id>`.
- **Reason**: é a opção A que o dono escolheu no protótipo, com as três respostas de 2026-10-30. Os
  cartões altos, com três botões cada, deixavam dez fixos maiores que a tela. O valor do cartão era a
  previsão, e não o mês. O histórico de vigências era lido e jogado fora. A largura extra vira
  coluna, como em AD-019 e AD-020.
- **Revê**:
  - AD-014 em Todo mês: sem diálogo de cadastro nem de edição;
  - AD-019 e TRES-01, AC 8 em Todo mês: a tela deixa a `AreaEstreita` a partir de 1.536 px;
  - EDF-01, ACs 1 e 2, e EDF-06, AC 6: "Editar" e a confirmação no painel;
  - AVUL-05, AC 8: o cadastro no painel, e não no diálogo;
  - FIXO-07, AC 1: o fixo encerrado aparece no mês que tem ocorrência dele.
- **Trade-off**: Editar, mudar o valor e encerrar pedem um clique a mais, para abrir a linha. Abaixo
  de 1.536 px o painel abre acima da lista, longe da linha clicada; o foco leva a pessoa até ele.
  A tela passa a materializar ao abrir, como Lançamentos e a Visão geral. Fechar o painel descarta o
  que foi digitado, como fechar o diálogo já fazia.
- **Scope**: `fixos/page.tsx`, `obterTodoMes`, `fixosDoMes`, `TodoMes`, `TabelaDeFixos`,
  `PainelDoFixo`, `DetalheDoFixo`, `CicloDoFixo` e `FormRecorrencia` (largura pelo contêiner). Sai
  `ListaDeFixos`.
- **Date**: 2026-10-30
- **Status**: active

### AD-022
- **Decision**: Cadastros vira duas abas, Categorias e Meios de pagamento, em rotas próprias sob
  `/<competencia>/cadastros/`:
  - **Linhas:** cada aba é uma tabela de linhas baixas, sem botão de ação. A categoria mostra a
    pill, a cor e o uso no mês; o meio mostra o nome, o tipo, os dias de fechamento e vencimento e o
    uso. Com ponteiro fino, a partir de 1.280 px, cada linha mede até 48 px.
  - **Uso no mês:** "Fixos" conta os fixos cujo período contém o mês aberto; "Lançamentos" conta as
    mesmas linhas que Lançamentos mostra com o filtro da categoria ou do meio. A página materializa
    antes de contar.
  - **Painel:** abrir uma linha mostra o item numa coluna; trocar a cor, renomear, criar e, no meio,
    corrigir os dias acontecem nela, sem diálogo. O item aberto fica em `?categoria=` ou `?meio=`.
  - **A partir de 1.536 px:** a coluna tem 384 px e fica presa à direita da tabela, que tem até
    1.100 px. Abaixo disso, uma coluna só, com o painel entre as abas e a tabela.
  - **Meio:** o tipo não muda. O nome é único entre os ativos, sem distinguir caixa. Os dias só
    existem no cartão e, até Faturas, não movem compra nenhuma.
- **Reason**: é a opção A que o dono escolheu no protótipo, com as respostas de 2026-10-30. Os
  cartões com onze opções de cor sempre abertas deixavam dez categorias maiores que a tela. Nada dizia
  onde uma categoria era usada. O meio de pagamento não tinha lista nem conserto pela interface. A
  largura extra vira coluna, como em AD-019, AD-020 e AD-021.
- **Revê**:
  - AD-019 e TRES-01, AC 8 em Cadastros: as duas abas deixam a `AreaEstreita` a partir de 1.536 px;
  - COR-04, ACs 3, 6, 8 e 10 e o Edge Case da lista vazia: as opções de cor, o nome e as mensagens
    ficam no painel da categoria aberta.
- **Trade-off**: trocar a cor pede um clique a mais, para abrir a linha. Abrir Cadastros passa a
  criar ocorrências do mês, como Lançamentos, Todo mês e a Visão geral. Fechar o painel descarta o
  que foi digitado. Criar e editar meio revalidam o layout raiz, e o diálogo de importação aberto
  re-renderiza. A contagem de lançamentos inclui a ocorrência de cada fixo, que também conta em
  "Fixos".
- **Scope**: `cadastros/categorias/page.tsx`, `cadastros/meios-de-pagamento/page.tsx`,
  `obterUsoNoMes`, `usoNoMes`, `mudancasDoMeio`, `editarMeioDePagamento` (caso de uso e action),
  `EdicaoDeMeioRepository`, `CadastroRepositoryDrizzle.atualizarMeioDePagamento`, a revalidação de
  `criarCategoria` e `criarMeioDePagamento`, `ColunaDeCadastro`, `CabecalhoDeCadastros`,
  `OndeAparece`, `CamposDoMeio`, `TabelaDeCategorias`, `DetalheDaCategoria`, `NovaCategoria`,
  `CadastroDeCategorias`, `TabelaDeMeios`, `DetalheDoMeio`, `NovoMeio` e `CadastroDeMeios`. Sai
  `ListaDeCategorias`.
- **Date**: 2026-10-30
- **Status**: active

### AD-023
- **Decision**: O horizonte do app passa de 3 para **12 meses** à frente do mês aberto: é a janela
  única da materialização de fixos e da projeção (`MESES_DE_PROJECAO`). A seção "Próximos meses" da
  Visão geral mostra só as **3 primeiras** linhas, por uma constante própria de exibição
  (`LINHAS_DE_PROXIMOS_MESES`). A janela é lida numa consulta (`listarEntre`), e o seed materializa
  o mesmo horizonte.
- **Reason**: O diferencial escolhido com o dono em 2026-11-01 é "o app sabe o que vem": um simulador
  ("Simular", título "Dá pra comprar?") que mostra quanto vai sobrar em cada mês depois de uma
  compra parcelada. Uma compra em 10x ou 12x precisa enxergar 12 meses, e um mês não materializado
  responderia sem o salário e sem os fixos, otimista por construção. Projetar a partir dos planos de
  recorrência somaria plano com razão, o que AD-003 proíbe; o caminho é materializar 12. Doze linhas
  na Visão geral dobrariam a altura da página, então a exibição fica em 3. Doze consultas em laço
  por abertura de página multiplicariam por quatro o custo de hoje (AD-008).
- **Trade-off**: Abrir um mês materializa até 12 ocorrências por fixo em vez de 3, num lote só e
  idempotente pela restrição única. O mesmo número existe em dois lugares com sentidos diferentes
  (horizonte e linhas exibidas), e um teste prova que a materialização e a projeção usam a mesma
  constante. A janela do simulador é sempre contada do mês aberto; uma compra cujas parcelas passam
  do fim dela mostra até onde o app enxerga.
- **Scope**: `MESES_DE_PROJECAO` em `obter-visao-mensal/handler.ts`, `materializarRecorrencias`,
  `MovimentoRepository.listarEntre` (fake e Drizzle), `[competencia]/page.tsx`, `seed.ts`.
- **Date**: 2026-11-01
- **Status**: active

---

### AD-024
- **Decision**: O simulador "Simular" (título "Dá pra comprar?", rota `/[competencia]/simular`,
  quinto item da navegação) é calculado no cliente, a cada tecla, por `simularCompra` e
  `menorParcelamentoQueCabe` em `src/domain/mes/simular-compra.ts`. O domínio recebe **o saldo
  previsto de cada mês do horizonte** (`SaldoDoMes[]`, de C a C + 12, 13 competências), e não a
  lista de lançamentos; o saldo sai de `saldoPrevistoDaCompetencia`, a mesma função do card "Saldo
  previsto" e de "Próximos meses". **"Cabe" é definido sobre o que o app enxerga**: nenhuma linha
  com `saldoAntes ≥ 0` fica com `saldoDepois < 0`; um mês que já faltava não conta contra a
  compra e é marcado `jaFaltava`; parcelas além de C + 12 ficam fora das linhas e a tela diz
  "Enxergo até <mês>". "Em quantas vezes caberia" é o menor `n` de 1 a `MAX_PARCELAS` com o total
  da compra. "Lançar esta compra" abre o `FormCompra` de sempre, preenchido, e grava por
  `criarCompra`. O mesmo bloco de resposta aparece dentro do cadastro de compra na Visão geral e
  em Lançamentos. A barra inferior passa a cinco itens, com rótulo em 11 px e sem respiro entre
  eles.
- **Reason**: O "antes" do simulador precisa ser o número que o app já mostra para aquele mês, senão
  a resposta não bate com a tela e a confiança acaba (SALDO-03, AC 7). Receber saldos em vez de
  lançamentos deixa a função rodar na tela, dentro do formulário e, na fatia 3, na landing, sem
  que a lista de lançamentos viaje ao cliente. Culpar a compra por um mês que já estava no
  vermelho responderia "não cabe" a quem não mudou nada; inventar saldo de mês que o app não
  materializou somaria plano com razão (AD-003). As frases do veredito são do dono (2026-11-01).
- **Trade-off**: Uma compra longa é julgada só pelas parcelas visíveis, e a resposta diz isso em
  vez de fingir. A busca do menor `n` é linear até 120, barata em `ratearParcelas`, porque cada `n`
  muda o conjunto de meses alcançados e a monotonia não é garantida. No modo "valor da parcela", a
  busca reparte o total informado (parcela × n), e não mantém o valor da parcela. O formulário
  aberto por "Lançar esta compra" não repete o bloco de resposta, que já está acima dele.
- **Scope**: `src/domain/mes/simular-compra.ts`, `obter-horizonte-de-saldos/handler.ts`,
  `resposta-da-simulacao.tsx`, `apresentar-saldo.ts`, `simulador.tsx`, `form-compra.tsx`
  (`valoresIniciais`, `horizonte`), `[competencia]/simular/page.tsx`, `navegacao-principal.tsx`,
  `cadastro-de-lancamento.tsx`, e os dois códigos `HORIZONTE_INVALIDO` e
  `PRIMEIRA_PARCELA_FORA_DO_HORIZONTE` em `CodigoErro` com mensagem em `src/lib/erros.ts`.
- **Date**: 2026-11-01
- **Status**: active

---

### AD-025
- **Decision**: A landing abre pela dor, para quem paga as contas da casa, sozinho ou a dois.
  "Onde as contas da casa quebram" ganha um parágrafo de abertura nas palavras da pessoa e a cena
  "Dá pra comprar?" em destaque, ocupando a fileira a partir de 768 px. Os números de mercado passam
  a **até cinco por peça, num bloco só** (`#numeros`, "Não é só na sua casa", logo depois das cenas),
  com fonte e ano no `<cite>` e nenhuma porcentagem fora dele. As objeções vivem em "Perguntas
  frequentes" (`<details>` nativo, sem script, antes de "O que vem a seguir"). A história "feito por
  um casal para o próprio uso" sai da página e da regra 8 do tom, e nenhuma frase fecha o público em
  casais: "Para dois" vira "Sozinho ou a dois", e o teste proíbe "casal" e "casais" no texto
  visível. O teste estrutural recorta cada seção pelo próprio fechamento e exige que toda `<section>`
  esteja na lista de ordem, para a fatia `landing-simulador` entrar depois do hero declarando o seu
  lugar. A seção "O que vem a seguir" fica como está até o simulador entrar na página.
- **Rationale**: decisões do dono em 2026-11-01: "esqueça o casal, seu papel aqui é fazer com que eu
  consiga vender"; "remova dizeres que fecham o nicho de casais"; até cinco números numa seção só;
  o quadro C do canvas (cenas aprofundadas), que continua válido quando o simulador entrar. Os três
  números de 2025 estavam defasados; os cinco de 2026 foram conferidos na fonte (CNDL e SPC Brasil,
  CNC, Serasa com Opinion Box) e ficam listados em `docs/marketing/posicionamento.md`, com a reserva.
  O recorte antigo do teste (do `id` de uma seção ao `id` da seguinte) fazia uma seção nova vazar
  para a anterior.
- **Alternatives**: os quadros A (dados primeiro) e B (uma compra mês a mês) do canvas; manter três
  números; manter o casal como prova; dizer que o simulador já existe no app (recusado pelo dono até
  ele entrar na página).
- **Scope**: `site/index.html`, `site/estilos.css`, `site/estrutura.test.mjs`,
  `site/verificar-navegador.mjs`, `docs/marketing/posicionamento.md`,
  `docs/marketing/copy-landing-simulador.md`, `docs/marketing/kit-de-copy.md`; revisa CAMP-02 ACs 1,
  5 e 6 e VEM-02 AC 7. Spec em `.specs/features/landing-dor/`.
- **Date**: 2026-11-01
- **Status**: active

---

### AD-026
- **Decision**: A landing passa a se chamar **Jano** e abre por "Antes de parcelar, pergunte ao Jano.",
  com o selo "Contas da casa, mês a mês" e o simulador "Dá pra comprar?" funcionando ao lado da
  manchete. **Só a landing e os documentos de marketing** mudam de nome: o app, o repositório, a
  chave de tema `mybilling:tema` e o projeto na Vercel continuam myBilling até o domínio e a busca no
  INPI. O simulador da landing é um **pacote gerado** da conta do app: `site/simulador.js`, IIFE
  feito por esbuild 0.28.2 (devDependency fixa) a partir de `site/fonte/simulador.ts`, que importa
  `planoDaCompra`, `simularCompra`, `menorParcelamentoQueCabe` e as frases de
  `src/components/texto-do-veredito.ts` (módulo puro tirado de `resposta-da-simulacao.tsx`). O pacote
  vai versionado e um teste reconstrói em memória e reprova quando ele fica para trás. A página
  carrega dois scripts: o do tema, inline, e `simulador.js`, local, com `defer`. A casa é inventada,
  doze saldos redondos a partir do mês corrente em São Paulo. "O que vem a seguir" sai; as capturas
  perdem o menu lateral.
- **Rationale**: decisões do dono em 2026-11-02: falta de clareza "logo de cara" comparada a Junta,
  Ahead, Fikko e Organizze; "gostei do modelo C e a headline"; "vamos de Jano" (Juno caiu por ser
  fintech brasileira); "vamos na opção 1"; só a landing agora; simulador funcionando; capturas
  recortadas; "O que vem a seguir" sai. Reescrever a conta na landing faria "a conta é a mesma do
  app" mentir; versionar o pacote evita build na Vercel. Script de módulo é bloqueado pelo Chrome em
  `file://`, por isso IIFE.
- **Alternatives**: card com resultado fixo; renomear o app junto; Juno, Calenda, Lunário e os nomes
  populares (`novo-nome` na memória); módulo ES; reescrever a conta no site; manter "O que vem a
  seguir" falando da fatura.
- **Scope**: `site/index.html`, `site/estilos.css`, `site/fonte/`, `site/construir.mjs`,
  `site/simulador.js`, `site/simulador.test.mjs`, `site/estrutura.test.mjs`,
  `site/verificar-navegador.mjs`, `site/capturar.mjs`, `site/imagens/`,
  `src/components/texto-do-veredito.ts`, `src/components/resposta-da-simulacao.tsx`,
  `src/components/simulador.tsx`, `docs/marketing/`, `package.json`, `biome.json`; revisa CAMP-03
  AC 5, VEM-02 ACs 1, 4, 5 e 7, DOR-02 AC 1 e DOR-04 AC 1. Spec em `.specs/features/landing-jano/`.
- **Date**: 2026-11-02
- **Status**: active

---

### AD-027
- **Decision**: Uma compra parcelada se exclui **desta parcela em diante**, por cancelamento lógico
  (`movimento.cancelado_em`) das parcelas **não pagas** de número maior ou igual ao escolhido; as
  pagas e as anteriores ficam. A conservação passa a ser **amortizado anterior + soma das parcelas
  não canceladas = `valor_total_centavos`**, e toda leitura e escrita de parcela em
  `compra.repository.ts` (assert, `reprecificar`, `buscarUma`) ignora parcela cancelada. O aviso da
  exclusão é calculado na carga da lista pela mesma função pura que o servidor usa para gravar
  (`planejarExclusaoDestaEmDiante`), e o "faltam N" da parcela conta só as não canceladas.
- **Rationale**: decisões do dono em 2026-11-02: excluir desta parcela em diante; parcela paga no
  alcance fica; aviso calculado na página; parcela marcada como cancelada, como o avulso. A
  conservação antiga somava parcela cancelada, o que faria a primeira reprecificação depois de uma
  exclusão lançar `ViolacaoDeConservacao`.
- **Alternatives**: excluir só a parcela (quebra a soma); excluir a compra inteira, inclusive meses
  passados; apagar as linhas com `DELETE`; buscar o aviso no servidor ao tocar "Excluir".
- **Scope**: `src/domain/parcelamento/excluir-desta-em-diante.ts`,
  `src/infrastructure/db/repositories/compra.repository.ts`, `src/application/ports/`,
  `src/application/compras/excluir-desta-em-diante/`, `src/application/mes/obter-visao-mensal/`,
  `src/app/actions/compras.ts`, `src/components/` (menu da linha, tabela, aviso); revisa a regra
  "Parcela de compra não é excluível" de `painel-e-lancamentos` e `lancamento-avulso`. Spec em
  `.specs/features/excluir-compra/`.
- **Date**: 2026-11-02
- **Status**: active

---

### AD-028
- **Decision**: O app também passa a se chamar **Jano** em tudo o que uma pessoa lê: título e
  descrição da aba, ícone (`src/app/icon.svg` no lugar do `favicon.ico`), marca do menu lateral
  (`MarcaJano`, o símbolo de dois arcos da landing), nomes acessíveis "Menu do Jano" e "Áreas do
  Jano", página de acesso negado, mensagem `ACESSO_NEGADO`, frases e comentários de código e os
  documentos vivos. O login abre pelo herói da landing: "Antes de parcelar, pergunte ao Jano.".
  **Ficam `mybilling`** os identificadores técnicos: banco, usuário e senha do Postgres, contêiner e
  volume do Docker, nome do pacote, repositório no GitHub, chave do tema `mybilling:tema`, e o
  histórico (specs antigas, ADs anteriores, handoffs anteriores). Um teste (`src/lib/nome-publico.test.ts`)
  reprova "myBilling" em `src/` e `site/`.
- **Rationale**: pedido do dono em 2026-11-02 ("vamos mudar o herói e o nome para jano, onde estiver
  mybilling"); respostas: herói do login na voz da landing; alcance "o que se vê e os documentos
  vivos". Trocar os identificadores técnicos quebraria o ambiente local e o `DATABASE_URL` de
  produção; trocar a chave do tema apagaria a escolha de quem já usa; reescrever o histórico apagaria
  como as decisões foram tomadas.
- **Alternatives**: trocar também os identificadores técnicos; reescrever o histórico; só trocar a
  marca do login.
- **Scope**: `src/components/marca-jano.tsx`, `menu-lateral.tsx`, `navegacao-principal.tsx`,
  `src/app/layout.tsx`, `src/app/icon.svg`, `src/app/login/page.tsx`, `src/app/forbidden.tsx`,
  `src/lib/erros.ts`, comentários em `src/` e `site/`, e2e e testes de componente que procuram o nome,
  `README.md`, `AGENTS.md`, `docs/`. Spec em `.specs/features/renomear-jano/`.
- **Date**: 2026-11-02
- **Status**: active

### AD-029
- **Decision**: Um mês já importado aceita a planilha de novo (**reenvio**). O plano compara a aba com
  o que o mês tem no banco e grava só a diferença. O que veio de planilha fica igual à aba nova; o que
  está pago ou foi feito à mão nunca sai. Havendo mês importado depois, fixo novo, alterado ou
  retirado vale **só no mês reenviado**; no último mês, vale dali em diante, como na importação.
  Compra nova cria as parcelas seguintes, e compra que saiu da planilha perde a parcela do mês e as
  seguintes não pagas. A origem de fixo e compra fica em tabela própria, `importacao_origem`.
- **Rationale**: pedido do dono em 2026-12-23 (atualizar a planilha de um mês antigo sem esperar o
  próximo esperado); as quatro respostas dele e as seis decisões aprovadas estão na spec. Tabela
  própria, e não coluna em `recorrencia` e `compra_parcelada`, porque a Vercel publica o código antes
  de o CI aplicar a migration: com a coluna, o app inteiro falharia nesse intervalo; com a tabela, só
  a importação depende dela. Fixo fora de um mês é ocorrência cancelada, porque a unicidade
  `(recorrência, competência)` inclui a cancelada e a materialização não a recria. Item cuja linha está
  na planilha mas não pôde ser lida **fica**: uma célula vazia não pode apagar parcelas. A migration
  `0006` aceita total zero em `compra_parcelada`, a compra de que toda parcela saiu; sem ela, excluir
  uma compra a partir da parcela 1 também falhava (EXC-03).
- **Alternatives**: apagar o mês e importar de novo (perderia pagamentos e lançamentos à mão);
  aplicar a mudança de fixo a todos os meses seguintes; coluna de origem nas duas tabelas.
- **Trade-offs**: a origem dos fixos importados antes desta fatia não estava gravada e foi inferida na
  migration (vencimento no dia 1 e início num mês importado). Um fixo feito à mão que case com as duas
  condições conta como de planilha. Renomear na planilha uma compra com parcela seguinte já paga deixa
  a paga na compra antiga e outra na nova, no mesmo mês; o app não tem como saber que são a mesma.
- **Scope**: `src/domain/importacao/planejar-reenvio.ts`, `src/application/importacao/`,
  `src/components/importacao/`, `drizzle/0005_origem_da_planilha.sql`. Muda IMP-02 AC 5 e 7. Spec em
  `.specs/features/reenviar-planilha/`.
- **Date**: 2026-12-23
- **Status**: active

---

### AD-030
- **Decision**: Todo lançamento se edita numa janela, aberta por "Editar" no "⋯" da linha, com o
  formulário do cadastro já preenchido. Numa parcela, nome, cartão, categoria, pessoa e data valem para
  a compra e **todas** as parcelas, pagas inclusive; o valor vale só para a parcela aberta. No fixo, é a
  mesma edição de Todo mês. A janela do avulso e da parcela manda só o campo em que a pessoa mexeu, para
  não desfazer o que a outra mudou com a tela aberta. O mês de um lançamento não muda, nem quando a data vai para outro mês, e o
  que está pago continua pago na mesma data.
- **Rationale**: pedido e respostas do dono em 2026-12-23, mais as decisões dele de 2026-10-26
  (`features/editar-lancamentos/context.md`). A compra tem um nome, um cartão e uma data só: mudar numa
  parcela criaria uma compra com dois cartões.
- **Alternatives**: editar cada campo na linha, como o valor (não cabe na largura da tabela); mudar só
  da parcela aberta em diante.
- **Trade-offs**: trocar o cartão de uma compra muda também o bloco e as contas dos meses que já
  passaram. Renomear ou trocar de cartão um item vindo de planilha faz o reenvio (AD-029) não o
  reconhecer; o dono disse que não vai mais subir planilha.
- **Scope**: `src/domain/mes/edicao-do-lancamento.ts`, `src/application/mes/editar-lancamento/`,
  `src/components/edicao-na-lista.tsx`, `src/components/form-lancamento-avulso.tsx`.

### AD-031
- **Decision**: Abaixo de 768 px, Lançamentos tem layout próprio: busca e "Filtros" numa linha,
  categorias numa faixa que desliza, os outros seletores num painel que sobe de baixo, e cada lançamento
  em três linhas sem caixa. Com busca ou filtro, em qualquer largura, só aparecem os blocos com
  resultado. Todo campo do app tem texto de 16 px no toque e abaixo de 768 px.
- **Rationale**: pedido e respostas do dono em 2026-12-24, com capturas do iPhone. O campo com texto menor
  que 16 px faz o iPhone aproximar a página, que fica cortada.
- **Alternatives**: cartões mais bem alinhados, ainda com caixa (cabem menos por tela); travar o zoom no
  `viewport` (tira o gesto de ampliar de quem precisa).
- **Trade-offs**: Pessoa, Meio, Situação e a ordem ficam a um toque a mais no celular. O painel monta os
  mesmos seletores que saem do cartão, para não haver duas cópias na página.
- **Scope**: `src/app/globals.css`, `src/components/filtros-de-lancamentos.tsx`,
  `src/components/tabela-lancamentos.tsx`, `src/components/dialogo-de-cadastro.tsx` (`formato="folha"`).

### AD-032
- **Decision**: O que se repete todo mês aparece linha por linha numa tela só, Todo mês. Lá cada fixo
  ganha o selo de pago (ou "Recebido"), o aviso "Vencido" e, no painel, "Acertar o valor de {mês}".
  Em Lançamentos, os fixos viram duas linhas de resumo, "Entradas fixas" e "Fixos", com quantidade, total
  e quanto falta, que levam a Todo mês. A entrada avulsa continua em Lançamentos, no bloco "Entradas
  avulsas", que só aparece quando há alguma. O topo de Lançamentos mostra um total por natureza quando o
  resultado mistura entradas, gastos ou investimentos.
- **Rationale**: pergunta e respostas do dono em 2026-12-24: a mesma conta aparecia nas duas telas. A
  repetição só podia sair se Todo mês fizesse o que só Lançamentos fazia: marcar pago, mostrar o vencido
  e acertar o valor real do mês.
- **Alternatives**: tirar os fixos de Lançamentos sem resumo (a soma da tela deixaria de bater com o
  indicador clicado na Visão geral, e a busca por um fixo não acharia nada); manter as linhas recolhidas
  por padrão (a repetição continua).
- **Trade-offs**: quem quer pagar um fixo sai de Lançamentos. A categoria do fixo se troca só pelo
  "Editar" do painel. A linha de resumo conta o que corresponde à busca, mas não diz quais fixos são.
- **Scope**: `src/application/mes/separar-todo-mes.ts`, `src/domain/recorrencia/fixos-do-mes.ts`,
  `src/components/tabela-lancamentos.tsx`, `src/components/tabela-de-fixos.tsx`,
  `src/components/detalhe-do-fixo.tsx`, `src/components/filtros-de-lancamentos.tsx`.

### AD-033
- **Decision**: No celular, "Gastos por categoria" da Visão geral é curto: uma faixa única dividida
  pelas cores das categorias, as cinco maiores numa linha cada, e um botão "Ver as outras N" que abre o
  resto na mesma lista. A partir de 768 px nada muda. Em Lançamentos, o bloco "Cartão de Crédito" lista
  as linhas em dois grupos, "Parcelados" e "Avulsos", cada um com quantidade e subtotal; o total da
  fatura continua no título do bloco.
- **Rationale**: pedido e respostas do dono em 2026-12-28: a seção alongava a Visão geral no celular, e
  parcela e compra avulsa vinham misturadas na fatura.
- **Alternatives**: manter a barra por categoria e só cortar em cinco (continua com duas linhas por
  categoria); todas numa linha compacta (a rolagem só cai pela metade); dois blocos de cartão separados
  (o total da fatura deixa de aparecer num lugar só); um seletor "Todos, Parcelados, Avulsos" (mostra um
  tipo por vez e esconde o subtotal do outro).
- **Trade-offs**: no celular a comparação entre categorias é pela faixa e pelo número, sem a barra de
  cada uma. A faixa é a primeira cor de categoria sem o nome no mesmo elemento; quem a explica é a linha
  logo abaixo, com a placa da mesma cor (`docs/design.md`, "Cor por categoria"). A lista do Cartão ganha
  uma linha de título por grupo, de até 32 px no celular: com os dois grupos, numa tela de 360 px, o
  primeiro lançamento de descrição comprida e vencido termina cerca de 20 px depois dos primeiros 640 px
  (ressalva ao CEL-02 AC 11 em `lancamentos-no-celular/spec.md`). Com um tipo só no bloco não há
  título. "Gastos do Mês" não foi agrupado, mesmo quando tem parcela. No celular o nome de categoria
  que não cabe ao lado do valor é cortado com reticências.
- **Scope**: `src/components/grafico-categorias.tsx`, `src/components/categorias-que-abrem.tsx`,
  `src/application/mes/maiores-categorias.ts`, `src/application/mes/grupos-do-cartao.ts`,
  `src/components/tabela-lancamentos.tsx`.

### AD-034
- **Decision**: Mudar o valor de um fixo, por "Mudar valor" ou por "Editar", pergunta se ele vale só no
  mês aberto ou daqui em diante, sem opção marcada. "Só em {mês}" grava na ocorrência; "Daqui em diante"
  registra a vigência e, quando ela começa no mês aberto, grava também na ocorrência paga ou já acertada.
- **Rationale**: pedido do dono em 2026-12-28. "Mudar valor" valia sempre dali em diante, e o acerto de
  um mês só ficava noutro botão.
- **Alternatives**: deixar "Só em {mês}" marcado (o reajuste sumiria no mês seguinte sem aviso); perguntar
  numa janela depois de "Registrar" (um passo a mais, longe do valor digitado).
- **Trade-offs**: um toque a mais em toda mudança de valor. "Daqui em diante" num mês protegido são duas
  gravações, sem transação entre elas; repetir o registro completa a que faltou. Substitui em parte
  FIXCOL-05 AC 1 e EDF-03 AC 1: "Vale a partir de" só aparece com "Daqui em diante".
- **Scope**: `src/components/alcance-do-valor.tsx`, `ciclo-do-fixo.tsx`, `form-recorrencia.tsx`,
  `painel-do-fixo.tsx`.

### AD-035
- **Decision**: "Parcelados" e "Avulsos", no bloco do Cartão, recolhem cada um pelo título, com a mesma
  seta dos blocos e a escolha guardada no mesmo cookie. O grupo fechado mantém título e subtotal.
- **Rationale**: pedido do dono em 2026-12-28: com muitas parcelas, chegar às compras avulsas exigia
  rolar por todas. A escolha anterior era recolher só o bloco inteiro (fora do escopo de AD-033).
- **Alternatives**: mostrar só as primeiras linhas e um "Ver mais" (a lista tem ordem escolhida pela
  pessoa, e o corte esconderia linhas sem relação com ela).
- **Trade-offs**: as linhas do grupo fechado saem da página, em vez de ficarem escondidas como as do
  bloco, porque o título precisa estar no mesmo grupo de linhas da tabela; um valor digitado e não salvo
  se perde ao fechar o grupo.
- **Scope**: `src/components/grupo-recolhivel.tsx`, `use-recolhido.ts`, `tabela-lancamentos.tsx`,
  `src/lib/blocos-recolhidos.ts`.

### AD-036
- **Decision**: O que abre e fecha na página se move por um só gancho, `useAbertura`, com a Web
  Animations API: altura, recorte e deslocamento medidos na hora, 260 ms, na curva da troca de mês. O que
  só aparece (menu "⋯", chips do "+N") usa a animação CSS `surgir`, de 180 ms.
- **Rationale**: pedido do dono em 2026-12-28. O CSS ainda não anima até a altura do conteúdo no Safari do
  iPhone, e linha de tabela não aceita altura animada.
- **Alternatives**: a biblioteca Motion, já usada na troca de mês (tornaria cliente a tabela, que é do
  servidor); View Transitions (congela a página durante a transição).
- **Trade-offs**: a altura anima, e não só `transform` e `opacity`, porque a página precisa encolher junto
  com a rolagem. Ao fechar, o conteúdo sai da tela 260 ms depois do toque. A tabela de Lançamentos passou a
  ter bordas separadas, para elas andarem com as linhas.
- **Scope**: `src/components/use-abertura.ts`, `bloco-recolhivel.tsx`, `grupo-recolhivel.tsx`,
  `categorias-que-abrem.tsx`, `chips-de-categoria.tsx`, `menu-da-linha.tsx`, `src/app/globals.css`.

## Handoff

- **`animar-aberturas`** (AD-036): ANI-01 e ANI-02 implementados e conferidos pelo autor na branch
  `feat/animar-aberturas`. Falta o push, com autorização, e ver o movimento num iPhone de verdade.
- **`recolher-grupos-do-cartao`** (AD-035): RGC-01 implementado e conferido pelo autor na branch
  `feat/recolher-grupos-do-cartao`; na `main` em `fdd67d6`.
- **Feature**: `alcance-do-valor-fixo` (AD-034). Branch `feat/alcance-do-valor-fixo`, worktree
  `.worktrees/alcance-do-valor-fixo`, a partir da `main` em `d326457`, que tem a fatia
  `categorias-e-cartao` (AD-033).
- **Completed**: AVF-01 e AVF-02 verificados (`validation.md`, rodada 3). Sem migration nova. `39fc1d1`
  está em produção; o CI dele falhou num teste de navegador não identificado.
- **In-progress**: nada.
- **Next step**: push da correção de "Editar", com autorização do dono, e conferir CI e Vercel.
  Depois, a edição do fixo: salvar com a tela aberta há tempo desfaz o que a outra pessoa mudou, e fixo
  com meio arquivado não se edita (premissas de `editar-lancamentos/spec.md`).
- **`categorias-e-cartao`**: a rodada 3 reprovou só por dois testes de navegador (G8 e G9 do
  `validation.md`), com o app certo nos 24 critérios. A correção que o Verifier sugeriu está aplicada em
  `e2e/categorias-e-cartao.spec.ts`; falta uma verificação para marcar CCG-01 e CCG-02 como Verified.
- **Observações de verificações anteriores**: as actions de `pagamentos.ts` não validam o payload com
  Zod (`fixos-em-todo-mes/validation.md`, O7).
- **Lacuna baixa**: no celular, fechar o painel aberto pela barra compacta antes de a lista responder
  perde o foco do teclado se o filtro encurtar a lista (`lancamentos-no-celular/validation.md`, R1).
- **Em aberto com o dono**: as decisões marcadas "n" nas tabelas de premissas de
  `alcance-do-valor-fixo/spec.md`, `categorias-e-cartao/spec.md` e `fixos-em-todo-mes/spec.md` (entre elas, a previsão depois do
  acerto só no painel, e a contagem de "Saídas fixas" que pode diferir em um do resumo de Lançamentos);
  se um bloco recolhido deve abrir quando a busca acha algo nele (hoje continua recolhido); se os nomes
  dos cartões cabem na coluna, com cerca de 10 letras entre 1.280 e 1.640 px
  (`ordenar-lancamentos/validation.md`, R2).
- **Blockers**: nenhum.
- **Uncommitted files**: só `next-env.d.ts`, que o `next dev` regrava.
- **Observação**: rodar e2e e integração com `DATABASE_URL_TEST` próprio quando outra sessão estiver
  usando o `mybilling_test`. `lessons.py list` e `add` apagam lições antigas: não rodar sem checar o diff.
- **Contexto completo de retomada**: `.specs/HANDOFF.md`.
