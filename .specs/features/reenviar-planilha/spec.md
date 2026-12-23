# Reenviar a planilha de um mês já importado: Specification

> Pedido do dono em 2026-12-23: subir de novo a planilha de um mês já importado, com os gastos
> atualizados, mesmo que o app espere um mês mais à frente. Revê IMP-02 AC 5 de `importar-planilha`
> e o não-objetivo "desfazer uma importação gravada", que mandava recomeçar do zero.

## Problem Statement

A importação só aceita o mês seguinte ao último importado. Quem importou os meses à frente como
previsão não consegue atualizar um deles quando os gastos de verdade aparecem: a planilha é recusada
com `IMPORTACAO_FORA_DE_ORDEM`. A única saída hoje é limpar o banco e reimportar tudo, o que apaga as
marcas de pago e os lançamentos feitos à mão.

## Goals

- [ ] Reenviar a planilha de qualquer mês já importado, sem limpar o banco
- [ ] Depois do reenvio, o que veio de planilha naquele mês ficar igual à planilha nova, sem duplicar
- [ ] Nenhuma marca de pago e nenhum lançamento feito à mão se perder
- [ ] Tudo o que vai mudar ou sair aparecer na conferência antes de gravar

## Out of Scope

| Feature | Reason |
| --- | --- |
| Pular meses (importar abril com março esperado) | O reconhecimento depende do mês anterior; a ordem continua valendo para mês novo |
| Reenviar mês anterior ao primeiro importado | Nunca foi importado: não é reenvio |
| Escolher linha a linha o que aceitar na conferência | A correção é na planilha, como hoje |
| Trocar a categoria do que já existe pela da planilha | A categoria pode ter sido corrigida no Jano; a da planilha só vale para linha nova |
| Rever decisões lembradas (meio de um "Tipo", entrada fixa ou avulsa) | Continua como em `importar-planilha` |
| Desfazer um reenvio | Reenviar a versão anterior da planilha tem o mesmo efeito prático |

---

## Assumptions & Open Questions

**M** é o mês reenviado. **Último** é o maior mês já importado.

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --- | --- | --- | --- |
| Mês dos gastos de dezembro pagos em janeiro | Janeiro, o mês do pagamento; o mês continua sendo escolhido no passo 1 | Resposta do dono | y |
| O que veio de planilha e não está na nova | Sai, depois de aparecer na conferência; o que está pago fica e é apontado | Resposta do dono | y |
| Gasto fixo com valor diferente | Vale só em M | Resposta do dono: os meses seguintes já vieram de planilha mais recente | y |
| Lançamento feito à mão | Nunca sai; avulso de mesmo nome, meio e valor de uma linha é avisado e não duplica | Resposta do dono | y |
| Reenvio do **último** mês importado | Fixo novo, alterado ou retirado vale de M em diante, como na importação comum | A razão da resposta sobre fixos não se aplica: nenhum mês seguinte veio de planilha | y |
| Fixo novo em M, com mês seguinte já importado | Entra só em M | Mesma regra do valor: os meses seguintes ficam como estão | y |
| Fixo retirado de M, com mês seguinte já importado | Sai só de M | Idem | y |
| Compra parcelada nova em M | Entra com a parcela de M e todas as seguintes | A parcela 1/10 em janeiro implica 2/10 em fevereiro, mesmo que a planilha de fevereiro tenha sido feita antes da compra | y |
| Compra nova em M cuja parcela seguinte já existe em M + 1 | A parcela de M se junta à compra existente | Criar outra duplicaria todas as parcelas seguintes | y |
| Compra parcelada retirada de M | Saem a parcela de M e as seguintes não pagas | Uma compra não pula parcela. Tirar só a de M deixaria o resto duplicado quando a linha foi apenas renomeada | y |
| Compra com valor diferente em M | Muda só a parcela de M | Preserva o valor que a planilha de cada mês seguinte trouxe | y |
| Valor diferente em algo já pago | O valor muda e a marca de pago fica | O dono quer o mês igual à planilha; a conferência mostra o antes e o depois | y |
| Fixo ou compra feito à mão com o mesmo nome e meio de uma linha | É a mesma coisa: recebe o valor da linha em M | É a regra atual de reconhecimento (IMP-07 AC 1, 2 e 7) | y |
| Origem dos fixos já gravados | Marcado como vindo de planilha se vence no dia 1 e começa num mês importado; os outros contam como feitos à mão | O banco não guardou a origem dos fixos. Na dúvida, contar como feito à mão só faz o fixo ficar | y |
| Origem das compras já gravadas | Vinda de planilha se `criado_em` é igual ao `importada_em` de uma importação | As duas colunas recebem o instante da mesma transação, então a igualdade é exata | y |
| Linha da planilha nova que não pôde ser lida | O item correspondente fica como está (REEN-05 AC 5) | Uma célula vazia não pode apagar um gasto; padrão do autor, criado na rodada 1 da verificação | n |

