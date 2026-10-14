# Painel Executivo Interior Lagos — instruções para a Claude

Leia este arquivo inteiro antes de mexer em qualquer coisa. Ele vale para
qualquer conta ou sessão que abrir este repositório. Converse com o usuário
sempre em **português do Brasil**, de forma direta.

Os outros documentos, por ordem de importância:
- `PROMPT_PARA_CONTINUAR.md`: regras de negócio permanentes.
- `README.md`: regras de leitura das planilhas e o porquê de cada cálculo.
- `ARQUITETURA.md`: visão geral para quem não é da área técnica.
- `HANDOFF.md` e `COMO_ATUALIZAR.md`: **históricos e desatualizados** no que
  diz respeito a branch e publicação (veja "Publicação" abaixo).

## O que é

É um dashboard em Next.js (export estático) que lê as planilhas `.xlsx` e
`.csv` direto da pasta do OneDrive do usuário, no próprio navegador (File
System Access API, só funciona no Chrome e no Edge). Nenhum dado de planilha
sai da máquina. O site fica hospedado na Cloudflare Workers.

- **Lógica e telas**: quase tudo está em `app/dashboard-client.tsx` (arquivo
  grande, com parsing, cálculos e UI).
- **PDF**: é um HTML montado em `lib/summary-report.ts`
  (`buildSummaryReportHtml`), mostrado numa prévia por
  `lib/print-dashboard.ts`, em A4 retrato. Todo texto vindo das planilhas
  passa por `escapeHtml`. **O PDF é um resumo curto para a diretoria** (pedido do usuário,
  09/10/2026: "somente o principal de forma que meu Diretor entenda e não perca tempo com
  informações sem serventia para ele; esse detalhamento eu que tenho que ver no painel,
  já que sou o analista"): sem gráficos e **sem as matrizes "por dia"** (elas existem só no
  painel, `DailyGoalMatrix`, com o modelo de `lib/daily-matrix.ts`). Veja "PDF" abaixo.