**Open questions:** none. As decisões do autor foram aprovadas pelo dono em 2026-12-23, menos a última
linha, posterior à aprovação e comunicada na entrega.

### Cobertura das dimensões de requisito implícito

| Dimensão | Onde resolve |
| --- | --- |
| Validação e limites de entrada | REEN-01; o arquivo segue IMP-01 sem mudança |
| Falha e falha parcial | REEN-06 AC 1 |
| Idempotência, retentativa, duplicata | REEN-06 AC 2; REEN-04 AC 1 a 3 |
| Autorização e limite de taxa | Igual a IMP-06 AC 4; limite de taxa N/A porque o app é privado (AD-007) |
| Concorrência e ordenação | REEN-06 AC 3 |
| Ciclo de vida do dado | REEN-02 AC 4 e 5, REEN-03 AC 5, REEN-04 AC 5: retirada é cancelamento lógico, exceto o encerramento de fixo, que já existe |
| Observabilidade | Igual a IMP-06 AC 5 |
| Falha de dependência externa | N/A porque nenhum serviço externo é chamado |
| Integridade de transição de estado | REEN-01 AC 2 a 4; REEN-05 |

---

## User Stories

### P1: Escolher um mês já importado ⭐ MVP — REEN-01

**User Story**: Como quem mantém a planilha, quero escolher um mês que já importei, para atualizá-lo
sem esperar o próximo.

**Why P1**: É o bloqueio que motivou o pedido.

**Acceptance Criteria**

1. WHEN já existe importação registrada THEN o passo 1 SHALL exibir, junto de "Próximo mês
   esperado: <mês>", o texto "Você também pode reenviar um mês já importado."
2. WHEN o mês escolhido já foi importado THEN o passo 1 SHALL exibir "<mês> já foi importado. O
   reenvio atualiza o mês com esta planilha." e SHALL permitir continuar
3. WHEN a competência recebida pelo servidor já foi importada THEN o sistema SHALL tratá-la como
   reenvio, sem devolver `IMPORTACAO_FORA_DE_ORDEM`
4. IF a competência não foi importada e não é a seguinte ao último THEN o sistema SHALL recusar com
   `IMPORTACAO_FORA_DE_ORDEM`, informando a competência esperada e que um mês já importado pode ser
   reenviado, sem gravar nada

**Independent Test**: com outubro e novembro importados, outubro é aceito, dezembro segue como
importação comum, e setembro e janeiro são recusados.

---

### P1: Atualizar fixos e entradas fixas ⭐ MVP — REEN-02

**User Story**: Como quem reenvia, quero que os fixos do mês fiquem como na planilha nova sem mexer
nos meses que já importei depois.

**Why P1**: Fixos se repetem em todo mês, e um erro aqui se espalha.

**Acceptance Criteria**

1. WHEN uma linha de Fixos tem nome normalizado e meio iguais aos de uma recorrência de despesa que
   vale em M, ou uma entrada fixa tem nome igual ao de uma recorrência de receita que vale em M,
   inclusive a iniciada em M, THEN o sistema SHALL reconhecê-la e SHALL não criar outra
2. WHILE existe mês importado depois de M, WHEN o valor da linha reconhecida difere do valor da
   ocorrência de M THEN o sistema SHALL gravar o valor da linha só na ocorrência de M, sem criar
   vigência nem alterar ocorrência de outro mês
3. WHILE existe mês importado depois de M, WHEN uma linha não é reconhecida THEN o sistema SHALL
   criar uma recorrência com início e fim em M
4. WHILE existe mês importado depois de M, WHEN uma recorrência vinda de planilha que vale em M não é
   reconhecida por nenhuma linha e sua ocorrência de M não está paga THEN o sistema SHALL cancelar só
   essa ocorrência, que SHALL não ser recriada quando o mês for aberto
5. WHILE M é o último mês importado, WHEN uma linha é alterada, nova ou deixa de existir THEN o
   sistema SHALL aplicar de M em diante, respectivamente, nova vigência, recorrência sem fim ou
   encerramento
6. WHEN a linha de um fixo cuja ocorrência de M foi cancelada por um reenvio volta à planilha THEN o
   sistema SHALL reativar a ocorrência com o valor da linha, salvo se um homônimo do mês a receber antes
   (ver Edge Cases)
7. WHEN uma linha reconhecida tem valor ilegível THEN o sistema SHALL manter o valor da ocorrência e
   listar a linha como não lida

**Independent Test**: reenviar outubro com um fixo alterado, um novo e um a menos, com novembro já
importado: outubro reflete os três, e cada fixo de novembro continua com o mesmo valor.

---

### P1: Atualizar compras parceladas ⭐ MVP — REEN-03

**User Story**: Como quem reenvia, quero que as compras novas do cartão entrem com as parcelas
seguintes e que as existentes não se dupliquem.

**Why P1**: As compras de dezembro que caem em janeiro são o caso do pedido.

**Acceptance Criteria**

1. WHEN uma linha `n/t` tem nome normalizado, meio e `t` iguais aos de uma compra com a parcela `n`
   em M THEN o sistema SHALL reconhecê-la, qualquer que seja a diferença de valor; entre várias,
   SHALL escolher a de valor mais próximo, cada compra por uma linha só
2. WHEN o valor da linha reconhecida difere do da parcela `n` THEN o sistema SHALL alterar só a
   parcela `n` e SHALL regravar o total da compra como amortizado mais a soma das parcelas
3. WHEN uma linha não é reconhecida THEN o sistema SHALL criar a compra com as parcelas de `n` a `t`
4. WHEN uma linha não reconhecida tem nome, meio e `t` iguais aos de uma compra que começa na parcela
   `n + 1` em M + 1, com valor a até 100 centavos, THEN o sistema SHALL acrescentar a parcela `n` a
   essa compra em vez de criar outra
5. WHEN uma compra vinda de planilha com parcela não paga em M não é reconhecida por nenhuma linha
   THEN o sistema SHALL cancelar a parcela de M e as seguintes não pagas
6. IF qualquer escrita deixar amortizado mais parcelas diferente do total da compra THEN o sistema
   SHALL desfazer o reenvio inteiro

**Independent Test**: reenviar outubro com uma compra `1/3` a mais cria as parcelas de outubro,
novembro e dezembro; reenviar o mesmo arquivo de novo não cria nenhuma.

---

### P1: Atualizar gastos do mês e entradas avulsas ⭐ MVP — REEN-04

**User Story**: Como quem reenvia, quero que só a diferença entre no mês, mesmo que eu tenha lançado
parte dela à mão no Jano.

**Why P1**: É onde a duplicação seria mais provável e mais difícil de perceber.

**Acceptance Criteria**

1. WHEN uma linha tem natureza, nome normalizado, meio e valor iguais aos de um avulso vindo de
   planilha em M THEN o sistema SHALL reconhecê-la e não alterar o avulso