- **Árvore das vendas: retirada por enquanto** (pedido do usuário, 05/10/2026: "vamos
  retirar por enquanto a árvore das vendas e deixar somente as de implantações; depois,
  vamos nos estruturar melhor e fazer a árvore dos faturáveis da forma correta"). A aba
  "Árvore" não tem a das vendas (tem a das implantações e a dos termos), sem "N de vendas"
  nas folhas. **Não recrie a das
  vendas sem o usuário pedir.** O que se aprendeu, para quando for refeita: a venda do
  **Comercial sai com matrícula provisória (926…)** e a implantação sai com a definitiva,
  então as duas **não se cruzam** (em set/26, 126 das 203 vendas do Comercial eram
  provisórias; protocolo e "OS de Origem" também não ligam); a **faturável vem do
  Forms/Field com matrícula real** e cruza com a implantação do mês pela matrícula; o
  Serviço Avulso só diz se já foi cobrado, não é chave de ligação nem regra de Social; e
  **prévia feita com a planilha exportada não é a tela do usuário** (os números diferem:
  o Social vem do Consulta Cliente, que a planilha não traz). A tentativa só das
  faturáveis ficou no PR #95 (fechado, não mesclado, `claude/beautiful-wozniak-pbzwxd`).
- **Aba "Vendas e Implantação"** (pedido do usuário, 09/10/2026, sobre os prints de out/26):
  - **Mini árvore das implantações** no lugar dos três cards "Implantações", "Implantação Serviços"
    e "Implantação VCG": **IMPLANTAÇÕES TOTAL → Serviços e VCG → Faturadas, Social, Backlog de
    faturamento e Sem cadastro** (as quatro folhas sempre, mesmo em zero). É a mesma árvore da aba
    Árvore, só com os rótulos dos cards (`buildImplantationSummaryTree`, `lib/implantation-tree.ts`;
    desenha com `TreeView`), então os números são os dos cards. Os cards Faturadas, Social, Backlog e
    Clientes sem cadastro (com Excel) continuam logo abaixo.
  - **Árvore do faturamento**, uma por frente, no lugar dos dois cards Serviços e VCG de "Situação das
    implantações finalizadas": **Total faturada Serviços 17 (R$ 21.855,66) → Neste mês 12 → Valor
    R$ 17.262,72 / Meses anteriores 5 → Valor R$ 4.592,94** (`lib/billing-tree.ts` monta,
    `components/billing-tree.tsx` desenha). **Só faturamento**: Social, Backlog e Sem cadastro foram
    para a mini árvore, e as notas "em parcelas de 48x" e "N parcela(s)" saíram da tela (seguem no
    Excel). Num mês, neste mês + meses anteriores = total, em quantidade e em valor, e a árvore
    diz quando não fecha; em "todos os meses" a soma não vale (os rótulos viram "No mês da própria
    cobrança" e "Em mês anterior ao da cobrança").
  - O cabeçalho mostra **data e hora** da última atualização ("Atualizado em 09/10/2026 às 11:17" e
    "Última atualização compartilhada em …", `dateTimeLabel`), não só a hora.
  - Em **Vendas por dia** a segunda linha chama **VCG**, não "Faturável" (o PDF lê o mesmo modelo,
    `dailyCharts.sales`; o bloco Resultado e o resumo seguem "Faturável (VCG)").
- **Aba "Árvore"** (o nome é só esse: ela tem a das implantações e a dos termos; pedido do
  usuário em 06/10/2026): a árvore das implantações é LNA → Serviços/VCG → situações, com os
  números reais do painel (`lib/implantation-tree.ts` monta, e
  `components/implantation-tree.tsx` desenha). **Só o desenho do usuário**: nomes
  e números, sem percentuais e **sem "Com serviço adicional"** — essas
  implantações já vêm contadas no Backlog (Serviços) e em Clientes sem cadastro
  (VCG) por `countImplantationSituations`, a mesma conta dos cards (a árvore **tem
  de bater com os cards**). Não há "Social faturado": a Social que faturou conta só
  em Social. Cada número tem um **"+"** que abre a contagem por cidade (a soma das
  cidades dá o número). Ao mudar uma situação das implantações, mude a árvore junto.
- **Árvore dos termos** (aba "Árvore", logo abaixo da das implantações; pedido do usuário,
  06/10/2026): **no mesmo desenho da das implantações** (o componente é o mesmo,
  `TreeView`, em `components/implantation-tree.tsx`; `components/term-tree.tsx` só troca
  nome, texto e prefixo dos ids, para as duas árvores não repetirem id na página).
  TERMOS (os Termos aplicados) → Serviços e VCG (a frente pela equipe, `termFrontForTeam`)
  → Faturado, Aguardando no prazo, Aguardando vencido, Sem Status, Cancelado e Isento, com
  o "+" por cidade em cada número (termo sem cidade entra como "Sem cidade", para a soma
  das cidades dar o número). `lib/term-tree.ts` monta e **só reúne as MESMAS listas dos
  cards da aba Termos** (`termDashboardNegotiated`, `termDashboardWaitingOnTime`, …), então
  a árvore tem de bater com eles; a ordem é a da aba: Faturado > Cancelado > Isento > prazo.
  A aba Conferências tem a linha "Árvore dos termos". Se mudar uma situação dos termos,
  mude a árvore junto.
- **Árvores do faturamento dos termos** (aba Termos, painel "Faturamento dos termos"; pedido do
  usuário, 09/10/2026, com o print da aba: "Vamos colocar o faturamento de termos em formato de
  árvore também"): os **dois cards** viraram duas árvores, no mesmo desenho da árvore do faturamento
  das implantações (`BillingTreeCard`, em `components/billing-tree.tsx`; `lib/term-billing-tree.ts`
  monta e `components/term-billing-tree.tsx` desenha). (1) **Aplicados no período e já faturados**
  (verde; fixa o mês de APLICAÇÃO): 2 · R$ 7.143,64 → **Mesmo mês** 2 e **Outro mês** 0 (e "Sem data de
  negociação registrada" só quando existe); só o total tem valor. (2) **Faturamento ocorrido no
  período** (azul; fixa o mês de FATURAMENTO): 48 · R$ 56.597,39 → **Aplicados no próprio mês** 2 →
  Valor R$ 7.143,64 e **Aplicados em meses anteriores** 46 → Valor R$ 49.453,75 (e "Sem data de
  aplicação localizada" só quando existe). As partes somam o total, em quantidade e, no segundo, em
  valor ao centavo; a árvore diz quando não fecha e a aba Conferências tem as linhas "Termos aplicados e
  já faturados: mesmo mês + outro mês + sem data" e "Valor do faturamento de termos no período". **Os
  números são os mesmos dos cards** (só reunidos; o valor do "próprio mês" e o do "sem data" são
  somados na mesma passada do valor dos "meses anteriores"). As legendas que dizem qual eixo cada uma
  fixa, a linha de origem ("O.S. com negociação registrada na pasta Faturamento Termos") e a linha "No
  ciclo 21 a 20" continuam. Se mudar uma parte do faturamento dos termos, mude as duas árvores juntas.
- **Copiar/Baixar Resumo** (texto do WhatsApp): a versão em texto do PDF, em
  `lib/summary-text.ts`. Lê os mesmos dados do PDF (`summaryReportData()`), com os
  mesmos blocos na mesma ordem, e usa os mesmos formatadores e a mesma conta da
  meta (`lib/summary-format.ts`). Ao mudar um bloco do PDF, mude o do texto. **É curto, como
  o PDF** (cerca de 30 linhas; eram cerca de 50): veja "PDF" abaixo para o que fica e o que saiu.
- **Serviços × VCG dos termos**: pela **equipe** (prefixo do `Recurso`), nunca
  pelo código do serviço (`termFrontForTeam`, em `lib/service-fronts.ts`). O
  código 110013/210013/310013 só decide se a linha é um termo. Por isso o card
  VCG e a linha "VCG Rio Bonito" da tabela por frente são o mesmo número.
- **Frente de serviço dos termos**: `lib/service-fronts.ts`, a mesma tabela
  Nomenclatura → Frente do repositório `analistafjp-design/pos-corte`
  (prefixo do `Recurso`, o mais longo vence). Equipe sem prefixo fica em
  "Não mapeada".
- **Gráficos do painel**: Recharts (os "por dia" viraram matriz).
- **Cards sem legenda e sem "Vendas por origem"** (pedido do usuário, 07/10/2026): os
  cards de Vendas (Total de vendas, Venda comercial, Base Faturável, Venda Outros
  Canais), de Implantação (Implantações, Serviços, VCG, Faturadas) e de Termos (Termos
  aplicados, Serviços, VCG) **não têm a legenda abaixo do número** (`note` do `KpiCard`
  é opcional), e o gráfico "Vendas por origem" saiu. **Não recoloque** sem o usuário
  pedir; as legendas dos outros cards (Social, Backlog…) ficam como estavam.
- **Termos: a tabela "mês de aplicação × faturamento" na tela é só a do ciclo 21 a 20**
  (aba Termos, `TermBillingMatrixPanel`). A do **mês inteiro** (dia 1 ao último dia; pedido do
  usuário, 07/10/2026) **saiu da tela em 14/10/2026** ("Pode retirar esse visual do painel"):
  **não recoloque** sem o usuário pedir. Só o visual saiu: a conta (`termMonthColumns`,
  `termMonthRows`, `termMonthColumnTotals`, com as colunas de situação e os totais do ciclo,
  `termCycleTotals`) e as duas abas do Excel seguem (`Matriz_Termos_21a20` e
  `Matriz_Termos_MesInteiro`).
- **SheetJS**: vendorizado em `public/vendor/xlsx.full.min.js`.

## Siglas e nomes

- **VCG = "Vem Com A Gente"**: um **projeto de varredura da Águas do Rio que visa levar saneamento
  básico à população do estado do Rio de Janeiro** (definição do usuário, 09/10/2026: "Para que
  fique gravado aí"). No painel, "VCG" é a frente de implantação desse projeto (a equipe que implanta é a
  `RIOVCGEXTIN`, veja "Quem implanta pelo VCG"), ao lado de "Serviços", que é a implantação de ligação
  de água comum (no Faturamento Implantação, `VEM COM A GENTE` = VCG e `IMPLANTAÇÃO DE LIGAÇÃO ÁGUA` =
  Serviços). A cobrança da VCG é parcelada (em 48x). **Nunca descreva a VCG de outro jeito**; em
  texto para quem não conhece a sigla (relatórios, explicações, documentos), escreva "Vem Com A Gente (VCG)".

## Regras permanentes do usuário

1. **Metas só vêm do `Metas.xlsx`** (pasta `Metas/`). Nunca deixe uma meta
   fixa no código.
2. **Preserve o que já foi validado.** Não mude cálculo, aba, filtro ou
   exportação além do que foi pedido.
3. **Painel e PDF precisam bater.** O PDF (`summaryReportData()`) lê só os
   mesmos campos do `model` que os cards da tela usam, nunca uma fonte própria.
4. **Todo ajuste ganha um teste de regressão** em `tests/*.test.mjs`.
5. **Antes de cada commit**, rode:
   ```
   npx tsc --noEmit
   npm run lint      # hoje há 4 avisos antigos e conhecidos, nenhum erro
   npm test          # faz o build e roda node --test
   ```
6. **Contagem de testes**: o `ARQUITETURA.md` cita o número de testes em
   dois lugares ("**N testes**" e "N testes automáticos").
   `tests/documentacao-atual.test.mjs` exige que ele seja igual à quantidade
   de linhas `^test(` em `tests/*.mjs`. Atualize os dois sempre que
   acrescentar um teste.
7. **Mudança visível na tela**: suba `APP_BUILD` em `app/page.tsx`
   (formato `AAAA-MM-DD-descricao`). É isso que força o navegador a carregar
   a versão nova.
8. **Mudança na forma de LER as planilhas** (colunas preservadas, marcas
   gravadas em `normalizedRow`): suba `PARSER_VERSION`. Sem isso, a pasta em
   cache não é relida e nada muda para o usuário.
9. **Nunca diga que algo foi publicado sem conferir.** Só afirme quando o
   check `Workers Builds: painel-executivo` do commit tiver conclusão
   `success`. Mesmo assim, deixe claro se você não abriu o site.
10. **PDF**: depois de mudar o layout, gere uma prévia com Playwright e o
    Chromium pré-instalado, olhe a imagem e confira se continua com 2 páginas
    A4.

## Fluxo de trabalho com o GitHub

- Repositório: `analistafjp-design/painel-executivo` (privado), base `main`.
- Para cada pedido, crie um branch a partir do `main` atualizado
  (`feature/<descricao>`), faça commit, envie e abra o PR como **draft**.
- **Pode mesclar sozinha, sem esperar ordem.** O usuário autorizou em
  05/10/2026 ("Não espere minha ordem para mesclar. Grave isso!") e vale para
  qualquer sessão. Mescle quando os checks `build-and-test` e
  `Workers Builds: painel-executivo` do último commit estiverem `success` e não
  houver conflito nem pergunta sua em aberto para o usuário sobre aquele PR.
  Antes de mesclar, tire o PR do modo draft e faça squash merge com
  `expectedHeadSha` (os 40 caracteres do commit). Depois, avise o usuário o que
  foi mesclado. Check vermelho, conflito ou dúvida sobre o pedido: **não mescle**.
- Mensagens de commit e descrições de PR em português.

## Publicação (Cloudflare) — atenção

- O Cloudflare Workers Builds **publica em produção qualquer branch
  enviado**, não só o `main`. Um envio num branch de PR já vai ao ar. O bot
  comenta "Deployment successful" no PR.
- **Branch antigo perigoso**: `claude/painel-repositorio-git-75nbqt` tem
  código muito antigo. Já foi publicado por engano uma vez e o painel
  "retrocedeu" (o usuário reverteu pela Cloudflare). **Não envie nada para
  ele.** A solução combinada é o usuário apagá-lo no GitHub, ou autorizar
  explicitamente que ele seja substituído pelo conteúdo do `main`.
- Pendente com o usuário: configurar na Cloudflare que só o `main` vá para
  produção (Settings → Builds → Branch control).

## Regras de negócio que mais causam confusão

- **Venda faturável** (o card se chama **Base Faturável** desde 07/10/2026, pedido do
  usuário; o PDF e o texto do WhatsApp não têm mais o bloco "Venda faturável VCG": só "Faturável (VCG)" em Vendas, o mesmo número): cada chave é Social, Faturada, Provisória, Sem base de
  consulta ou Faturável. A precedência é:
  1. Social: a **mesma regra das Implantações** — sub-categoria do Consulta Cliente
     (Social, Cad Único, Projetos, Baixa Renda) ou categoria Social da O.S. ou do
     Cadastro (`socialConnectionSet`)
  2. Faturada (parcela de ligação de água no Serviço Avulso ou lançamento no
     Faturamento Implantação)
  3. Provisória de venda
  4. Sem base
  5. Ligação provisória
  6. Faturável

  **Social é a mesma regra nas Vendas e nas Implantações, na intenção** (a evidência
  tem uma diferença pequena; veja "Social da venda faturável não soma…" abaixo) (pedido do usuário,
  05/10/2026, para a venda e a implantação dizerem a mesma coisa; ele já tinha pedido
  "só o Serviço Avulso" e voltou atrás ao ver que a venda e a implantação passariam a
  dizer coisas diferentes). A matrícula Social que já tem cobrança conta só como Social,
  não em Faturadas. As caixinhas são três: **Faturadas, Social e Backlog**
  (Backlog = faturável + provisória + sem base), e Faturadas + Social + Backlog =
  total, nos cards, no PDF, no texto, no Excel e na aba Conferências. **O Backlog se
  abre em três etapas** (veja logo abaixo).
- **Backlog em etapas** (`backlogReason`, `backlogStageCounts`, `BacklogStages`; pedido
  do usuário, 07/10/2026: "no backlog se não houver implantação, abra embaixo por
  exemplo: Pendente de Implantação: 02"). Cada matrícula do Backlog tem um motivo, e cada
  motivo pertence a uma etapa; as três somam o Backlog (a aba Conferências confere):
  - **Pendente de Implantação**: não houve implantação finalizada (Ligação de Água
    finalizada em qualquer dos meses lidos). Inclui a matrícula provisória (926…), que não
    cruza com a implantação porque esta sai com a matrícula definitiva.
  - **Pendente de Tratativa**: houve implantação finalizada, mas **ainda
    falta nome válido, ou a ligação está inativa/desativada, ou está provisória** no
    Consulta Cliente (`UNTREATED_CONNECTION_STATUSES`). Na VCG, a implantação com serviço
    adicional também (nas Implantações ela conta em Clientes sem cadastro).
  - **Aguardando faturamento**: tudo certo para faturar, só falta a cobrança (em Serviços o
    serviço adicional continua aqui, como nas Implantações).
  A situação da implantação é a do registro das Implantações quando ela é do período
  (inclusive a coorte guardada de um mês encerrado) e, quando é de outro mês, a mesma regra
  lida das O.S. da matrícula (`buildRealizedImplantationRecords`), para venda e implantação
  dizerem a mesma coisa. Sem registro no Consulta Cliente nada prova que esteja inativa, então
  a matrícula com nome válido segue em Aguardando faturamento. Sem implantação, o motivo traz a
  última O.S. de implantação que não terminou (paralisada, encerrada com ocorrência,
  cancelada) e a data de instalação do Consulta Cliente ("Instalado em", `PARSER_VERSION`
  20). Os cards abrem o Backlog nas três etapas e têm a lista recolhida "Por que o Backlog
  ainda não faturou" (contagem por motivo); o Excel das faturáveis traz, por matrícula,
  `Situação do Backlog`, `Implantação finalizada`, `Situação nas Implantações`, `Ligação
  instalada em` e `Motivo de ainda não ter faturado`. O PDF e o texto não levam as etapas
  nem os motivos. **Sem frases explicativas nos cards** (o usuário mandou tirar a do Social e
  a de Venda × Tratativa cadastral, 07/10/2026): não recoloque.
- **62 × 60 faturáveis** (decisão do usuário, 08/10/2026: "Mantém 60 mesmo"). O usuário falou em
  "voltar para 62", mas o painel e o Excel de set/26 mostram **60** matrículas únicas (45 sem
  desdobro + 15 com desdobro), e ele mandou manter. Minha hipótese é que o 62 vinha de contar
  respostas do Forms em vez de matrículas únicas (58 respostas + 4 só do Field). **Não procure o
  62 nem mude a chave por matrícula única** sem o usuário pedir.
- **Ponte Base Faturável × Implantações da VCG** (pedido do usuário, 08/10/2026: "os números
  devem conversar entre si"; resposta "Pode fazer" à proposta). **Nenhum número mudou**: a Base e
  as Implantações medem universos diferentes (a venda vira implantação; a faturável de um mês pode
  ser implantada em outro; a Base olha a cobrança de qualquer referência e as Implantações só até o
  mês), então cada lado ganhou a abertura do que o outro conta, e as partes somam o número do card
  (`lib/base-implantation-bridge.ts`; a aba Conferências confere). (a) **Faturadas da Base**, nos
  dois cards (`BilledSplitNote`, coluna `Faturada: onde está` do Excel): implantadas no período e
  faturadas nas Implantações · implantadas no período mas não faturadas lá · antes · depois · sem
  implantação finalizada. (b) **Implantações da VCG** (cards Faturadas, Social, Backlog e Clientes
  sem cadastro, `BaseBridgeNote`): "N na Base Faturável · M fora da Base" (a conta é
  `countImplantationSituations` sobre as matrículas dentro/fora da Base do mês). (c) **Clientes sem
  cadastro da VCG** (`WithoutRegistrationOrigins`), cada matrícula numa origem só, nesta ordem: **Com
  conta mensal já emitida** (o XML de "Dados dos Débitos" tem NOTA FISCAL MENSAL: já foi faturada
  antes, mesmo sem titular válido) → **Projeto VCG, aguardando tratativa** (a "Observação" da O.S.
  começa com "FAVOR EXECUTAR IMPLANTAÇÃO - CLIENTE ACEITA") → **Outras origens**. As duas marcas
  (`__PROJETO_VCG`, `__NOTAS_MENSAIS_*`) nascem em `normalizedRow` (`PARSER_VERSION` 23). Em set/26,
  das 89 sem cadastro, 85 eram Projeto VCG e 26 tinham conta mensal (25 nas duas). **Cuidado com
  uma conclusão errada que já tive**: CORTE PEDIDO/CORTADA não prova faturamento (a VCG deixa o
  ramal cortado por procedimento). (d) A coluna **Nome válido** dos Excel de implantações passou a
  dizer o que a coluna "Cliente" mostra (inclui o nome do Consulta Cliente); a situação não mudou.
  (e) **Quadro único "Base Faturável × Implantações da VCG"** (**saiu da tela em 09/10/2026**,
  pedido do usuário: "O card do terceiro print pode remover do painel"; o modelo
  `buildBaseImplantationBridge` e a verificação da aba Conferências continuam). Era assim (aba
  Implantações, antes do "Percentual faturado por frente"; pedido do usuário, 08/10/2026: "não estou
  vendo a conexão entre os faturáveis e as implantações" — as notas dos cards (a, b, c) ficavam
  espalhadas): as **linhas** são a caixinha de cada matrícula na Base
  (Faturadas, Social, Backlog; a mesma Base do card, `vcgSalesItems`) e as **colunas** a situação
  dela nas Implantações da VCG do período (Faturadas, Social, Backlog, Sem cadastro) ou "Fora das
  implantações da VCG"; embaixo, "Implantações da VCG fora da Base" e "Implantações da VCG" (o que
  completa cada coluna). `buildBaseImplantationBridge` + `implantationSituationKey` (a mesma conta
  de `countImplantationSituations`); a Conferências confere que as linhas somam o card. Em "todos os
  meses" uma matrícula em dois meses é duas chaves da Base, então as células contam chaves.
  **Ordem dos blocos de faturado** (pedido do usuário, 08/10/2026, "do maior para o menor"), nos
  blocos Serviços e VCG: **total do período** → **neste mês** → **de outros meses**, cada linha com
  a **quantidade antes do valor** ("119 · R$ …", "117 · R$ …", "2 · R$ …"; pedido do usuário: "Tem
  que ser 119, 117 e 2. Nessa ordem."). **A conta tem de fechar: total = neste mês + outros meses**,
  na quantidade e no valor (VCG 28 = 19 + 9; Serviços 119 = 117 + 2; pedido do usuário,
  08/10/2026, depois de ele rejeitar o 20 com a nota da Social: "Não é assim! A conta não fecha").
  Por isso as três linhas vêm da **MESMA base**, as cobranças lançadas no período
  (`billingCohortEntries`): o **total** é a base inteira da frente, o **de outros meses** é a parte
  cuja implantação é de outro mês e o **neste mês** (`billedThisMonthFrom`) é o resto, a parte cuja
  implantação é do próprio mês — então fecham por construção, na quantidade e no valor, em qualquer
  mês (a Conferências confere num mês). **A linha "neste mês" NÃO é o card "Faturadas"**
  (implantações do mês já faturadas até o mês, outra base): em set/26 as duas coincidiam e em out/26
  não (o usuário viu 20 · 6 · 15: "Essa conta não fecha!", 08/10/2026). **Não volte a pôr o 20, a
  quantidade/valor das implantações faturadas nem a nota "19 Faturadas + 1 Social" nessa linha.**
  O usuário pediu (09/10/2026, "Pode deixar os dois iguais") que o card "Faturadas" e essa linha
  mostrem o mesmo número. **Causa apurada com o export de out/26**: Serviços fecha (12 = 12); na
  VCG o card tem 6 Faturadas e a linha 5, porque a 103125035 (implantada em 02/10) só tem cobrança
  de ANTES de out/26 (R$ 1.471,68, nenhuma em out/26) e a 103124865 tem uma cobrança antiga
  (R$ 1.471,68) além da de out/26 (R$ 1.488,26): 2 × 1.471,68 = os R$ 2.943,36 que separam os
  R$ 9.722,18 do card dos R$ 6.778,82 da linha. A regra do card (cobrança até o mês, "não pegue mês
  posterior") conta a cobrança anterior de propósito. **Não dá para igualar o número sem mudar
  números validados**: em set/26 o valor das Faturadas do card (≈ R$ 25.250 na VCG, sem a Social) não
  é o da cobrança do mês (R$ 24.782,40), e passar a linha para a base do card muda o total de set/26.
  Por isso o card **abre a diferença, SEMPRE** (`BilledByMonthChargeNote`, nas duas frentes e em
  qualquer mês, mesmo quando as bases coincidem; pedido do usuário, 09/10/2026: "Não mexa na regra mas
  o número fica estranho e tem que está explicando sempre"): "VCG: das 6, 5 cobradas em out/26 · 1
  cobradas antes de out/26" (`splitBilledByMonthCharge`: no mês · antes do mês, pelo Serviço Avulso até o
  mês · "só no Faturamento Implantação", esta só quando existe); as partes somam o card e a primeira é
  a linha. Em "todos os meses" a nota diz "N com cobrança no Serviço Avulso · M só no Faturamento
  Implantação". **Não volte a esconder a nota quando não há diferença.** A aba Conferências tem
  "Faturadas × linha neste mês". Mudar a regra do card (a implantação cobrada só antes do mês deixar de
  ser Faturada e ir para o Backlog) é decisão do usuário, e ele disse para **não mexer na regra**.
  **Etiqueta "· N parcela(s)" do bloco "implantações de outros meses"** (pedido do usuário, 09/10/2026,
  com "15 · R$ 429,85 · 4 parcela(s)" na VCG de out/26: "Essas 15 são todas parcelas, certo?" e "Pode
  mudar a etiqueta para contar todas"): conta as **matrículas com cobrança de valor de parcela** (menos
  da metade da cobrança cheia), **tenham ou não a implantação localizada nos arquivos**. Antes só contava
  as sem implantação localizada (4), embora as 15 tivessem valor de parcela (R$ 429,85 ÷ 15 ≈ R$ 28,66,
  perto de 1/48 de R$ 1.356). Só a VCG tem parcela (Serviços fica sem a etiqueta); nenhum valor nem a
  frente de nenhuma cobrança mudou. É a mesma conta por valor que a linha "neste mês" já usava
  (`billedThisMonthFrom`).
  **Sem nota cinza embaixo do total** (a "= 19 Faturadas + 1 Social (cobrada no mês) + 9 de outros
  meses − 1 sem implantação faturada no painel"): o usuário disse "Pode" à proposta de tirá-la
  (08/10/2026). Ficam só as três linhas, que fecham sozinhas. **Não recoloque.**
- **Desdobro** (pedido do usuário, 07/10/2026). A história: de manhã ele pediu "se houve
  desdobro nem conta como faturável" e a "Venda Faturável" caiu de 62 para 45 (#102); depois
  mandou **desfazer: "Preciso que volte para quando os faturáveis eram 62"**. **Hoje o desdobro
  NÃO tira nada**: a matrícula com desdobro conta nas vendas faturáveis (O.S. 313001 e
  resposta Faturável do Forms), nas implantações (todas as Ligações de Água finalizadas, com
  o status "Com serviço adicional" de sempre), nas O.S. percorridas, nos termos e na cobrança.
  **Não volte a excluir o desdobro** (`isVcgSale` e `isFaturableForm` não o conhecem; um teste
  confere). **Como achar o desdobro** (resposta do usuário): na coluna "Serviço adicionais
  resposta" "aparece alguma frase ou tipo de serviço. Se o campo estiver vazio, não houve
  desdobro", e "toda frase na coluna serviços adicionais resposta é desdobro". **Não há palavra
  fixa**: o desdobro é a coluna **preenchida**, com qualquer frase ou serviço (inclusive
  "Pós Varredura" e "Substituição de HD"). A única exceção é a resposta que traz algum
  código que o painel já reconhece (110013/210013/310013, 218003, RIOVCGEXTIN:
  `PRESERVED_SERVICE_MARKERS`), que é a de um termo ou de um serviço do VCG
  (`isDesdobroResponse`); a palavra "desdobro" vale sempre. **A exceção não vale na O.S. de
  implantação (Ligação de Água)**: ali a coluna preenchida conta como desdobro mesmo com só
  código de termo ("310013 - IRREGULARIDADE IDENTIFICADA", com ou sem a vistoria 310031) — pedido
  do usuário, 08/10/2026, "Pode contar", sobre as 8 O.S. da VCG de set/26 (3 na Base). É decidido
  em `hasDesdobro` pela marca `__SERVICO_ADICIONAL` + tipo "Ligação de Água", sem novo
  `PARSER_VERSION`; só muda a contagem informativa. A marca `__DESDOBRO` nasce em
  `normalizedRow` (`PARSER_VERSION` 22); `connectionsWithDesdobro` junta as matrículas e
  `markDesdobroMatriculas` carimba, em cópias, as linhas delas (`__DESDOBRO_MATRICULA`),
  **só para contar** quantas faturáveis têm desdobro (`faturablesWithDesdobro`): cartão
  "Faturáveis com desdobro" na Auditoria (no filtro atual) e a linha "Matrículas faturáveis
  com desdobro (já contadas)" no Resumo do Excel das faturáveis. Se a contagem fica em zero,
  a coluna não está vindo preenchida nos arquivos. No Backlog em etapas, a matrícula com
  desdobro cai onde o serviço adicional sempre caiu: Pendente de Tratativa na VCG,
  Aguardando faturamento em Serviços.
- **Social da venda faturável não soma com o Social das implantações, e os dois
  números não precisam ser iguais**: são etapas diferentes (a venda vira implantação)
  e somar contaria duas vezes. O card "Base Faturável" conta o Social das 60
  faturáveis, estejam elas implantadas no período ou não; a aba de Implantações só
  conta o Social das implantações do período (de qualquer origem, não só das
  faturáveis). Por isso o card abre o Social em partes que somam o número dele
  (`lib/faturable-social-split.ts`, `SocialSplitNote`): implantadas no período e
  Social lá, implantadas mas não Social lá, e fora das implantações do período; o
  Excel traz o resumo e a coluna `Social: onde está`, e a aba Conferências confere a
  soma. **O resto do Social não vai para o Backlog** (Social é cliente isento, não
  fila de cobrança; o #91 fez isso e o usuário voltou atrás no #93, e em 05/10/2026
  ele escolheu só mostrar a divisão). **A evidência de Social não é idêntica nos dois
  lados**: a faturável (`socialConnectionSet`) olha o Consulta Cliente, o Cadastro e a
  categoria de QUALQUER O.S. da matrícula; a implantação olha a categoria da própria
  O.S. de implantação (o Cadastro só vale se a O.S. vem sem categoria) e o Consulta
  Cliente. Uma matrícula pode ser Social no card e não nas Implantações (aparece na
  divisão como "implantadas, mas não Social"). Alinhar as duas regras muda número já
  validado: só com o usuário pedindo.
- **Frase do card Social das Implantações** (`SocialBaseSentence`, `socialBaseSentenceText`; pedido
  do usuário, 09/10/2026, ao ver 11 Social nas Implantações da VCG e 8 na Base Faturável: "Pode
  colocar a frase no card"). A ideia é uma só e **simples**: a **Base Faturável conta as VENDAS do mês e
  as Implantações contam as LIGAÇÕES do mês**; só as Social que são as duas coisas aparecem nos dois
  cards. A frase fica no card Social das Implantações (só com um mês selecionado) e diz: "VCG: das 11 Social
  de out/26, só 3 também são vendas de out/26 (Base Faturável); as outras 8 não são." Ela **não afirma de
  que mês é a venda** das outras (a Base só diz se a matrícula está ou não entre as vendas do mês; em
  out/26, 5 das 6 conferidas eram de setembro, mas uma não estava na Base de setembro). O "8" aparece nos
  dois cards e são matrículas diferentes (8 ligações sem venda do mês × 8 Social da Base): se o usuário
  perguntar, a explicação curta é essa. **Explicação do usuário: simplifique**; ele rejeitou a versão com
  tabela e jargão ("Sua explicação está muito confusa").
- **Venda × tratativa cadastral** (dentro das faturáveis, nos dois cards "Venda
  Faturável" e no Excel das matrículas faturáveis): **Venda** = O.S. de venda VCG
  (313001) do Field ou resposta "Venda factível" do Forms; **Tratativa cadastral** =
  resposta "Lote não cadastrado — novo cliente" do Forms, sem venda em nenhuma das
  duas fontes (`faturableKind`). As duas somam o número grande, que entra inteiro no
  Total de vendas (o usuário só pediu para ver a separação, não para tirar nada).
  **Nenhum número fica solto**: cada matrícula, venda ou tratativa cadastral, cai em
  exatamente uma **caixinha** — Faturadas, Social ou Backlog
  (`faturableBox`, `faturableKindBoxes`). O card mostra cada tipo com a sua conta
  ("Faturadas 14 · Social 1 · Backlog 30"), o Excel traz a coluna `Caixinha`, a prova
  da cobrança (referência, valor e origem) e a cobrança de outro serviço do Serviço
  Avulso, e a aba Conferências confere Faturadas + Social + Backlog, as etapas do
  Backlog, Venda + Tratativa e as caixinhas por tipo contra o número grande.
- **Implantação**:
  - É uma Ligação de Água finalizada, contada por matrícula distinta. **A matrícula
    duplicada com o mesmo serviço é desconsiderada** (a 103491697, executada em 21/09
    e em 23/09, conta uma vez: 211 execuções, 210 matrículas em Serviços); a aba
    Árvore diz isso e quantas repetidas houve no período (`duplicateImplantationsNote`).
    O usuário chegou a pedir para contá-la duas vezes e cancelou: segue uma vez.
  - Status possíveis: Faturada, Não faturada — Social, Backlog, Com serviço
    adicional e Clientes sem cadastro.
  - **Backlog** = finalizada, não Social, com nome válido e sem faturamento.
    **Em Serviços inclui as com serviço adicional**; na VCG elas contam em
    Clientes sem cadastro (a árvore e os cards batem, a pedido do usuário).
  - **Social conta só como Social**: matrícula Social (O.S./Cadastro ou Consulta
    Cliente) que já tem cobrança continua com o registro "Faturada" (o valor
    dela segue no valor faturado), mas é contada só em Social, não em Faturadas
    (`countImplantationSituations`). **Não existe "Social faturado"** (o usuário
    pediu para tirar, "por enquanto"). Faturadas + Social + Backlog + sem
    cadastro = implantadas, e a auditoria soma essas quatro.
  - **Com serviço adicional**: coluna "Serviço adicionais resposta" preenchida
    (vistoria pós-varredura, substituição de HD…). É o status guardado, mas não
    tem situação própria na contagem: Serviços → Backlog, VCG → Clientes sem
    cadastro. Essa marca (`__SERVICO_ADICIONAL`) é gravada em `normalizedRow`.
  - **Sub-categoria do Consulta Cliente** (pedido do usuário, 09/10/2026, com o cartão da
    matrícula 103122641: "Essa matricula é na categoria CadUnico ou seja (Social) e não deveria estar
    como backlog"). Com a O.S. em "Residencial" e o Consulta Cliente em `CAD UNICO` a matrícula é Social
    (verificado com o código real); no painel do usuário ela aparecia no Backlog, então o registro
    lido não trazia a sub-categoria da lista. Três ajustes, **sem mudar a regra de Social**:
    (1) `canonicalSubCategory`: a sub-categoria é comparada **sem os espaços** ("CadUnico",
    "Cad. Único", "BaixaRenda" valem como "CAD UNICO", "BAIXA RENDA"); a que não está na lista segue como
    veio. (2) A matrícula em **mais de um arquivo** do Consulta Cliente vale pelo **modificado por último**
    (como as atividades repetidas; no empate, a primeira linha, como era). (3) O cartão da "Revisão dos
    casos VCG sem faturamento" termina com **"Consulta Cliente: {sub-categoria | sem registro}"**, que
    mostra o que o painel leu. **Não apurado**: qual dos dois motivos atingiu a 103122641 (não tenho a
    pasta do usuário); em outubro, os 17 Social da exportação vinham todos da categoria Social da
    O.S., nenhum só do Consulta Cliente. Se o cartão ainda disser outra coisa que não `CAD UNICO`,
    o problema é o arquivo lido, não a regra.
  - **Excel do Backlog e de Clientes sem cadastro** (botões "Baixar Excel" dos dois cards): trazem
    **as mesmas implantações que o número do card conta**, escolhidas por `implantationSituationKey`
    (a conta de `countImplantationSituations`) e não pelo status guardado. Pedido do usuário,
    09/10/2026: "Aqui está dizendo que tem três no backlog de serviços mas, no arquivo só tem duas".
    Causa: o arquivo filtrava `status === "Backlog"` e o card conta também a **"Com serviço
    adicional" de Serviços** (a 103492132); na VCG o mesmo vale para o "Clientes sem cadastro" (as
    "com serviço adicional" contam lá). A coluna `Situação` continua mostrando o status guardado
    ("Com serviço adicional"), então quem recebe o arquivo vê qual delas tem serviço adicional.
    **Quantidade do arquivo = número do card**; um teste confere. Ao mudar a situação de uma
    implantação, o arquivo acompanha sozinho, porque usa a mesma conta dos cards.
  - **Ordem judicial** (matrículas de Itaocara etc. que o time anota na planilha
    deles): nenhum arquivo traz essa marca; **ficam no Backlog** (decisão do
    usuário, 05/10/2026).
- **A cobrança só conta até o mês selecionado** (`billingReferenceCounts`,
  `billingThrough`): a situação das implantações de um mês olha a cobrança das
  referências até ele, **sem as posteriores** (pedido do usuário, 05/10/2026: "não
  pegue mês posterior"). Uma implantação de 30/09 cobrada só em out/26 é Backlog em
  setembro e "implantação de outros meses" em outubro; assim Faturadas + "outros
  meses" = faturamento do período. Vale também para a coorte guardada
  (`billedLater`). O card de Base Faturável ainda olha qualquer referência.
- **Mês fechado**: o Backlog dos casos já na coorte de um mês encerrado só
  diminui, nunca cresce (`closedImplantationStatus`). Um caso guardado como sem
  cadastro ou com serviço adicional **vira Social** quando o dado atual diz Social
  (o Consulta Cliente pode alcançá-lo depois do fechamento); isso não aumenta o
  Backlog. Casos que chegam depois do fechamento (arquivo completo que substituiu
  um parcial) entram na coorte (`mergeClosedImplantationSnapshot`).
- **Quem implanta pelo VCG**: só a equipe `RIOVCGEXTIN` (`isImplantationTeam`).
  Outras equipes com nome de VCG não implantam e não contam em nenhuma frente.
- **Arquivo duplicado**: a mesma atividade em dois arquivos vale pelo modificado
  por último (`deduplicateActivities`).
- **Meta diária** = meta do mês da frente ÷ dias úteis do mês (segunda a
  sexta). Há uma linha por frente (Comercial/Serviços e VCG). A frente sem
  meta fica sem linha.
- **Cores das matrizes "por dia"** (só no painel; o PDF não as leva mais desde 09/10/2026; pedido do usuário, 06/10/2026, "menos
  agressivo ao olhar"): **a primeira linha é azul claro e a segunda é verde claro, nas
  três matrizes** — Vendas: Comercial azul claro e Faturável verde claro; Implantações e
  Termos: Serviços azul claro e VCG verde claro. São as cores das pílulas dos eixos do
  gráfico de meta (azul e verde), em **tons suaves**: sete passos do bem claro a um tom
  claro-médio, com a tinta escura da mesma cor nos números (`MATRIX_PALETTE` e
  `heatColor`, em `lib/daily-matrix.ts`, valem para o painel). Nada de
  azul-marinho nem verde-floresta. Contraste mínimo 4,5 entre o tom e a tinta (um teste
  confere). **Não pinte a matriz inteira com a cor do indicador**: uma versão assim foi
  feita por engano ("Está errado!") e o usuário corrigiu para azul claro e verde claro
  por linha.
- **Produção por dia** (só no painel; fora do PDF e do texto desde 09/10/2026): matriz com os dias nas colunas. Só
  entram datas com serviço executado. **Sábado e domingo ficam em vermelho —
  só os números e as letras da data, sem fundo — e não têm meta**; a meta só
  existe nos dias úteis (uma linha "Meta X/dia", com um ponto por dia útil). O
  "Total do dia" é uma linha de células cinza-claro, sem cor forte. No topo vai a meta do mês ÷ dias úteis = quanto cada dia
  útil precisa render. **Sem legenda de cores** (o usuário pediu para tirar).
- **PDF**, um resumo curto para a diretoria, um bloco por serviço, nesta ordem (pedido do usuário,
  09/10/2026: "Coloque no resumo e no pdf somente o principal de forma que meu Diretor entenda e
  não perca tempo com informações sem serventia para ele"):
  1. **Vendas**: Resultado (realizado por frente, Total, Meta, A Realizar e A Realizar %). A
     coluna **Outros canais** (à parte e **fora do total**) só aparece quando é maior que zero.
  2. **Implantações**: Resultado + **Valor total faturado** (TOTAL, não só o do mês, num cartão em
     destaque, sem a quantidade de lançamentos) + **Situação das implantações finalizadas** só do
     **total** (Implantadas, Faturadas, % Faturadas, Social, % Social, Sem cadastro; as duas % são
     sobre o que foi implantado)
  3. **Termos**: Resultado + **Valor total faturado** (cartão em destaque, sem a quantidade de termos)
  4. **Cadastro e Venda VCG**: só O.S. percorridas, Resultado e Efetividade

  **O que saiu do PDF e do texto, e fica no painel e no Excel (é o detalhe do analista, não o da
  diretoria): as três matrizes "por dia", a meta por dia útil (faixa e linha), os termos por frente de
  serviço e as equipes sem frente, a situação de cada frente (o PDF leva só o total), a quantidade de
  lançamentos e de termos faturados, a "Venda faturável VCG" aberta em Faturadas, Social e Backlog
  (continua no card de Vendas "Faturável (VCG)", que é o mesmo número) e a coluna "Outros canais"
  quando é zero.** Se o usuário pedir algum deles de volta, ponha só aquele, sem trazer o resto.
  O bloco "Oportunidades e plano de ação" **saiu do PDF** (a pedido). Ele segue
  na aba Insights do painel e no Excel.

  No PDF a palavra é **A Realizar**, nunca "Falta". O **faturamento** de
  Implantações e de Termos é um cartão em destaque (valor grande, na cor do
  bloco). Cada bloco fica num quadro com borda e cor própria e nunca é cortado
  entre duas páginas. Com os números reais de out/26 (89 implantações, 78 termos) o PDF
  fecha em **1 página A4** (a prévia com Playwright confirma); antes eram 2. **A folha é
  preenchida do topo ao rodapé, numa coluna só** (pedido do usuário, 09/10/2026: "Faça com que esses
  dados ocupem a parte que está em branco embaixo para não parecer que está faltando informação" e
  "Não coloque nada do lado"): letras maiores (corpo 13 px, números 17 px, valor faturado 34 px), a
  folha com `min-height` da página e `justify-content: space-between`, que reparte o espaço que sobra
  entre o cabeçalho e os quadros. **Os quadros ficam um embaixo do outro, nada ao lado** (só os três
  números do bloco da VCG ficam lado a lado, dentro do quadro). Na impressão a altura é 270 mm (a folha
  tem 273 mm úteis): **não aumente** sem conferir, porque 3 mm a mais viram uma 2ª página em branco.
  **Meça com dados reais**, não só com um exemplo curto (foi assim que uma versão anterior prometeu 2
  páginas e saiu com 3), e confira também o pior caso realista: filtros de dia e de data VCG no
  cabeçalho e a coluna "Outros canais" (continua em 1 página). Para ver o PDF impresso de verdade, gere
  com Playwright (`page.pdf`) e converta com `pdftoppm -png`.
  `SummaryReportData` só tem os campos que o PDF e o texto leem (sem `daily`, `termsByFront`,
  `termsUnmappedTeams`, quantidades de lançamentos e a venda faturável aberta): **não volte a
  calculá-los para o resumo** sem que o usuário peça o detalhe de volta.