2. WHEN uma linha ainda não reconhecida tem natureza, nome normalizado, meio e valor iguais aos de um
   avulso feito à mão em M THEN o sistema SHALL não criar outro e SHALL marcá-la como "já lançado à
   mão"
3. WHEN uma linha ainda não reconhecida tem natureza, nome normalizado e meio iguais aos de um avulso
   vindo de planilha com outro valor THEN o sistema SHALL gravar o valor da linha nesse avulso
4. WHEN uma linha não é reconhecida por nenhuma das regras anteriores THEN o sistema SHALL criar um
   avulso em M, com origem de planilha
5. WHEN um avulso vindo de planilha, não pago, não é reconhecido por nenhuma linha THEN o sistema
   SHALL cancelá-lo
6. The sistema SHALL reconhecer cada avulso por no máximo uma linha, de modo que duas linhas iguais
   correspondam a dois avulsos

**Independent Test**: com dois gastos iguais na planilha e um deles também lançado à mão, o reenvio
do mesmo arquivo mantém três avulsos e não cria nenhum.

---

### P1: Proteger o que está pago e o que foi feito à mão ⭐ MVP — REEN-05

**User Story**: Como quem usa o Jano no dia a dia, quero que o reenvio não desfaça o que registrei.

**Why P1**: Sem isso, reenviar é pior do que não poder reenviar.

**Acceptance Criteria**

1. IF um item vindo de planilha está pago em M e não aparece na planilha nova THEN o sistema SHALL
   mantê-lo sem alteração, inclusive as parcelas seguintes no caso de uma compra
2. IF um fixo, compra ou avulso feito à mão não aparece na planilha nova THEN o sistema SHALL
   mantê-lo sem alteração
3. WHEN um item pago recebe valor novo THEN o sistema SHALL preservar a data de pagamento
4. The sistema SHALL não alterar nenhum lançamento de competência anterior a M
5. IF um item vindo de planilha não é reconhecido, mas a planilha nova tem uma linha **não lida** no
   mesmo bloco, com o mesmo nome normalizado e o mesmo meio (ou "Tipo" sem meio conhecido), THEN o
   sistema SHALL mantê-lo sem alteração (acrescentado na rodada 1 da verificação)

**Independent Test**: marcar um gasto como pago, lançar outro à mão e reenviar uma planilha sem os
dois: ambos continuam no mês.

---

### P1: Gravar o reenvio com segurança ⭐ MVP — REEN-06

**User Story**: Como quem reenvia, quero que o reenvio entre inteiro ou não entre, e que repetir não
estrague nada.

**Why P1**: O mês já tem dados reais.

**Acceptance Criteria**

1. IF qualquer escrita do reenvio falhar THEN o sistema SHALL desfazer todas, deixando o mês como
   estava
2. WHEN o mesmo arquivo é reenviado sem mudança no banco THEN o sistema SHALL criar, alterar e
   retirar zero itens
3. WHEN dois reenvios do mesmo mês chegam ao mesmo tempo THEN o sistema SHALL executar um depois do
   outro, e o segundo SHALL ver o que o primeiro gravou
4. WHEN o reenvio termina THEN o próximo mês esperado SHALL continuar sendo o seguinte ao último
5. WHEN o reenvio termina THEN o sistema SHALL mostrar os meses afetados atualizados sem recarga
   manual

**Independent Test**: reenviar o mesmo arquivo duas vezes ao mesmo tempo deixa as contagens do mês
iguais às de um reenvio só.

---

### P1: Conferir o que muda antes de gravar ⭐ MVP — REEN-07

**User Story**: Como quem reenvia, quero ver o que entra, muda, sai e fica, para confirmar sabendo.

**Why P1**: O dono pediu para ver antes o que sai.

**Acceptance Criteria**

1. WHEN a conferência é de um reenvio THEN o sistema SHALL intitulá-la "Atualização de <mês>" e
   manter a comparação com os totais da planilha e a confirmação de divergência
2. WHEN um bloco é aberto THEN cada linha SHALL trazer seu destino: "novo", "novo, só em <mês>",
   "sem mudança", "valor novo: <antes> → <depois>", "valor novo a partir de <mês>: <antes> →
   <depois>", "compra nova", "junta-se à compra que já está em <mês seguinte>" ou "já lançado à mão"
3. WHEN há itens que saem THEN o sistema SHALL listá-los na seção "Sai de <mês>", com nome e valor, e
   nas compras com a quantidade de parcelas e o último mês atingido
4. WHEN há itens fora da planilha que ficam THEN o sistema SHALL listá-los na seção "Fica, mesmo fora
   da planilha", com nome, valor e o motivo "já pago", "feito à mão" ou "linha não
   lida na planilha"
5. WHEN há algo a gravar THEN o botão SHALL dizer "Atualizar <mês>"
6. IF nada muda THEN o sistema SHALL exibir "Nada mudou em <mês>." e manter o botão desabilitado
7. WHEN o reenvio termina THEN o resultado SHALL dizer "<mês> atualizado", com as quantidades de
   criados, alterados e retirados

**Independent Test**: em e2e, importar outubro e novembro, reenviar outubro alterado, ver as quatro
situações na conferência, gravar e encontrar outubro atualizado e novembro igual.

---

## Edge Cases

- IF o banco tem lançamentos e nenhuma importação registrada THEN o sistema SHALL continuar recusando
  com `IMPORTACAO_BANCO_NAO_VAZIO`
- WHEN a ocorrência de um fixo em M ainda não foi materializada THEN o reenvio SHALL produzir o mesmo
  resultado que produziria com ela materializada
- WHEN a aba nova tem "Tipo" ou entrada desconhecidos THEN o passo "O que precisa de você" SHALL
  aparecer como na importação comum
- WHEN há fixos de mesmo nome e meio THEN o sistema SHALL parear primeiro os que estão no mês e só
  depois os que um reenvio tirou, e em cada grupo os de valor igual antes dos demais
- WHEN um reenvio renomeia ou corrige uma compra cuja parcela de M não está paga e alguma seguinte
  está THEN a parcela paga fica na compra antiga e a nova nasce inteira: aquele mês fica com as duas
  (limitação conhecida; é a soma de REEN-03 AC 3 e AC 5). A saída é
  desmarcar o pagamento da antiga, excluí-la e marcar a nova como paga
- WHEN a linha já está no mês e a categoria dela foi renomeada ou arquivada no Jano THEN o reenvio
  SHALL não recriá-la nem reativá-la; só item novo cria ou reativa categoria
- WHEN o arquivo tem linhas em outra ordem e o mesmo conteúdo THEN o reenvio SHALL não alterar nada

---

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| --- | --- | --- | --- |
| REEN-01 | P1: Escolher um mês já importado | T1 a T8, F1 a F7 | Verified |
| REEN-02 | P1: Fixos e entradas fixas | T1 a T8, F1 a F7 | Verified |
| REEN-03 | P1: Compras parceladas | T1 a T8, F1 a F7 | Verified |
| REEN-04 | P1: Gastos do mês e entradas avulsas | T1 a T8, F1 a F7 | Verified |
| REEN-05 | P1: Pago e feito à mão | T1 a T8, F1 a F7 | Verified |
| REEN-06 | P1: Gravar com segurança | T1 a T8, F1 a F7 | Verified |
| REEN-07 | P1: Conferir antes de gravar | T1 a T8, F1 a F7 | Verified |

**Coverage:** 7 total, 7 mapped to tasks, 0 unmapped.

---

## Success Criteria

- [ ] O dono reenvia a planilha de janeiro de 2027 com fevereiro já importado, sem limpar o banco
- [ ] Reenviar o mesmo arquivo duas vezes deixa o mês igual
- [ ] Os fixos de fevereiro têm o mesmo valor antes e depois do reenvio de janeiro
