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

## Publicação no GitHub Pages (30/12/2026)

Pedido do usuário: "Quero que abre pelo link do repositorio no main root quero que deixe as informações sensivel
oculta mude para numeros e codigos".

- **Endereço**: https://comercialadrclaude-adr.github.io/painel-executivo/ (Pages em `main` / raiz). O Pages não compila nada: a
  raiz guarda a cópia compilada (`index.html`, `_next/`, `sw.js`, ícones, `vendor/xlsx.full.min.js`). **Toda mudança do painel
  precisa de `npm run build:pages` antes do commit** (um teste confere a versão). Não edite esses arquivos à mão.
- **No GitHub Pages não há servidor**: a troca da matrícula provisória vale só no navegador de quem a fez e o aviso de
  atualização entre colegas não funciona. No Cloudflare, os dois continuam.
- **Também são fictícios aqui**: os números de O.S. (9000001 e 9100001 em diante) e os valores em R$ acima de R$ 2 mil. **Não os use
  para conferir com a base**, e não escreva os reais.
- As regras que dependem de um valor real usam o código dele: `EXCLUDED_ATTENDANCE_USERS` e `FORM_ADDRESS_FIX_CODES`
  (`attendanceUserCode`) e as O.S. de `lib/non-billing-terms.ts` (`codedKey`).

## O que é

É um dashboard em Next.js (export estático) que lê as planilhas `.xlsx` e
`.csv` direto da pasta do OneDrive do usuário, no próprio navegador (File
System Access API, só funciona no Chrome e no Edge). Nenhum dado de planilha
sai da máquina (**única exceção, autorizada pelo usuário em 21/10/2026: os pares "matrícula provisória 926… → matrícula
real" da caixa de troca vão ao servidor, veja "Trocar a matrícula provisória pela real"**). O site fica hospedado na Cloudflare Workers.

- **Lógica e telas**: quase tudo está em `app/dashboard-client.tsx` (arquivo
  grande, com parsing, cálculos e UI).
- **PDF**: é um HTML montado em `lib/summary-report.ts`
  (`buildSummaryReportHtml`), mostrado numa prévia por
  `lib/print-dashboard.ts`, em A4 retrato. Todo texto vindo das planilhas
  passa por `escapeHtml`. O PDF não tem gráficos. **Os PDFs não trazem mais o acompanhamento por
  dia nem o bloco "Cadastro e Venda VCG"** (pedido do usuário, 15/10/2026, com os prints das três matrizes
  e do bloco: "Nos pdf, tire o acompanhamento por dia e o Cadastro e Venda VCG"): **saíram dos dois PDFs
  as três matrizes "por dia"** (Vendas, Implantações e Termos aplicados, com a faixa "N por dia útil · Meta de
  out/26 … ÷ 22 dias úteis") **e o bloco Cadastro e Venda VCG** (O.S. percorridas, Resultado, Efetividade e a
  Venda faturável VCG). **Ficam Vendas, Implantações e Termos**, cada um com o Resultado (o "Modelo A") e o que é
  próprio dele. **Só o PDF mudou**: o painel segue com as matrizes (`DailyGoalMatrix`, `lib/daily-matrix.ts`) e
  com o bloco, e o texto do WhatsApp segue com o bloco do VCG. Os dados (`summaryReportData().daily` e `.vcg`)
  continuam, só não são desenhados; o código que desenhava a matriz e o bloco (`dailyMatrix`, `goalBanner`,
  `vcgSection` em `lib/summary-report.ts`) saiu, e está no histórico do git (commit anterior a este) se o usuário
  pedir de volta. **O PDF 1 sai numa folha A4 só** (pedido do usuário, 15/10/2026, "Coloque tudo em uma folha só", depois de
  eu avisar que sem as matrizes ele passava por 8 px — 1040 px de conteúdo contra 1032 px úteis — e o bloco
  Termos ia sozinho para a página 2): na impressão o conteúdo encolhe 12% (`@media print { main { zoom: 0.88 } }`,
  `ONE_SHEET_STYLES` em `lib/summary-report.ts`; o zoom refaz o layout, o texto continua nítido e a prévia na tela
  não muda). **0,88 vem da medição do pior caso**: com 13 frentes de termos (em vez de 8) e 5 equipes sem
  frente na nota o PDF 1 só cabia em 0,88 (0,90 já passava para 2 páginas); com os dados normais sobra ~11% da
  folha. **O PDF 2 não leva o zoom** e segue em 2 páginas: com as árvores ele só cabe numa folha a ~72%, e aí o
  texto das folhas das árvores vai para ~5 pt (ilegível); para uma folha só seria preciso tirar conteúdo (ex.:
  a tabela "Termos aplicados por frente de serviço") ou redesenhar as árvores, e isso é decisão do usuário.
  **O PDF voltou à versão anterior ao PR #121 (14/10/2026), a pedido do usuário: "Eu não dei o aval
  para modificar o PDF. Volte para a versão anterior".** O #121 o tinha encurtado e esticado numa
  folha só; isso foi desfeito. **Não mude o PDF (conteúdo nem layout) sem o usuário pedir isso
  para o PDF** e sem ele ver a prévia (o #121 nasceu do pedido de 09/10/2026 "Coloque no resumo e
  no pdf somente o principal…"; em 14/10/2026 ele disse que não tinha dado o aval para mudar o PDF).
  **Única mudança no PDF desde a volta (pedida por ele, 14/10/2026: "As metas no pdf devem aparecer
  separadas também!")**: a meta separada por frente (veja "Metas separadas"); o resto é o de antes.
  **"Baixar PDF 2"** (pedido do usuário, 14/10/2026: "crie um novo botão 'Baixar PDF 2' e nesse pdf os
  números totais de Vendas, Implantações e termos devem vim no formato das árvores que estão nas abas.
  Vou validar com meu gestor, qual pdf fica melhor para compartilhar"): um **segundo PDF, ao lado do
  primeiro**. O botão "Baixar PDF" e o PDF 1 **não mudaram** (`buildSummaryReportHtml` gera o mesmo
  HTML de antes, com ou sem as árvores nos dados; um teste confere). O PDF 2 é
  `buildSummaryReportTreesHtml` (`lib/summary-report.ts`; `exportPdfTrees` no painel; botão com
  `data-pdf-trees-button`): **os mesmos três blocos (Vendas, Implantações e Termos)**, mas o quadro
  "Resultado" de Vendas, Implantações e Termos dá lugar à **árvore do total da aba** (TOTAL DE VENDAS →
  Venda comercial e Base Faturável → Faturadas, Social e Backlog com as etapas, e a Venda Outros Canais
  à parte; IMPLANTAÇÕES TOTAL → Serviços e VCG → quatro situações; TERMOS APLICADOS → Serviços e VCG →
  situações) e ao **mesmo quadro de metas do PDF 1, o "Modelo A"** (uma linha por frente e o Total, com
  Realizado, Meta, A Realizar e A Realizar %, do `Metas.xlsx`; mais baixo, `table.goals-only`). **A tabela "Situação das implantações finalizadas" não vai no PDF 2** (a árvore tem
  os mesmos números; sem ela a folha fecha em 2 páginas A4); se o usuário quiser de volta, é um ajuste
  só. As árvores vêm do mesmo `model` das abas (`salesTreeForReport`/`treeForReport`, em
  `lib/summary-trees.ts`: sem conta própria e sem o "+" por cidade, que não existe no papel) e entram em
  `summaryReportData().trees`; **o PDF 1 e o texto do WhatsApp não as leem**. Sem `trees` nos dados, o
  PDF 2 cai no quadro Resultado. A barra de ações do PDF 2 diz "versão em árvores"; o título impresso é
  o mesmo. O usuário vai comparar os dois com o gestor: **não apague nenhum dos dois** sem ele decidir.
- **Árvore das vendas (14/10/2026)** (pedido do usuário, com os prints dos cards da aba
  Vendas: "Transforme esses cartões em árvore"): os quatro cards (Total de vendas, Venda
  comercial, Base Faturável e Venda Outros Canais) viraram **TOTAL DE VENDAS → Comercial e Base
  Faturável → Faturadas, Social e Backlog (com as três etapas do Backlog embaixo)**, e a **Venda
  Outros Canais fica à parte, "fora do total"** (até 21/10/2026; hoje ela soma no total, veja "Outros canais nos totais do painel") (`lib/sales-tree.ts` monta,
  `components/sales-tree.tsx` desenha, no mesmo desenho das outras árvores). **Só reúne os números
  dos cards** (nenhum com fonte própria) e confere sozinha que Comercial + Base = Total, Faturadas +
  Social + Backlog = Base, as etapas somam o Backlog e as cidades somam cada número; a aba
  Conferências tem as linhas "Árvore das vendas" e "Árvore das vendas: cidades somam o total".
  **O "+" por cidade** (pedido do usuário, 14/10/2026, "coloque o sinal de + para vermos por
  cidade, Faturável não precisa pois sabemos que são todas de Rio Bonito") está no **Total de
  vendas, na Venda comercial e na Venda Outros Canais**, e **não** na Base Faturável nem nas
  caixinhas dela (**não ponha**). As cidades do Total são as do ranking de vendas por cidade, sem o
  corte do top 10 (`cityCountsOf`; a cidade que falta é "Cidade não informada", como no ranking).
  Os detalhes da Base Faturável (onde estão as Social e as Faturadas, Venda × Tratativa
  cadastral, "Por que o Backlog ainda não faturou") **seguem logo abaixo da árvore**, sem frases
  novas. O card "Base Faturável" da aba Cadastro - VCG continua card.
- **Card "Venda Outros Canais" no alto da árvore** (pedido do usuário, 19/10/2026, com o print do card: "Mova esse card
  para cima para ganharmos espaço"): em tela larga (`lg`) o cartão fica **no alto da coluna do TOTAL DE VENDAS, ao lado
  das frentes**, no espaço vazio que a coluna tinha, em vez de numa linha inteira embaixo da árvore (`SalesTreeView`,
  `components/sales-tree.tsx`; ganhou ~120 px de altura). O TOTAL continua no meio da coluna, com o traço dele chegando
  até a linha das frentes (o traço cresce quando o cartão abre as cidades). **Só a posição mudou**: número, "+", "fora
  do total" (hoje "soma no total") e a meta ("Meta 15 · A realizar 11") são os mesmos, e Outros canais soma no Total de vendas (desde 21/10/2026). Em tela
  estreita não há espaço a ganhar e o cartão continua no fim da pilha (`contents` + `order-last`). Não o devolva para
  baixo da árvore sem o usuário pedir.
- **A árvore das vendas que cruzava a venda com a implantação (a dos faturáveis) continua
  retirada** (pedido do usuário, 05/10/2026: "vamos retirar por enquanto a árvore das vendas e
  deixar somente as de implantações; depois, vamos nos estruturar melhor e fazer a árvore dos
  faturáveis da forma correta"), sem "N de vendas" nas folhas das implantações. **Não recrie
  aquela sem o usuário pedir.** O que se aprendeu, para quando for refeita: a venda do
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
    faturamento e Sem cadastro** (as quatro folhas sempre, mesmo em zero). É a árvore das
    implantações (a antiga aba Árvore saiu em 14/10/2026), com os rótulos dos cards (`buildImplantationSummaryTree`, `lib/implantation-tree.ts`;
    desenha com `TreeView`), então os números são os dos cards. Os cards Faturadas, Social, Backlog e
    Clientes sem cadastro (com Excel) continuam logo abaixo.
  - **Árvore do faturamento**, uma por frente, no lugar dos dois cards Serviços e VCG de "Situação das
    implantações finalizadas": **Total faturada Serviços 17 (R$ 65.566,98) → Neste mês 12 → Valor
    R$ 51.788,16 / Meses anteriores 5 → Valor R$ 13.778,82** (`lib/billing-tree.ts` monta,
    `components/billing-tree.tsx` desenha). **Só faturamento**: Social, Backlog e Sem cadastro foram
    para a mini árvore, e as notas "em parcelas de 48x" e "N parcela(s)" saíram da tela (seguem no
    Excel; a classificação Implantação × Parcela, abaixo, é o que ficou no lugar). Num mês, neste mês + meses anteriores = total, em quantidade e em valor, e a árvore
    diz quando não fecha; em "todos os meses" a soma não vale (os rótulos viram "No mês da própria
    cobrança" e "Em mês anterior ao da cobrança").
  - **Classificação Parcela × Implantação** (pedido do usuário, 14/10/2026, com os prints da árvore da
    VCG "Meses anteriores 17 · R$ 1.553,07" e da tabela por mês de implantação: "Vamos fazer uma
    classificação! Se o valor da implantação for menor que R$ 600, entra como Parcela, acima desse valor
    entra como implantação mesmo"). **Um limite só, `INSTALLMENT_CEILING = 600`, em `lib/billing-kind.ts`**
    (menor que R$ 600 é **Parcela**; **R$ 600 ou mais é Implantação**), no lugar da regra antiga (menos
    da metade da mediana das cobranças `LIG AGUA` carregadas, `serviceAvulsoFullCharge`, que **saiu**).
    **Cada matrícula cai numa classe só** (`classifyBilling`): é Implantação se alguma cobrança dela é de
    R$ 600 ou mais e Parcela se todas ficam abaixo (uma matrícula quase nunca tem as duas), para as duas
    classes somarem as matrículas e o valor da parte. Aparece: (a) **na árvore do faturamento**, embaixo
    do "Valor" de "Neste mês" e de "Meses anteriores", nas duas frentes: "Implantação n · R$" e "Parcela n
    · R$" (`BillingBranch.kinds`; a árvore diz quando Implantação + Parcela não fecham a parte);
    (b) **na tabela "Faturamento do período por mês de implantação"**, com as colunas **Implantação** e
    **Parcela** (matrículas) entre "Matrículas" e "Lançamentos", e na linha de total; (c) **no Excel**
    das implantações (aba `Situacao_Implantacoes`, coluna `Classificação`, só do que já foi cobrado);
    (d) **na aba Conferências** ("Faturado Serviços/VCG: Implantação + Parcela = matrículas" e "= valor
    (em centavos)"). **A classificação é pelo valor, nas duas frentes**; a mesma regra decide se uma
    cobrança sem implantação localizada vai para o VCG (só parcela vai; cobrança cheia continua sem
    frente). Nenhum número grande mudou (matrículas, valores e frentes são os de antes); só a definição
    de "parcela" mudou da mediana para R$ 600. O PDF e o texto do WhatsApp não trazem a classificação.
  - O cabeçalho mostra **data e hora** da última atualização ("Atualizado em 09/10/2026 às 11:17", `dateTimeLabel`), não
    só a hora. **Uma linha só desde 04/12/2026** (pedido do usuário: "a informação de atualização está duplicada lá em
    cima. Corrija também"): a linha "Última atualização compartilhada em …" **saiu da tela**; o aviso dos colegas continua
    sendo conferido e recarrega o painel sozinho (`setLastSharedUpdate` segue). **Não recoloque.**
  - Em **Vendas por dia** a segunda linha chama **VCG**, não "Faturável" (o PDF lê o mesmo modelo,
    `dailyCharts.sales`; o bloco Resultado e o resumo seguem "Faturável (VCG)").
- **A aba Árvore saiu do painel em 14/10/2026** (pedido do usuário: "pode retirar a aba árvore do
  painel pois não é mais necessária"). **Não recoloque** sem ele pedir. As árvores que ela tinha
  continuam, cada uma na aba do seu assunto, com os mesmos números dos cards:
  - **Implantações**: a mini árvore da aba Vendas e Implantação (acima; é a mesma de
    `lib/implantation-tree.ts`, LNA → Serviços/VCG → situações, com o **"+"** que abre a contagem
    por cidade; a soma das cidades dá o número). **Só o desenho do usuário**: nomes e números, sem
    percentuais e **sem "Com serviço adicional"** — essas implantações já vêm contadas no Backlog
    (Serviços) e em Clientes sem cadastro (VCG) por `countImplantationSituations`, a mesma conta
    dos cards (a árvore **tem de bater com os cards**). Não há "Social faturado": a Social que
    faturou conta só em Social. Ao mudar uma situação das implantações, mude a árvore junto. A
    nota das matrículas repetidas ("Serviços 211 execuções → 210 matrículas…") que ficava na
    aba agora aparece **embaixo da mini árvore, só quando há matrícula repetida no período**.
  - **Termos**: a **árvore dos termos** substituiu os três cards "Termos aplicados", "Serviços" e
    "VCG" da aba Termos (pedido do usuário, 14/10/2026: "Transforme esses cartões em árvore").
    Ver o próximo item. **Sem linhas zeradas desde 07/12/2026** (pedido do usuário, com o print da árvore de dez/26:
    **"Quero que aplique a regra de que só aparece se tiver dados nas árvores de termos também. Veja que tem muito espaço
    zerado."**): na tela, a árvore dos termos mostra **só as frentes com algum termo e, em cada uma, só as situações com
    algum termo** (`visibleTermTree` em `lib/term-tree.ts`, aplicado em `TermTreeView`); nas duas regiões. **Só o desenho**:
    `buildTermTree` segue com as seis situações de cada frente (zeros inclusive), então a conferência e a aba Conferências não
    mudaram. **A árvore dos termos do PDF 2 segue a mesma regra desde 07/12/2026** (pedido do usuário: **"Aplica a mesma regra no
    PDF 2"**): `summaryReportData().trees.terms` é `treeForReport(visibleTermTree(model.termTree), …)`; o total e os números das
    frentes que ficam são os mesmos. O PDF 1 (quadro Resultado) não tem árvore e não mudou. A árvore das implantações **continua com as quatro folhas sempre**, mesmo em zero (pedido de 09/10/2026).
- **Árvores do faturamento dos termos** (aba Termos, painel "Faturamento dos termos"; pedido do
  usuário, 09/10/2026, com o print da aba: "Vamos colocar o faturamento de termos em formato de
  árvore também"): os **dois cards** viraram duas árvores, no mesmo desenho da árvore do faturamento
  das implantações (`BillingTreeCard`, em `components/billing-tree.tsx`; `lib/term-billing-tree.ts`
  monta e `components/term-billing-tree.tsx` desenha). (1) **Aplicados no período e já faturados**
  (verde; fixa o mês de APLICAÇÃO): 2 · R$ 21.430,92 → **Mesmo mês** 2 e **Outro mês** 0 (e "Sem data de
  negociação registrada" só quando existe); só o total tem valor. (2) **Faturamento ocorrido no
  período** (azul; fixa o mês de FATURAMENTO): 48 · R$ 169.792,17 → **Aplicados no próprio mês** 2 →
  Valor R$ 21.430,92 e **Aplicados em meses anteriores** 46 → Valor R$ 148.361,25 (e "Sem data de
  aplicação localizada" só quando existe). As partes somam o total, em quantidade e, no segundo, em
  valor ao centavo; a árvore diz quando não fecha e a aba Conferências tem as linhas "Termos aplicados e
  já faturados: mesmo mês + outro mês + sem data" e "Valor do faturamento de termos no período". **Os
  números são os mesmos dos cards** (só reunidos; o valor do "próprio mês" e o do "sem data" são
  somados na mesma passada do valor dos "meses anteriores"). As legendas que dizem qual eixo cada uma
  fixa, a linha de origem ("O.S. com negociação registrada na pasta Faturamento Termos") e a linha "No
  ciclo 21 a 20" continuam. Se mudar uma parte do faturamento dos termos, mude as duas árvores juntas.
  **A primeira árvore, "Aplicados no período e já faturados", saiu da tela em 14/10/2026** (pedido do
  usuário: "Retire esse aplicados no periodo e já faturados pois já temos a informação na árvore de
  baixo"): **não recoloque**. Só o visual saiu; a conta (`model.termBillingTrees.appliedAndBilled`) e a
  linha da aba Conferências ("Termos aplicados e já faturados: mesmo mês + outro mês + sem data") seguem.
  Na tela ficam o card "Total faturado de termos", a árvore "Faturamento ocorrido no período" e a linha
  "No ciclo 21 a 20"; a legenda "em que mês saiu o faturamento" saiu junto. (Onde este texto fala em
  "duas árvores" e "segunda árvore", leia: a que sobrou.)
  **Card "Total faturado de termos"** (`components/term-billed-total-card.tsx`; pedido do usuário,
  14/10/2026, com o print do painel: "Coloque um card total faturado juntando tudo. Os do mês e os
  de outros meses."): no **topo do painel, antes das duas árvores**, o **valor total faturado no
  período em destaque** (R$ 626.010,84), a quantidade ("74 termos faturados") e, embaixo e menores,
  as partes que o somam, **cada uma com a quantidade antes do valor**: "Aplicados no próprio mês 6 ·
  R$ 34.877,22" e "Aplicados em meses anteriores 68 · R$ 591.133,62" (e "Sem data de aplicação
  localizada", só quando existe). **Desenho (corrigido em 15/10/2026, "Essa informação está
  conflitante! Afinal, foram 9 de meses anteriores ou 68?")**: **cada parte é um bloco só, com o
  rótulo em cima e a quantidade e o valor dela logo embaixo, com uma barra à esquerda**. Não volte a
  pôr rótulo na ponta esquerda e valor na direita da linha: o valor de uma parte ficava colado no
  rótulo da vizinha ("9 · R$ 54.723,96" ao lado de "Aplicados em meses anteriores") e parecia ser dele.
  Os números nunca estiveram errados (9 + 68 = 77; R$ 54.723,96 + R$ 591.133,62 = R$ 645.857,58). **Não tem número próprio**: lê a árvore "Faturamento ocorrido no
  período" (`model.termBillingTrees.billedInPeriod`), cujo total é o do card "Termos faturados no mês"
  do Resumo e o do PDF (`termDashboardNegotiatedValue`), e que se confere sozinha. O total do card é
  o mesmo número da raiz da segunda árvore (a raiz "Faturamento ocorrido no período"); foi pedido
  assim. **Não somou** a coorte "Aplicados no período e já faturados" (R$ 36.336,30): ela olha o mês
  de aplicação e se sobrepõe ao faturado do mês (os 6 aplicados e faturados no mesmo mês estão nos
  dois), então somar contaria duas vezes.
- **Pasta da Comissão (16/12/2026)** (pedido do usuário, com os arquivos `DIM_PREVISTO_LAGOS_ATUALIZADO.xlsx` e `DIM_PREVISTO_LESTE_ATUALIZADO_.xlsx`, que a Comissão manda toda quinta-feira: "Estou pensando em montar uma pasta para inserir esses dados no painel também. Assim, muitos termos que já têm status definidos não precisam ser analisados novamente"; e, ao ver o cruzamento: **"Deve aparecer Faturar mas, com observação 'Reincidente'. E, deve vir com o valor faturado pois, o da comissão pode mudar. O deles é tipo uma previsão"**). O painel lê o arquivo (aba `COBRAR`, e `PUBLICO` se tiver as mesmas colunas) de **qualquer pasta**: ele é reconhecido pelas colunas `FAT/ N.FAT`, `RECALIB. STATUS` e `NUMERO_OS` (fonte "Comissão Termos", `termCommission`, antes da regra do Status Termos, porque tem `MATRICULA` e `DAT_NOTIFICACAO`). **`PARSER_VERSION` 33.** Chave = número da O.S. (`lib/term-commission.ts`; o arquivo modificado por último vale). **Efeitos**: (1) o termo que a Comissão manda **FATURAR** deixa de depender do aval da gerência: sai do card "Reincidentes faturáveis" e vai para a fila comum (Liberados ou No prazo, pela regra de sempre), e (2) os Excel do Total faturáveis, do mês e dos Liberados ganham **"Decisão da Comissão"** e **"Observação"** ("Reincidente" quando a Comissão ou o histórico da matrícula dizem que é; os dois primeiros também ganham "Situação na Comissão"). **O valor é sempre o do faturamento real: o `VAL_TOTAL` da Comissão é previsão e nunca é lido.** **NÃO FATURAR** só é informado (não tira o termo da fila: boa parte é pendência, ex. "LOTE - CORTADA", que ainda pode virar faturável; a lista fixa `NON_BILLING_TERMS` segue valendo). A Auditoria tem o card "Comissão Termos". Apurado no cruzamento com o faturamento da Leste de dez/26: 78 das 84 O.S. estavam no arquivo, todas FATURAR; 66 com o mesmo valor. **Limites**: o arquivo da Comissão tem ~1 milhão de linhas vazias na aba COBRAR e 42 MB (o painel só lê até a última célula preenchida; se a leitura pesar, o usuário pode salvar só a aba COBRAR); **não apurado com a pasta real**.
- **Comissão põe o termo na caixinha e painel "Previsão da Comissão" (16/12/2026)** (pedido do usuário: o termo aplicado em janeiro
  "sem status" que a Comissão já analisou deve cair numa caixinha; "o que já está faturado a gente não muda, só mexo no sem status ou
  aguardando comparecimento"; "um visual só para a comissão, é uma previsão"; e o Excel para mandar a eles). `applyCommissionPlacement`
  (`app/dashboard-client.tsx`) roda sobre `allTermCases`, **só no termo NÃO faturado que está "Sem Status" ou "Aguardando comparecimento"**:
  CANCELADO no arquivo da Comissão (`isCommissionCancelled`) → Cancelado; NÃO FATURAR → isento "Não fatura (arquivo da Comissão)"; o resto
  que estava sem status → Aguardando comparecimento (o `SITUACAO` do arquivo é sempre "Aguardando comparecimento"; **o arquivo não diz
  "já faturado"**, isso segue vindo do Faturamento Termos). Aba Termos, antes da "Fila faturável e previsão": container
  `data-commission-forecast` (cards Termos no arquivo, Faturar, Não faturar, Cancelados, Reincidentes; status e motivos; quantos termos ela
  moveu) e três cartões (Para faturar · Aguardando comparecimento · Sem status) com o botão **Baixar Excel para a Comissão**
  (`exportCommissionRequestExcel`, abas Resumo, Faturar_Comissao, Aguardando_Comparecimento, Sem_Status; sem valores do arquivo da Comissão).
  O aguardando comparecimento do Excel e do cartão é só o vencido (mais de 10 dias). Os três grupos não se sobrepõem e excluem faturados, cancelados e isentos. **Pendente de conferir com a pasta real.**
- **Aba "Cadastro Comercial e VCG" da Leste (22/12/2026)** (pedido do usuário, com a lista de logins `LOGINS EQUIPES CADASTRO E RECADASTRO - VCG LESTE.xlsx` e a "Base diárias - Leste.xlsx": "uma aba no painel da leste chamada cadastro comercial e VCG… separa essas duas equipes, a turma do comercial e a turma do VCG… Vamos trazer o que eles fazem no painel, sem colocar no PDF ou em outro canto, só para a gente ir validando"). **Só a Leste e só a tela** (`data-no-print`; nenhum PDF, texto do WhatsApp ou Excel a lê; um teste confere). `lib/cadastro-leste.ts` (`buildCadastroLeste`) e `components/cadastro-leste-panel.tsx`; `model.cadastroLeste` usa mês e cidade do filtro (sem frente nem dia). **Duas turmas**: **Cadastro Comercial** = equipes `RIORECTLT-…` (nome que vem nas atividades; `RIORECLT` da lista de logins também vale), serviço `202012 - Vistoria de recadastro` (Maricá; 1.766 O.S. em 01 a 21/12/2026, equipes 001 a 004; **a RIORECLT-005 do login dela não aparece nas atividades, pendente de o usuário validar**); **Cadastro VCG** = equipes `RIOVCGVENLT-…`, serviços 302002/202002 (verificação cadastral), 113001/313001 (venda factível) e 317007 (implantação 3/4 terra). Por equipe (**ajustado em 22/12/2026**, pedido do usuário, com os prints das colunas: "Paralisadas e Canceladas não entram na conta. E, troque Finalizadas por Exec e Enc. c/ ocorrência por Exec[c]. E, faça a efetividade como no painel de pós corte"): O.S. percorridas (= Exec + Exoc), **Exec** (Finalizada), **Exoc** (Encerrada com Ocorrência), matrículas, dias, média por dia e **Assertividade = Exec ÷ (Exec + Exoc)**, a conta do Pós-Corte (`analistafjp-design/pos-corte`, `src/core.js`); **paralisadas, canceladas e o resto não aparecem nem entram em nada**. **O que o Pós-Corte chama de "Efetividade" é (termos + negociações) ÷ Exec e precisa de um resultado que o recadastro ainda não tem (virá do Forms)**: por isso a coluna se chama Assertividade; pendente de o usuário confirmar. Mais serviços e O.S. por dia. As linhas de DDS, refeição e checklist das mesmas equipes não entram. **Fora por enquanto**: motivo de não execução (a coluna não é guardada na leitura) e o resultado do cadastro (virá de um Forms que o usuário ainda vai criar); os 5 "INTERNO" da lista não têm equipe nas atividades. Sem novo `PARSER_VERSION`.
- **Reincidentes faturáveis** (aba Termos, seção "Fila faturável e previsão"; pedido do usuário, 19/10/2026, com o print da seção e o
  Excel dos liberados: "Preciso criar mais uma métrica. Quero que traga a quantidade de termos reincidentes ativos e cortados.
  Quando tem reincidência, o termo só fatura com aval da gerencia. Deixe-os como faturável mas, traga essa separação com um botão
  próprio para baixar em excel. 'Reincidentes Faturáveis'. Tem que ser duas no mesmo contrato. E, é possível conferir a reincidência
  pela matricula."). **Regra** (`lib/term-recurrence.ts`): a **matrícula é reincidente quando tem duas ou mais O.S. de termo
  (distintas) no histórico inteiro lido** (`allTermCases`: qualquer mês, cidade ou frente; entram faturados, isentos, em aberto e
  **cancelados**; a mesma O.S. em duas datas conta uma vez; a matrícula é comparada só pelos dígitos). O **"reincidente faturável"
  é o termo da fila faturável (`termDashboardBillableQueue`) que tem outra O.S. MAIS ANTIGA na mesma matrícula**: o primeiro termo da
  matrícula não é reincidência, e com três ou mais termos valem todos os que vêm depois do primeiro (cada um repete o anterior). Três
  decisões do usuário, ao ver o PR #146 com as dúvidas (19/10/2026): **"1 - Mais novo! 2 - Conta! 3 - Cortados"** — (1) só o termo
  **mais novo** depende do aval da gerência (o par não entra inteiro); (2) o termo **cancelado conta** como ocorrência anterior;
  (3) **"Corte pedido" entra em cortados**. **Correção do usuário (19/10/2026, com o print dos quatro cards: 186 · 1 · 185 ·
  78): "Acho que não devemos contar dessa forma pois dá a entender que tem mais de 186 termos. Se são reincidentes, não estão
  liberados para faturar."** Os reincidentes **continuam faturáveis (dentro do Total faturáveis e da Previsão), mas NÃO estão em
  Liberados para faturar nem em Faturáveis futuros**: a fila se parte em **três grupos sem sobreposição, Futuros + Liberados +
  Reincidentes = Total faturáveis** (`termBillableOrdinaryQueue` = a fila sem os reincidentes, de onde saem `termBillableWithinDeadline`,
  `termBillableExpired`, `termBillableNoStatus` e `termBillableReleased`; o reincidente que ainda está no prazo conta como
  reincidente, não como futuro). O card Total faturáveis abre as **três linhas** (liberados, no prazo e reincidentes) e diz "Os três
  cards ao lado somam este total"; o Liberados diz "Sem os reincidentes, que dependem de aval". A **previsão** segue sobre a fila
  inteira. **Onde mais isso vale**: a tabela "Faturáveis por mês de aplicação" (aba Termos, com mês escolhido) ganhou a coluna
  **Reincidentes** e as colunas No prazo, Vencidos e Sem status deixaram de contá-los (as quatro somam o Total de cada mês, e a linha
  do mês continua batendo com os cards); o Excel mensal ganhou a coluna e a linha no Resumo; os Excel do Total faturáveis e do mês
  ganharam a coluna **"Reincidente (exige aval da gerência)"** Sim/Não; o Excel dos Liberados e o dos Futuros **não trazem mais os
  reincidentes** (dizem no Resumo e no critério que eles têm planilha própria). O card
  **"Reincidentes faturáveis"** fica depois do Liberados e antes da Previsão: o número grande são os termos, e embaixo **Ativos** e
  **Cortados** (mais "Sem situação informada" só quando existe, para as partes somarem o total) e "N matrículas · fora dos
  Liberados e dos Futuros". **Ativo/cortado é a
  situação da LIGAÇÃO** (a matrícula): vale a da O.S. mais recente da matrícula que informa a situação ("Situação Ligação" do Status
  Termos), então o termo "Sem Status", que não traz a dele, herda a da O.S. irmã; "Cortada" e "Corte Pedido" são cortados, "Ativa" é
  ativo, e a matrícula sem situação em nenhuma O.S. fica em "sem situação". O botão **Baixar Excel** do card
  (`exportRecurrentTermsExcel`, arquivo `termos_reincidentes_faturaveis_*.xlsx`) traz três abas: `Resumo`,
  `Reincidentes_Faturaveis` (as colunas de sempre dos termos mais "Situação da matrícula", "Termos na matrícula", "Ordem do termo na
  matrícula" ("2º de 2"), "Outros termos da matrícula", "Aval da gerência: Necessário" e "Onde está na fila") e
  `Termos_da_Matricula` (todas as O.S. de cada matrícula reincidente, com "Na fila faturável" e "Exige aval da gerência", para
  **conferir a reincidência pela matrícula**; o termo mais antigo aparece ali com "Não"). A grade da seção passou a ter 5 cards em
  "todos os meses" e 6 com mês escolhido (`data-cards`, 3+3 em CSS). **O card não tem legenda embaixo do número** (pedido do
  usuário, 19/10/2026, apontando "Termo que repete outro da mesma matrícula · só fatura com aval da gerência": "Tire isso"; `note`
  do `KpiCard` é opcional): **não recoloque**. A explicação da regra fica aqui, no Excel (aba `Resumo`, "Critério") e na linha
  "Reincidentes · só com aval da gerência" do card Total faturáveis. **Pendente de conferir com a base real** (se o 3º termo em diante deve
  mesmo exigir aval, e se o cancelado como ocorrência anterior bate com o que a gerência entende por reincidência).
- **Trocar a matrícula provisória pela real** (aba **Cadastro - VCG**; pedido do usuário, 21/10/2026: "Eu, todos os
  dias, tenho que editar as matrículas de venda que começam com 926, tanto no Forms como no Field. Teria algum jeito
  de eu editar no Forms e o painel já editar no Field?" e, à proposta de uma caixa no painel ("traz todas as
  matrículas que começam com 926, tanto do Forms como do Field, e é editada por ali mesmo; os arquivos baixados do
  painel trariam essa edição também"): "Pode fazer assim!"; depois, ao ouvir que a troca ficaria só no navegador
  dele: **"Deve trocar em todos os painéis que forem acessados. Não só no meu."**). **Como é**: a venda de ligação
  nova nasce com matrícula provisória (926…, 11 dígitos) e só vira matrícula real (9 dígitos, começando em 1) depois da
  tratativa; o número provisório não fica guardado em nenhum arquivo. Antes, quem fazia a troca corrigia a planilha
  do Forms E a do Field (se corrigisse só uma, o painel contava duas vendas: a chave é "mês + matrícula"). **Agora**
  há o painel **"Trocar a matrícula provisória pela real"**, na aba **Cadastro - VCG, logo abaixo dos cards (O.S. percorridas,
  Resultados do Forms, Base Faturável e Efetividade) e antes de "Produtividade e efetividade por equipe"**. **Primeiro foi posto na
  aba Vendas e Implantação e o usuário mandou mudar ("Apareceu, mas tem que ser na aba Cadastro - VCG. Mude para lá", 21/10/2026):
  não o ponha de volta lá.** O painel "Matrículas provisórias de venda" (idade das 926) **continua na aba Vendas e Implantação**; a
  caixa não sai na impressão (`data-no-print`) e é o componente
  (`components/provisional-matricula-editor.tsx`): lista **cada 926 das vendas VCG do Forms (resposta Faturável) e do
  Field (O.S. 313001 finalizada)** uma vez só (matrícula, onde está — Forms, Field ou os dois —, data, equipe,
  cidade), com um campo "Matrícula real" e o botão Salvar (ou Enter). **Só aceita 9 dígitos começando em 1**; avisa
  quando a matrícula digitada já pertence a outra venda ("vão contar como uma só", que é o efeito pedido quando um
  lado já foi corrigido na planilha); as já trocadas ficam numa lista recolhida, com quem trocou e Desfazer; a troca
  cuja 926 não aparece mais nos arquivos fica como "sem uso" e dá para Remover. A lista **não depende do filtro de
  mês** e aparece mesmo quando todas já foram trocadas. **Efeito**: a troca é aplicada **nas linhas do Forms e do
  Field antes de qualquer conta** (`applyMatriculaEdits` sobre `store.activities` e `store.forms`, na entrada de
  `prepared`, em `app/dashboard-client.tsx`; nenhuma conta lê as linhas cruas), então vale **em todas as abas, nos dois
  PDFs, no texto do WhatsApp e em todos os Excel**: Forms e Field viram uma venda só, o Consulta Cliente passa a achar a
  matrícula (a venda deixa de ser "Provisória" e cai onde realmente está: Social, Pendente de Tratativa, Faturada…) e
  ela sai da contagem das provisórias. O Excel das faturáveis ganhou a coluna **"Matrícula original (provisória)"**.
  **Os arquivos do OneDrive não são alterados** (o painel só lê; nenhuma conta nem Excel fora do painel vê a troca).
  **A troca é compartilhada** (decisão do usuário, "não só no meu"): o par "926… → matrícula real" (só os dois números,
  quem trocou e quando; **nenhuma linha de planilha, nenhum nome de cliente**) fica no servidor, no mesmo Durable
  Object do aviso de atualização, pela rota **`/api/matriculas-editadas`** (`worker.js`: GET lista, POST grava
  `{ original, real }`, DELETE desfaz `{ original }`; o servidor confere de novo os números e limita a 5.000 trocas).
  Cada painel confere o servidor a cada 30 s e ao voltar para a aba (`MATRICULA_EDITS_POLL_MS`), então a troca de um
  aparece para os outros em até ~30 s, sem recarregar a pasta. **Isto abriu uma exceção na regra "nenhum dado de
  planilha sai da máquina"**: saem só esses pares de números (autorizado pelo usuário em 21/10/2026); o resto das
  planilhas continua só no navegador. Uma cópia fica no `localStorage`
  (`painel-executivo-interior:matriculas-provisorias-trocadas`) para o painel abrir já com as trocas e para
  funcionar sem servidor: a troca feita com o servidor fora do ar fica **pendente** ("só neste navegador (envio
  pendente)") e é reenviada sozinha. Quem acessa o site grava e desfaz troca (a rota não tem proteção própria: vale a que o
  site já tiver na Cloudflare; com o Cloudflare Access ligado, "quem trocou" é o e-mail, senão "Usuário não identificado"). **Limites**: a troca vale
  para quem abrir o painel; planilhas lidas fora do painel (Power BI, outro Excel) seguem com 926; a lista só traz
  vendas VCG (as 926 do Comercial não entram); **só troca provisória por real** (não serve para corrigir matrícula
  digitada errada). **Não mude `isProvisionalConnectionNumber`/a lista sem lembrar que o painel "Matrículas
  provisórias de venda" (idade das 926) lê as linhas JÁ trocadas**: a 926 trocada sai daquela contagem de propósito.
- **Melhorias de leitura (21/10/2026)** (pedido do usuário, depois de eu varrer todas as abas e mostrar imagens do antes e do
  depois: **"Pode fazer os seguros. Não mexa no pdf."**). **Só a tela mudou: PDFs, texto do WhatsApp, Excel e contas ficaram
  como estavam** (`lib/summary-*.ts` e `lib/print-dashboard.ts` não foram tocados; um teste confere). (1) **Resumo
  executivo**: a **tabela de metas** (`data-goal-table`, `goalTableRows`: Frente · Realizado · Meta · A realizar · % da meta, uma linha
  por frente e o **Total** ao fim de cada indicador, que é a meta total do `Metas.xlsx` contra a soma do realizado das frentes; com uma
  frente filtrada não há Total) vem antes do gráfico único (`salesImplantationTrend`), e os gráficos por frente ficaram dentro do
  `<details data-goal-evolution>` **recolhido** ("Evolução mês a mês por frente"). (2) **Gráficos mensais com linha reta**
  (`type="linear"`, nada de `monotone`) e **mês corrente marcado "(parcial)"** com `ReferenceLine` tracejada (`currentMonthKey`,
  `trendMonthLabel`). (3) **"A realizar"** no lugar de "Faltam" nas frases de meta do painel (o PDF já dizia "A Realizar"). (4) **Cadastro -
  VCG**: O.S. percorridas, Resultados do Forms e Efetividade empilhados à esquerda e a Base Faturável na coluna larga à direita
  (`data-vcg-top`). (5) **Respostas do Forms**: só na tela, o texto livre **raro** (até 2 respostas e fora de `KNOWN_FORM_TYPES`)
  vira "Outros (N respostas diferentes)" (`groupFreeTextFormServices`); o Excel segue com todas as respostas. (6) Plural
  "implantações". **O que NÃO foi feito e depende de decisão do usuário** (não faça sem ele pedir): tirar "Percentual faturado por
  frente", os três rankings de cidade e a tabela "Desempenho e efetividade por equipe" / "Ranking de vendas por equipe" (repetem
  números), e mostrar "Revisão dos casos VCG" como tabela; ideias ainda em aberto: ritmo por dia útil, faixa "Atenção hoje" e variação
  contra o mês anterior.
- **Ajustes de 21/10/2026 depois das melhorias de leitura (feitas por outra conta)** (pedido do usuário, com o print da tabela de
  metas e dos cards da Resumo: "Fizemos mudanças no painel usando outra conta. Preciso que ajuste alguns pontos."):
  1. **Venda Outros Canais na tabela de metas** ("Faltou vendas de outros canais"): a tabela "Metas e realizado por frente" ganhou a
     linha **"Vendas · Outros canais"** (no dia ela ainda dizia "(fora do total)"; veja "Outros canais nos totais do painel") (O.S. do Atendimento do mês × a meta "Outros canais" do `Metas.xlsx`, 5 × 15 em
     out/26), **logo depois do "Vendas · Total"**. **Ela fica FORA do Total de vendas**, como no card e no selo da aba Vendas: o Total
     segue **Comercial + Faturável (VCG)** (197 × 280); **não some Outros canais nele sem o usuário pedir** (só os PDFs somam, 15/10/2026).
     A frente é a definição `salesOther` de `evolutionDefinitions` (`outsideTotal: true`; `goalTableRows` não a soma e a põe depois do
     Total; `attendanceClosingMonth` dá o mês de encerramento, o mesmo do card). Os gráficos mensais de `Evolução mês a mês por frente`
     ganharam o dela. Sem meta de Outros canais no `Metas.xlsx`, a linha mostra "Sem meta".
  2. **Sem legendas nos três cards da Resumo** ("Pode tirar essas legendas"): **Total de vendas, Implantações e Termos aplicados** não têm
     mais a linha abaixo do número ("out/26 · 142 Comercial + 55 Faturável · Outros 5 fora do total", "107 serviços · 155 VCG", "166
     Comercial · 27 VCG"). **Não recoloque.** Os dois cards de faturamento embaixo seguem como estavam.
  3. **Termos que não faturam** ("Temos que tirar eles da lista de termos faturáveis para que não fiquemos enviando eles para a comissão
     e eles sempre dando a mesma resposta"): o usuário mandou o Excel `Termos que não faturam.xlsx` (as colunas do Excel dos
     faturáveis mais "Status - Comissão", "Comparativo" e "Status - Hoje"), com **8 O.S.**: 9000001, 9000002, 9000003, 9000004, 9000005,
     9000006, 9000007 e 9000008 (7 com "SEM NILA" no Comparativo e a 9000001 com "LOTE - ATIVA" e "PROCEDENTE"; todas estavam em
     Liberados: 1 "Aguardando vencido" e 7 "Sem Status"). **A lista fica no código** (`lib/non-billing-terms.ts`, `NON_BILLING_TERMS`,
     chave = número da O.S.): `buildTermCases` marca o termo como **ISENTO** com o motivo **"Não fatura (análise da comissão)"**
     (`COMMISSION_NON_BILLING_REASON`), **por último na precedência** (Nome Genérico, Categoria Social e Situação da ligação continuam
     vindo antes, então nenhum termo que já era isento troca de motivo; um termo já FATURADO segue Faturado). Efeito, pelo mecanismo
     que já existia (`nonBillable`): **sai da fila faturável** (Total faturáveis, Liberados para faturar, Futuros, Reincidentes, Previsão e
     os Excel dessas listas, a fila de ação e a tabela "Faturáveis por mês de aplicação"), cai nos **Isentos** (cards, árvore dos
     termos, matriz do ciclo) e aparece como barra no gráfico **Motivos de Isenção**. **Os termos aplicados não mudam** (o termo foi
     aplicado, só não é cobrável) e o Excel traz "Isento: Sim" e o motivo. **Para incluir outro termo, o usuário manda o arquivo e a O.S.
     entra na lista** (não há leitura de pasta para isso; se ele quiser uma planilha na pasta do OneDrive, é outro pedido). O primeiro
     carregamento depois da atualização já traz o efeito; **sem novo `PARSER_VERSION`** (nada na leitura das planilhas mudou).
- **Tabela de metas separada por indicador (21/10/2026)** (pedido do usuário, com o print da tabela "Metas e realizado por frente": "Faça uma
  separação pois está tudo muito igual ao outro"): a tabela da Resumo (`data-goal-table`) ganhou uma **faixa de título por indicador**
  (`data-goal-group`: **Vendas** azul, **Implantações** verde, **Termos** violeta; `GOAL_GROUP_STYLES`, `goalGroupStyle`) com um respiro branco
  entre os blocos, uma **barra lateral colorida** em cada linha do bloco, e as linhas **não repetem mais o nome do indicador** ("Comercial",
  "Total", em vez de "Vendas · Comercial"; `goalRowLabel`, só na tela). (No mesmo dia Outros canais passou a somar no Total e a linha virou uma
  linha comum, veja "Outros canais nos totais do painel".) **Só o desenho mudou**: números, ordem das linhas, `goalTableRows` e os rótulos que ela devolve
  (usados nos testes e nos gráficos) são os de antes; PDFs, texto do WhatsApp e Excel não foram tocados. Não volte a uma tabela corrida sem
  separação sem o usuário pedir.
- **Outros canais nos totais do painel (21/10/2026)** (pedido do usuário, com os prints do card "Total de vendas 197" e da tabela de metas, onde
  Outros canais aparecia separado: **"Pode juntar vendas de outros canais nos totais igual ao pdf"**). **No painel, o Total de vendas passa a somar a Venda
  Outros Canais** (Comercial + Base Faturável + Outros canais, como o Total do PDF) **e a meta total de Vendas soma a meta de Outros canais** (200 + 80 + 15 =
  295). Vale em: o card **Total de vendas** da Resumo; a **tabela de metas** (Outros canais é uma linha comum antes do Total, sem "fora do total", e o
  Total soma as três: 202 × 295); os gráficos mensais e a evolução (`monthlyEvolution.salesTotal`); a **árvore das vendas** (a raiz soma as três
  partes, as cidades do Total incluem as de Outros canais, e o cartão de Outros canais diz "soma no total" em vez de "fora do total"; `buildSalesTree`
  confere Comercial + Base + Outros canais = Total); o **selo de meta** da aba Vendas ("Comercial 200 · VCG 80 · Outros canais 15 · Total 295", sem "Total
  geral"); a aba Conferências; o Excel (linha "Total de vendas") e o **texto do WhatsApp** (com a meta de Outros canais no `Metas.xlsx`, ele faz o mesmo
  que o quadro do PDF: Outros canais é uma linha, soma no Total e na meta, "Meta: Comercial 295 · Faturável (VCG) 80 · Outros canais 15 · Total 390";
  sem a meta, segue "Outros canais (fora do total)"). **Como está no código**: `otherInTotal = front === "all" ? otherSales : 0` (Outros canais é do
  Atendimento e não pertence a nenhuma frente do filtro, então só soma com todas as frentes), `fieldSales = commercial + vcgSales` (o que as equipes de
  campo venderam; "Vendas / dia" segue nele), `salesTotal = fieldSales + otherInTotal`; `goalTotalValue(entries, month, indicator, withOther = true)`
  soma a meta de Outros canais, e `withOther = false` dá só Comercial + VCG (a linha "Total" do `Metas.xlsx`, quando existe, manda nos dois casos). **O que
  NÃO mudou**: os **dois PDFs** (`lib/summary-report.ts` não foi tocado; a conta do painel entrega a eles só o que as equipes de campo venderam,
  `model.commercial + model.vcgSales`, e a meta `model.salesFieldGoal`, e o PDF soma Outros canais por conta própria na linha do quadro Resultado quando há a meta;
  a raiz da árvore do PDF 2 segue "TOTAL DE VENDAS 114" acima do quadro, que diz Total 116: ela foi mantida igual ao que o usuário já viu, e ele, ao ser
  avisado, respondeu **"Não precisa colocar no pdf"** (21/10/2026), então **a raiz fica em 114 e os PDFs não mudam**; só se ele pedir a raiz em 116 é um ajuste em `salesTreeForReport`), a **matriz "por dia"** (Outros canais não tem produção por dia; a meta do mês dela segue
  Comercial + VCG) e os rankings por cidade e por equipe ("Outros Canais não entram"). **Diferença com o PDF que sobra**: sem a linha "Outros canais" no `Metas.xlsx`
  o PDF soma só as equipes de campo (e diz "fora do total"), enquanto o painel soma sempre a venda de Outros canais; num mês assim a meta total do painel
  fica sem a parcela dele. A marca `outsideTotal` e a frente "fora do total" saíram do painel (`goalTableRows`, `EvolutionDefinition`, `GoalTableCard`).
- **Copiar Resumo** (texto do WhatsApp), em `lib/summary-text.ts`. **O botão "Baixar Resumo" (.txt) saiu do cabeçalho
  nas duas regiões** (pedido do usuário, 04/12/2026: "Pode tirar esse botão de baixar resumo tanto na lagos quanto na
  leste"; `downloadExecutiveSummary` saiu junto): **não recoloque**. Fica o Copiar Resumo, com o mesmo texto. Lê os mesmos
  dados do PDF (`summaryReportData()`), com os mesmos blocos de Vendas, Implantações e Termos, **mais o Cadastro e Venda VCG, que só o texto
  mantém** (saiu dos PDFs em 15/10/2026, junto com as matrizes por dia), e usa os mesmos
  formatadores e a mesma conta da meta (`lib/summary-format.ts`). **O texto é curto** (cerca de 30 linhas; eram cerca de 50), a
  pedido do usuário (09/10/2026: "Esse resumo está trazendo muito informação desnecessária…").
  **Só o texto ficou curto: o PDF voltou à versão anterior** (veja "PDF" abaixo), então o texto
  traz menos que o PDF: Resultado de cada serviço, valor total faturado, a situação do total das
  implantações e o bloco do VCG, **sem** a meta por dia útil, os termos por frente de serviço, a
  situação por frente, a quantidade de lançamentos/termos e a venda faturável aberta. O texto
  lê um subconjunto do que o PDF lê; ao mudar o texto, o PDF não muda junto.
- **Metas separadas** (pedido do usuário, 14/10/2026: "Separe as metas. Exemplo: Implantação:
  Serviços = 215 VCG = 270 Total Meta: 485. Faça em todos os lugares que aparecem as metas."): os
  lugares que mostravam só a meta total passaram a mostrar **a meta de cada frente e o total**, do
  mesmo `Metas.xlsx` (nunca um valor fixo): (1) o **selo de cada aba** (Vendas, Implantação e
  Termos; `components/goal-split-badge.tsx`, "Meta de Implantação (out/26): Serviços 215 · VCG 270 ·
  Total 485"; em Vendas as frentes são **Comercial e VCG**, nas outras **Serviços e VCG**); (2) o
  **cabeçalho das três matrizes "por dia"** (`DailyGoalMatrix`, "Meta de out/26: Serviços 215 · VCG
  270 · Total 485." e só depois a divisão pelos dias úteis); (3) o **texto do WhatsApp** (`*Meta:*
  Serviços 215 · VCG 270 · Total 485`). A frente sem linha na planilha diz **"sem meta"**, a de meta
  zero mostra 0 e, quando a planilha só traz a meta total do indicador, aparece **só o total**, como
  era. A meta de cada frente sai de `goalFronts`/`goalReferenceFronts` (a mesma que já alimentava a
  meta diária e os cards de meta do Resumo, que já eram por frente). **O PDF ficou de fora na
  primeira entrega** (o usuário tinha dito que não deu aval para mudar o PDF, 14/10/2026) e **depois
  ele pediu o PDF também** ("As metas no pdf devem aparecer separadas também!"); o **texto do
  WhatsApp continua curto** ("O texto continua curto"). No PDF: (a) o quadro **Resultado** de Vendas, Implantações e Termos ganhou as
  colunas **Meta · Comercial/Serviços**, **Meta · VCG** e **Meta · Total** — **depois substituído pelo
  "Modelo A" (15/10/2026, veja "A Realizar por frente" abaixo)**; (b) o banner de cada matriz "por dia"
  dizia "Meta de out/26: Serviços 215 · VCG 270 · Total 485 ÷ 22 dias úteis" — **saiu dos PDFs em 15/10/2026
  junto com as matrizes** (segue no painel). Tem de continuar em **uma página (PDF 1) e no máximo 2 (PDF 2)** (prévia com Playwright).
- **"A Realizar" por frente no PDF — "Modelo A"** (pedido do usuário, 15/10/2026, com o print do
  quadro Resultado de Vendas: "Me mostre um modelo que separa o que falta para atingir a meta de cada
  um. Aqui está tudo junto." e, vendo dois modelos, "Esse! Pode implementar nos dois PDF"): o quadro
  **Resultado** de Vendas, Implantações e Termos, **nos dois PDFs**, é **uma tabela com uma linha por
  frente e uma para o Total**, colunas **Frente · Realizado · Meta · A Realizar · A Realizar (%)**:
  "Comercial 93 · 295 · 202 · 68,5% / Faturável (VCG) 21 · 80 · 59 · 73,8% / Total 114 · 375 · 261 ·
  69,6%" (`goalRows`/`goalTable` em `lib/summary-report.ts`; as metas vêm do `Metas.xlsx` por
  `production.frontGoals`). No PDF 1, o "**Outros canais: N · fora do total**" fica numa linha embaixo
  do quadro de Vendas (`.outros`; antes era uma coluna); no PDF 2 ele já está no quadro ao lado da
  árvore. Regras: a **frente sem meta** diz "Sem meta" e fica sem "A Realizar" (—); a de **meta zero**
  mostra 0 e também fica sem "A Realizar"; planilha só com a meta total do indicador: as duas frentes
  dizem "Sem meta" e o Total segue completo; sem meta total, o Total diz "Sem meta". **O Total continua
  sendo a meta total menos o total realizado, como o painel conta**: se uma frente passa da própria meta
  (a linha dela diz "Meta atingida"), o que passou abate no Total e **a soma das linhas pode ficar acima
  do Total** (o usuário foi avisado e não pediu outra conta; se pedir, é decisão dele). O PDF 2 usa o
  mesmo quadro, mais baixo (letra e espaços menores) para **continuar em 2 páginas A4: meça com 30 dias
  de produção em cada matriz** (com o quadro "alto" o PDF 2 passava a 3 páginas). **No PDF 2 o quadro vai até a borda do bloco**
  (pedido do usuário, 15/10/2026, "Ajuste essas partes até o final da borda"): sem largura máxima, ocupando
  o que sobra ao lado do cartão "Venda Outros Canais", que tem a mesma altura do quadro (`.t-foot` com
  `align-items: stretch`). Fora esse quadro,
  nada mudou nos dois PDFs (conferido comparando o HTML de antes e o de agora). **O texto do WhatsApp
  não mudou** (a linha "A Realizar" dele segue a do total).
- **Meta das vendas de Outros Canais** (pedido do usuário, 15/10/2026, com o print do `Metas.xlsx`, que ganhou a
  linha "Venda | Outros Canais | 15" em set/26, out/26 e dez/26: "Coloquei nas metas também a meta de Vendas de
  Outros canais. Coloque no Painel e nos pdf"). É uma **frente própria, só de Vendas**: `GoalFront` ganhou
  "Outros canais" (`OTHER_CHANNELS_PATTERN`: "Outros Canais", "Outro canal", "Outros", em qualquer caixa; a linha
  que só diz "Outros Canais" também é de Vendas). **Erro de antes, corrigido**: o painel não conhecia a frente e lia
  essa linha como o "Total" da Venda, então a meta total de Vendas virava 15 (o PDF dizia "Total 114 · 15 · Meta
  atingida"). **`goalTotalValue` não a soma**: a meta total do painel segue Comercial + VCG (200 + 80 = 280 em
  out/26); `goalReferenceFronts.venda.other` leva a meta de Outros canais, à parte. Onde aparece:
  - **Painel, aba Vendas** (em 15/10 Outros canais ficava fora do Total de vendas; desde 21/10/2026 soma nele, veja "Outros canais nos totais
    do painel"): o selo "Meta de Venda (out/26): Comercial 200 · VCG 80 · Total 280" ganhava **"Outros canais 15 (fora do total)"** e **"Total geral 295"**
    (`other` do `GoalSplitBadge`, `data-goal-other` e `data-goal-general`), e o cartão **Venda Outros Canais** da
    árvore ganha "Meta 15 · A realizar 13 (86,7%)" ou "Meta atingida" (`otherGoal` do `SalesTreeView`).
  - **Nos dois PDFs** (`production.otherChannelGoal`), no quadro Resultado de Vendas: **Outros canais é uma linha
    comum, igual a Comercial e VCG** (pedido do usuário, 15/10/2026: "Não coloque outros canais separado nos pdf.
    Coloque como uma linha comum igual ao Comercial e VCG", depois de "E uma linha de total = 295"), **e o Total
    soma as três**: "Comercial 93 · 200 · 107 · 53,5% / Faturável (VCG) 21 · 80 · 59 · 73,8% / Outros canais 2 · 15 ·
    13 · 86,7% / **Total 116 · 295 · 179 · 60,7%**". Sem "fora do total", sem linha à parte e sem a frase solta
    "Outros canais: N" (PDF 1) nem o cartão ao lado do quadro (PDF 2). **Sem a meta de Outros canais no
    `Metas.xlsx`, os PDFs são os de antes** (Total 114, a frase/cartão "fora do total"). Sem a meta do Total, a linha
    de Outros canais segue e o Total diz "Sem meta".
  - **Diferença que o usuário tinha de saber** (resolvida em 21/10/2026, veja "Outros canais nos totais do painel"): nos PDFs o **Total de Vendas passou a ser 116** (com Outros canais) e
    a meta 295, enquanto o **painel** (árvore, "Total de vendas", Resumo, texto do WhatsApp) seguia **114** com Outros
    canais fora do total, e no PDF 2 a árvore do topo diz "TOTAL DE VENDAS 114" acima do quadro (Total 116). Foi o
    que o usuário pediu para os PDFs ("não separado"); alinhar o painel (Outros canais dentro do Total de vendas) ele pediu depois. O cabeçalho das matrizes "por dia" e o texto do WhatsApp **não mudaram** (a meta diária é de
    Comercial e VCG; o texto segue curto). O quadro do PDF 2 foi compactado (`padding: 0 6px; line-height: 1.15`)
    para a folha seguir em **2 páginas A4** (medido com 30 dias de produção em cada matriz, ~22 px de folga).
- **Serviços de Outros canais** (a "Venda Outros Canais": O.S. do Atendimento/loja; pedido do usuário, 15/10/2026:
  "Reveja as vendas de outros canais pois, tem mais do que o painel está mostrando", com quatro O.S. de out/26
  coladas — 109900073, 109900072, 109900071 e 109900070 —, duas delas do serviço 117007). A regra é a de sempre
  (Atendimento, `0-Executado`, Nº ligação preenchido, uma das 12 cidades, sem Atendentes A, B e C), mas a lista de
  serviços tinha só **117002 (3/4" asfalto), 117081, 117076, 117045 e 117006**, sem o **117007 (3/4" - TERRA, o par do
  117002)**, então o painel mostrava 2 das 4. **Agora são seis serviços**, com o **117007** (`OTHER_CHANNEL_SERVICES` e
  `OTHER_CHANNEL_SERVICE_CODES`); nenhum outro código entrou, e as demais regras não mudaram. **`PARSER_VERSION` 24**:
  a linha de Atendimento fora desses serviços é descartada já na leitura e nem chega ao cache, então a pasta tem de
  ser relida (o primeiro carregamento depois da atualização demora mais). O número da Venda Outros Canais sobe no
  painel, no PDF e na árvore; o Total de vendas do painel não mudava na época (Outros canais ficava fora dele; hoje soma). Se faltar outro
  código de serviço, é só acrescentar à lista (e subir a versão da leitura).
  **17/10/2026, "Porque Vendas de outros canais não está trazendo o número real? Investigue a fundo"**: o usuário
  colou a medida DAX "Vendas Outros Canais" do Power BI dele e seis linhas de Atendimento de out/26. Comparação
  regra a regra com `isOtherChannelAttendanceRow`: **ocorrência `0-Executado`, Nº ligação preenchido, as 12 cidades e
  os três usuários excluídos são iguais**; a diferença está na **lista de serviços**. A medida tem **nove** serviços e
  não tem o 117007; o painel tinha seis (os cinco da medida + o 117007) e **não contava o 117071, 117099, 117090 e
  117053** (SOCIAL asfalto, SOCIAL concreto, SOCIAL passeio e 3/4" com extensão), cujas O.S. eram descartadas já na
  leitura. **Agora são dez serviços** (os nove da medida + o 117007) e `PARSER_VERSION` 25 (a pasta é relida). Com as
  seis linhas coladas o painel conta 4 (as duas 117002 e as duas 117007) e a medida conta 2: **a medida não tem o
  117007, que o usuário pediu em 15/10**; se ele quiser que o painel bata com a medida, é só tirar o 117007 (e
  subir a versão). As linhas de retrabalho (117030, "RETRABALHO LIGAÇÃO NOVA ÁGUA") não são venda e não entram em
  nenhuma das duas. **Outras diferenças que o painel tem em relação à medida, sem mudança**: ele conta o mês pela
  **Data de Encerramento** (a medida não filtra data, o Power BI usa o calendário dele) e **tira a O.S. repetida**
  (mesma matrícula, mesmo serviço e mesma data de encerramento, `attendanceKey`), enquanto `COUNTROWS` conta toda
  linha, inclusive a de arquivos de Atendimento que se sobrepõem. O Excel do painel tem a aba `Outros_Canais` com as linhas
  contadas, para conferir uma a uma com o Power BI. **Apurado com o arquivo de Atendimento de
  out/26 que o usuário mandou no mesmo dia (69 linhas)**: todas executadas, de cidades do interior e dos serviços
  117002, 117007, 117045 e 117030. **63 foram emitidas por Atendente B**, excluída pelas duas regras:
  são o lançamento, no sistema, de vendas que as equipes de campo já fizeram (as observações dizem "VENDA
  FACTÍVEL", "RIORECIN-024", "RIOVCGVENIN 002", "O.S DE VENDA REALIZADA DIA …"), contadas na Venda comercial e na
  Base Faturável; **não as conte em Outros canais**. **As 6 restantes**: duas 117002 (109900072 e 109900070), duas
  117007 (109900073, que diz "VEIO EM LOJA E SOLICITOU UMA LIGAÇÃO NOVA", e 109900071) e duas 117030, de
  **retrabalho** (109900059 e 109900010, esta o retrabalho de uma venda de 06/10 que a Atendente B já lançou), que não
  são venda e ficam fora das duas regras. **Painel = 4, medida = 2**: a única diferença de out/26 é o **117007**,
  que a medida não tem (as duas O.S. 117007 são vendas de loja de verdade); os quatro serviços acrescentados em
  17/10 não aparecem nesse arquivo e não mudam out/26. Para o Power BI bater com o painel, é só acrescentar
  `"117007 - IMPLANTAÇÃO DE LIGAÇÃO DE ÁGUA 3/4"" - TERRA"` à lista da medida. **Cuidado com a grafia dela**: os
  quatro códigos novos estão escritos sem espaço no hífen ("117071-IMPLANTAÇÃO…") e as descrições do arquivo vêm
  com espaço ("117002 - IMPLANTAÇÃO…"); o `IN` do DAX compara o texto inteiro, então, se o sistema escrever esses
  quatro com espaço, a medida não os conta (o painel conta pelo código).
  **Decisão do usuário (17/10/2026, "Mantém o 117007 no painel")**: o **117007 fica** nos serviços de Outros
  canais; o painel segue com as dez linhas de serviço e **não se tira o 117007 para bater com a medida**. Quem
  ajusta a medida (acrescentar o 117007 à lista) é ele, no Power BI; nada muda no código nem em `PARSER_VERSION`.
  **Não tire o 117007** sem o usuário pedir.
  **Quem conta é o time externo, não o nosso (17/10/2026, "Tem que contar as implantações executadas e
  abertas pelo time externo e não o nosso time"; confirmou "Manter como está")**: a regra de hoje já faz isso,
  porque o "nosso time" é **Atendentes A, B e C** (`EXCLUDED_ATTENDANCE_USERS`, pelo **USUÁRIO EMITIU O.S.**),
  e a O.S. aberta por elas fica fora. **Não se exclui pelo USUÁRIO CONCLUIU O.S.**: as quatro O.S. de out/26 que
  o usuário quer contar (109900073, 109900072, 109900071, 109900070) foram abertas por balconistas e **concluídas
  pela Atendente B** no sistema (`EXECUTADO POR` é sempre "ORACLE FIELD SERVICE"); excluir quem concluiu derrubaria o
  card de 4 para 0. **Não mude a regra** sem o usuário pedir.
- **Pendentes da Venda Outros Canais (10/12/2026)** (pedido do usuário, com o `Analitico - acomp de solicitacao.xls` do
  Atendimento, de 01 a 10/12/2026: "Na aba Venda Outros Canais, preciso que traga as vendas que estão pendentes. Para isso, deve
  usar os mesmos critérios mas na coluna Nº DA PROGRAMAÇÃO as pendentes são as que estiverem com a frase "não programada" As que
  tiverem com uma numeração nesta coluna, na coluna OCORRENCIA_ENCERRAMENTO terá o status e na coluna OBSERVAÇÕES TÉCNICAS terá o
  motivo da não execução "Exoc". Se quiser, pode colocar esses dois status no balão desta aba e o motivo da exoc pode colocar dentro
  do + para que possa ser consultado quando necessário."). **Desde o mesmo dia, só na Leste e sem as Exoc** (pedido do usuário:
  **"Retire essa atualização de vendas de outros canais da árvore e do pdf. Não vamos implementar agora. E, na leste, coloque vendas
  de outros canais com essa atualização mas não precisa trazer as exoc´s"**): na Lagos a lista dos pedidos chega vazia
  (`otherChannelRequestRows` só com `ACTIVE_REGION === "leste"`), então **o cartão e o PDF da Lagos são os de antes dos pendentes**;
  na Leste a **Exoc não é pendente** (não conta, não aparece) e **saíram a lista "Exoc · motivo da não execução" do "+" e as
  observações técnicas da leitura** (traziam CPF e telefone; o código está no histórico do git, PR #217, se o usuário pedir de
  volta). Veja também "Venda Outros Canais da Leste pela pasta Atendimento". O texto abaixo é o da primeira entrega; onde ele fala
  da Exoc no cartão, na leitura e nos números do Interior, leia como histórico. **Regra** (`buildOtherChannelPending`,
  `otherChannelPendingKind`): o
  **pedido de Outros canais** é o de sempre menos a ocorrência (`otherChannelRequestRow`: serviços, Nº ligação, cidade e, só na Lagos,
  os três usuários excluídos pelo USUÁRIO EMITIU O.S.); a venda continua sendo o pedido **executado** (`otherChannelAttendanceRow` =
  `isExecutedAttendance` + `otherChannelRequestRow`), então **a Venda Outros Canais, o Total de vendas, as metas, os PDFs, o texto e
  o Excel não mudam**. O pedido não executado cai numa classe só: **Exoc** (OCORRENCIA_ENCERRAMENTO preenchida e diferente de
  "0-Executado": o status é ela e o motivo, as OBSERVAÇÕES TÉCNICAS), **Programada, aguardando execução** (número na programação e sem
  ocorrência; o usuário não falou dela, e no arquivo eram 5 na Leste; só aparece quando existe) e **Não programada** ("não programada"
  ou nada na programação, sem ocorrência). O mesmo Nº DO PEDIDO em dois arquivos vale pelo **arquivo mais novo**; a **matrícula vale
  pelo pedido mais recente** (DATA DO PEDIDO e, no mesmo dia, o número maior): o pedido novo toma o lugar da Exoc antiga, e o pedido
  executado depois de uma Exoc encerra a pendência. O mês é o da **DATA DO PEDIDO**; a cidade, a do filtro; **só com todas as
  frentes** (como a Venda Outros Canais no total). **Onde aparece** (`SalesTreeView`, `components/sales-tree.tsx`): no cartão da Venda
  Outros Canais da árvore das vendas, embaixo da meta, a caixinha **Pendentes N** (`data-other-pending`) com "Não programadas",
  "Programadas, aguardando execução" (só quando existe) e "Exoc (não executadas)"; o **"+"** do cartão abre as cidades (como antes) e,
  embaixo, **"Exoc · motivo da não execução"** (`data-other-exoc`): status, matrícula, cidade, pedido, data do pedido, data do
  encerramento e o motivo inteiro. Sem pendente o cartão é o de antes. Na Leste o cartão aparece também quando só há pendentes
  (`salesTreeFrontsShown(..., otherPending)`). **Leitura** (`PARSER_VERSION` 31): a leitura guarda o pedido de Outros canais executado
  ou não (`isOtherChannelAttendanceRowAtRead` = `otherChannelRequestRow` com as cidades de qualquer região) e as colunas Nº DO PEDIDO,
  DATA DO PEDIDO, Nº DA PROGRAMAÇÃO e OBSERVAÇÕES TÉCNICAS; **a observação técnica só fica na linha de Outros canais não executada**
  (`normalizedRow`, `OTHER_CHANNEL_NOTE_KEY`), cortada em 1.000 caracteres (ela traz dados pessoais, como CPF e telefone: fica só no
  navegador, como o resto das planilhas). **O .xls do Atendimento é texto**: o arquivo que o usuário mandou é texto separado por
  tabulação (windows-1252, fim de linha CR, sem aspas, com quebra de linha no meio do COMPLEMENTO), e o SheetJS o lia errado — a data
  "04/12/2026" virava 12 de abril (só o dia acima de 12 escapava) e o campo que começa com `"` ("\"SEDE CASA\"") abria uma citação que
  engolia as linhas seguintes (60.287 registros viravam 57.804). Agora `isTabSeparatedAttendanceText` reconhece o .xls/.xlsx em texto
  **com as colunas do Atendimento** (as de `classifyRows`) e `tabSeparatedTextSheet` o lê: uma linha por registro, tabulação entre as
  colunas, aspas como texto, a linha curta juntada à seguinte, valores como texto (a data passa pela `parseDate`, dd/mm). **As outras
  planilhas seguem pelo SheetJS**; se o usuário tiver outro relatório em texto com o mesmo problema, é outro pedido. Se as pastas de
  Atendimento já tinham arquivos assim, a Venda Outros Canais dos dias 1 a 12 de cada mês **pode mudar de mês** com a releitura (ia
  para o mês trocado). **Apurado com o arquivo de 01 a 10/12/2026**: Interior, pedidos de dez/26: 0 vendas de Outros canais, **3
  pendentes** (2 não programadas e 1 Exoc, "Retornar Depois", "LOCAL SEM REDE", matrícula 109900074, Cachoeiras de Macacu); Leste: 26
  vendas, **87 pendentes** (77 não programadas, 5 programadas e 5 Exoc: Suspenso 2, Cliente Impediu Execução, Duplicidade de Matrícula
  e Nada a Fazer no Local; nelas a observação é o texto do pedido, "FAVOR REALIZAR IMPLANTAÇÃO…", não um motivo). **Limite que o
  usuário tem de saber**: a situação é a do arquivo; o pedido que só está num arquivo antigo fica como estava nele até um arquivo
  novo trazê-lo (o relatório é por data do pedido).
- **Pendentes da Venda Outros Canais no PDF (10/12/2026)** (pedido do usuário, com o print do quadro Resultado de Vendas do PDF,
  Comercial 77 · Faturável (VCG) 20 · Outros canais 0 · Total 97: **"Coloque os pendentes no pdf de uma forma limpa"** e
  **"Eles não entram na conta"**). **Desde o mesmo dia só no PDF da Leste e sem a Exoc** (o usuário tirou os pendentes do Interior;
  veja o item anterior): na folha do Interior não há linha (o painel manda zero) e na da Leste a linha diz **"Pendentes de Outros
  canais 83 · 78 não programadas · 5 programadas — não entram na conta"** (só três contagens vão ao PDF: `total`, `notScheduled`,
  `scheduled`). O texto abaixo é o da primeira entrega. No quadro de Vendas dos PDFs, **na linha do título "Resultado", à direita**,
  uma linha pequena e cinza com a barra âmbar: **"Pendentes de Outros canais 3 · 2 não programadas · 1 Exoc — não entram na conta"**
  (`otherChannelPendingLine` em `lib/summary-report.ts`, `production.otherChannelPending`). Só as partes que existem (Não
  programadas, Programadas — no PDF sem o "aguardando execução", para caber — e Exoc), no singular ou no plural. **Não entram
  na conta**: o quadro, o Total, a meta e o A Realizar são os mesmos. **Só as quatro contagens vão ao PDF**: a Exoc com
  matrícula e motivo (que traz dados pessoais) fica no "+" do painel. Vale nos PDFs que usam o quadro (o "Baixar PDF" das duas
  regiões, o PDF 2 em paisagem e o "Baixar Interior + Leste"); sem Vendas (Leste sem venda) não há linha. **Sem pendente, o PDF é
  o de antes, byte a byte.** **Por que no título e não embaixo do quadro**: embaixo a linha somava ~16 px e o PDF 1 do caso mais
  pesado (13 frentes de termos e 5 equipes sem frente) passava de 1021 px para 1037 px, acima dos 1032 px da folha; no título ela
  não aumenta a altura (medido no Chromium: 1021 px com e sem a linha; PDF retrato em 2 folhas, paisagem em 2, interruptor em 1).
  No PDF em paisagem, em coluna estreita, a linha quebra entre as partes. O texto do WhatsApp e o Excel não mudaram.
- **Linha dos pendentes no PDF, mais enxuta (10/12/2026)** (pedido do usuário, com o print da linha: "Nessa parte do print deixe somente assim: Outros Canais  - Backlog 83"): a linha do quadro de Vendas da Leste diz só **"Outros Canais - Backlog 83"** (`otherChannelPendingLine`); saíram as partes (não programadas, programadas) e o "não entram na conta" (continuam fora da conta). O painel não mudou.
- **Card do faturamento das implantações** (aba Vendas e Implantação, dentro de "Situação das
  implantações finalizadas"; pedido do usuário, 14/10/2026: "o faturamento total deve estar em
  destaque"): o **destaque é o total faturado no período**, "Implantações Faturadas no Mês / R$
  198.670,59 / 65 lançamentos" (`model.billedValue` e `model.billed`), e **embaixo, menor**, o valor
  das realizadas no período ("Faturamento deste mês · implantações realizadas no período
  selecionado", `model.realizedBilledValue`). Antes era o contrário (as realizadas em destaque e o
  total na linha de baixo). O número é o mesmo; só a ordem e o tamanho mudaram. O card "Implantações
  Faturadas no Mês" da grade de cima (o do ícone de cifrão, com "N lançamentos · inclui implantações
  de outros meses") **saiu** (pedido do usuário, 14/10/2026: "Pode tirar esse card pois já tem lá
  embaixo"): o total fica só neste card em destaque; **não recoloque**. O card do mesmo nome no Resumo
  executivo continua.
- **Verificação cadastral do VCG** ("O que o time já converteu": cadastro feito, titularidade
  trocada, cadastro pendente, a cidade para comparar, a tabela por equipe e o Excel das pendentes)
  **mudou da aba Vendas e Implantação para a aba Cadastro - VCG** (pedido do usuário, 14/10/2026:
  "Mude o card do terceiro print para a aba Cadastro - VCG"); fica depois do bloco "Produtividade
  e efetividade por equipe" / "Melhorias e faturáveis consolidados". O conteúdo é o mesmo e segue
  condicional (só aparece quando há matrícula tocada pelo VCG).
- **Serviços × VCG dos termos**: pela **equipe** (prefixo do `Recurso`), nunca
  pelo código do serviço (`termFrontForTeam`, em `lib/service-fronts.ts`). O
  código 110013/210013/310013 só decide se a linha é um termo. Por isso o card
  VCG e a linha "VCG Rio Bonito" da tabela por frente são o mesmo número.
- **Frente de serviço dos termos**: `lib/service-fronts.ts`, a mesma tabela
  Nomenclatura → Frente do repositório `analistafjp-design/pos-corte`
  (prefixo do `Recurso`, o mais longo vence). Equipe sem prefixo fica em
  "Não mapeada".
  **Nomenclaturas novas (21/10/2026)** (pedido do usuário, com o "Arquivo Logins Equipes - Interior": "algumas
  nomenclaturas mudaram e precisamos atualizar. As que não tiver nada, não precisa mexer."): a tabela ganhou **4 prefixos**
  (de 52 para **56**) e **os antigos ficam**, porque os arquivos de meses anteriores ainda trazem os nomes de antes. Cada
  prefixo novo tem a frente do tipo de serviço das 32 equipes do arquivo: **RIOCERIN → RIOCRSIN** (Corte - Religa,
  16 equipes), **RIOPCRIN → RIOPCDIN** (Pós Corte, 5 equipes mais 4 marcadas "CRIAR", que já nascem com o nome novo) e
  **RIOPCRNT → RIORCDIN** (5) **e RIORCSIN** (2). **Desde 04/12/2026, RIORCDIN e RIORCSIN são Recuperação de Cortados**
  (pedido do usuário, com a lista "Equipes Recuperação de cortados" — RIORCDIN-001 Itaocara, 002 a 004 SFI, 005 Casimiro,
  RIORCSIN-017 SFI e 018 Itaocara: "Inclua essas equipes que são de Recuperação de Cortados entre as frentes no Interior
  Lagos"); o termo aplicado por elas sai de Fiscalização e vai para Recuperação de Cortados na tabela "Termos aplicados por
  frente de serviço" (os cards Serviços/VCG não mudam). **Não as devolva para Fiscalização sem o usuário pedir.** Histórico:
  de 21/10 a 04/12/2026 elas foram **Fiscalização**: primeiro pus a frente do prefixo antigo (RIOPCRNT é Recuperação de Cortados na tabela do
  Pós-Corte), mas o usuário mandou as colunas "Nomenclatura nova" e "Tipo serviço executado" do arquivo, onde essas equipes
  são FISCALIZAÇÃO ("Vistoria de irregularidade"), e a frente de cada nomenclatura nova é esse **tipo de serviço** (CORTE E RELIGA
  = Corte - Religa, PÓS CORTE = Pós Corte, FISCALIZAÇÃO = Fiscalização). O nome antigo RIOPCRNT segue Recuperação de Cortados
  (os meses anteriores ainda o trazem). **Nenhuma outra linha da tabela foi mexida** (o arquivo não trazia mais nada). O efeito é nos
  Termos aplicados por frente de serviço: o termo aplicado por RIOCRSIN-009, por exemplo, deixa de cair em "Não mapeada". Os
  cards Serviços e VCG dos termos não mudam (a equipe nova também é Serviços). **Se uma equipe do arquivo precisar de outra
  frente, é só trocar a frente do prefixo na tabela.**
  **Equipes da Interior Leste (03/12/2026)** (pedido do usuário, com o "Grupo de equipe x Projetos" e de novo o "Arquivo
  Logins Equipes - Interior": "só crie essas equipes aí que eu te enviei e as que já existirem é só descartar"): a tabela
  ganhou os **11 grupos de equipe da Leste** (de 56 para **67**; depois, com as equipes vistas nas atividades da Leste — RIORCDLT e RIORCSLT em Recuperação de Cortados e RIOVCGEXTLT, RIOVCGVENLT, RIOVCGCALTLT, RIOVCGVARTLT e RIOVCGIAGLT em **VCG Leste** —, **74**), com a frente da coluna **"Projeto Frente Descrição"** do
  arquivo, sem tradução: RIOCRSLT e RIOCRDLT **Corte**; RIOHDDLT e RIOHIDLT **HD - Deslocamento**; RIOFSCLT **Fiscalização de
  Ativos**; RIOPCRLT e RIOPCDLT **Pós Corte**; RIORCDNT e RIORCSNT **Recuperação de Cortados**; RIOCMSLT e RIOCMDLT
  **Religação**. Nenhum casa com prefixo da Lagos, então **nenhum número da Interior Lagos muda**. O arquivo Logins não trouxe
  nada novo (as quatro nomenclaturas e as antigas já estavam na tabela) e foi descartado.
  **Frentes da Leste revistas (04/12/2026)** (pedido do usuário: "RIOCERLT = CORTE E RELIGA faça a união de Corte e Religação
  para Corte e Religa. RIOHIDTLT = HIDROMETRIA faça a união de Hd deslocamento para Hidrometria. RIOTDLT, STDLT e STSLT =
  SETORIZADA. RIOGCLT = GRANDES CLIENTES. Veja equipes que ainda estão não mapeadas, encontre um padrão nas ordens de serviços
  executadas e aloque se der em alguma frente."): (1) **Corte e Religa** = RIOCERLT + as de Corte (RIOCRSLT, RIOCRDLT) e de
  Religação (RIOCMSLT, RIOCMDLT); as frentes "Corte" e "Religação" saíram (o nome é o do usuário, "Corte e Religa"; a Lagos segue
  "Corte - Religa"). (2) **Hidrometria** = RIOHIDTLT, RIOHIDTCS + as de HD - Deslocamento (RIOHDDLT, RIOHIDLT). (3) **Setorizada**:
  RIOSTDLT e RIOSTSLT (nos arquivos; o usuário escreveu "STDLT e STSLT") e RIOTDLT (como ele escreveu). (4) **Grandes Clientes**:
  RIOGCLLT e RIOGCLLNT (nos arquivos) e RIOGCLT (como ele escreveu). (5) **As não mapeadas, pelo padrão das O.S.** (atividades da
  Leste de jan a nov/26, os arquivos mensais que entreguei): repavimentação e reaterro (RIOCALT*, RIOAFQ*, RIOPAVEXTT*, RIOCABLT) →
  Pavimentação; RIOCOMLT → Serviços - Comerciais; RIOCMMCM (vendas 113001/213001) → Venda; reparos, adutora, solda, vazamento
  geofonado (RIOMNT*, RIOMLTLT, RIOMLH*, RIOMTP*, RIORVG*) → Manutenção; RIOLTRLT → Leitura; caminhão pipa e falta de água/pressão
  (RIOCPALT, RIOCPATCS, RIOSALLT, RIOMNBLT, RIOMNBLLT, RIOOPENT) → Operação; RIOESG* → Esgoto; RIORECTLT → Recadastro; RIOCOBLT →
  Cobrança; RIOPROG*, RIOIACLT, RIOIAGTLT → Serviços; RIOEXTTLT → Extensão de Rede; e **três frentes novas**: **Combate a Perdas**
  (geofonamento: RIOAPG*, RIOVOP*, RIOGEONT), **Corregedoria** (RIOCCOLT, RIOCOR*) e **Triagem** (RIOTRVLT, RIOTRVTLT). Ficaram sem
  frente RIOCADCS (viabilidade técnica), RIOLAB, RIOIAGLT, RIOESF*, RIOOFC e duas VCG com 1–2 O.S. (0,09% das O.S.). Nenhuma das
  novas é VCG (o termo delas conta em Serviços). A tabela tem **147 prefixos**. Muda a tabela "Termos aplicados por frente de
  serviço" (e o PDF, que a lê) da Leste; os cards Serviços/VCG não mudam. **Se o usuário discordar de uma alocação, é só trocar a
  frente do prefixo** (não foi conferida com ele uma a uma). **Equipes de fora do Interior na Lagos (07/12/2026)** (pedido do
  usuário: **"RIOCOBB1-040, RIOCOBB1-057, RIOGCLNT-005, RIOGCLNT-006, RIOGCLNT-008. Vamos mapear essas equipes no painel da lagos
  também. Não são daqui mas vieram fazer serviços aqui. Pode atrelar a suas frentes"**): **RIOCOBB1 → Cobrança** e **RIOGCLNT →
  Grandes Clientes** (a frente do nome, como RIOCOBIN/RIOCOBLT e RIOGCLLT/RIOGCLLNT); saem de "Não mapeada" na tabela "Termos
  aplicados por frente de serviço" (e no PDF, que a lê). Nenhuma é VCG (o termo delas segue em Serviços). A tabela tem **149
  prefixos**; vale nas duas regiões (a tabela é uma só). O botão para trocar entre
  **Interior Lagos e Interior Leste** foi feito no mesmo dia (veja "Interior Lagos × Interior Leste").
- **Recuperação de Cortados como frente própria dos Termos (04/12/2026)** (pedido do usuário: "No painel da lagos, Separe do
  time de serviços o que for de Recuperação de cortados e abra essa nova frente na árvore e no resumo da tela inicial"; às
  perguntas: **"Só nos Termos"** e **"A meta do recuperação de cortados é 90 para este mês de dezembro"**; no mesmo dia ele
  mandou o `Metas_Leste.xlsx`, que já traz "Termos | Recuperação de Cortados | 30", então vale **nas duas regiões**). As equipes
  são as da frente "Recuperação de Cortados" da tabela de frentes (`isRecoveryTeam`/`RECOVERY_FRONT` em `lib/service-fronts.ts`:
  RIORCDIN, RIORCSIN e RIOPCRNT na Lagos; RIORCDLT, RIORCSLT, RIORCDNT e RIORCSNT na Leste). **Onde aparece**: (1) a **árvore dos
  termos** da aba Termos ganha o ramo **Recuperação de Cortados** (âmbar, entre Serviços e VCG; `buildTermTree` com `recovery`,
  `BRANCH_STYLES.recovery`), e Serviços fica sem ele; (2) a **tabela de metas do Resumo** ganha a linha "Recuperação de Cortados"
  nos Termos (`termsRecovery`, Serviços sem ela, e o Total soma as três); (3) o **selo de meta da aba Termos** ("Serviços ·
  Recuperação de Cortados · VCG · Total"). **A meta vem do `Metas.xlsx`** (nunca do código): a frente nova é lida da linha
  "Recuperação de Cortados" (`goalFront`; antes ela caía no **Total** de Termos, o que faria a meta total da Leste virar 30) e entra
  no total. **Para a Lagos mostrar os 90, o usuário põe a linha "dez/26 | Termos | Recuperação de Cortados | 90" no Metas.xlsx**;
  sem ela, a linha diz "Sem meta". **Não mudou**: Vendas e Implantações; `termFrontForTeam` (Serviços × VCG: o card VCG e os
  cards de Serviços × VCG de outras abas seguem com a Recuperação dentro de Serviços).
  **Em todo lugar dos Termos desde 07/12/2026** (pedido do usuário, com o print do quadro Resultado dos Termos no PDF, Serviços 60 ·
  VCG 1 · Total 61: **"Está faltando o Recuperação de cortados no resumo por frente. Veja onde mais está faltando e insira."**): a
  frente ganhou linha própria, entre Serviços e VCG, também (1) no **quadro Resultado dos Termos nos dois PDFs** (e no arquivo
  Lagos + Leste, que usa o mesmo quadro): "Serviços · Recuperação de Cortados · VCG · Total", com Realizado, Meta, A Realizar e %
  de cada uma; o **Total não muda** (ela já estava nele) e Serviços passa a ser **sem ela** (`SummaryFrontSplit.recovery`,
  `SummaryFrontGoals.recovery`, `RECOVERY_LABEL` em `lib/summary-format.ts`; sem `recovery` nos dados o quadro é o de antes);
  (2) na **árvore dos termos do PDF 2**, que agora é a mesma da aba (`treeForReport(model.termTree, …)`, nó âmbar `.t-node.recovery`;
  o `termTreeReport` de dois ramos saiu); (3) no **texto do WhatsApp** (linha "Recuperação de Cortados" e a meta dela na linha da
  Meta); (4) na **matriz "por dia" dos Termos** (linha âmbar claro `MATRIX_PALETTE.recovery`, com a meta diária dela; `recoveryLabel`
  em `DailyMatrixInput`, só os Termos o passam; Vendas e Implantações seguem com duas linhas); (5) no **Excel** (abas de resumo:
  "Comercial" dos Termos sem ela e a linha "Recuperação de Cortados"). A meta de Serviços **não leva mais** a dela
  (`termGoalsWithRecovery` saiu): cada frente tem a sua, do `Metas.xlsx`. `model.termRecovery` é o ramo dela na árvore da aba.
  Medido com Playwright: PDF 1 em 1 folha e PDF 2 em 2, também com 13 frentes de termos.
  **Arquivo de metas com o nome da região (04/12/2026)**: o usuário mandou `Metas_Leste.xlsx`, na pasta `Leste/Metas Leste`, e o
  painel só reconhecia `Metas.xlsx`; agora `isGoalsFile` aceita "Metas", "Metas Leste" e "Metas Lagos" (xlsx, xlsm, xls, csv), e a
  pasta decide a região. **`PARSER_VERSION` 27** (o arquivo já guardado como "Não reconhecido" é relido). O arquivo dele tem a
  última linha com o mês como data (01/12/2026) e as outras como "dez/26": as duas formas são lidas.
- **Interior Lagos × Interior Leste (03/12/2026)** (pedido do usuário: "vamos criar o botão para mudar o painel… Esse painel
  que já existe deixa como interior Lagos… o outro botão… vai fazer o dashboard da Leste"; sobre a pasta: "Ela terá uma pasta
  própria, mas dentro… da pasta dashboard executivo também… quando encontrar a pasta da leste, ele vai carregar os arquivos da
  leste somente lá"; o print mostrou **Dashboard Executivo Interior › Interior › Leste**). **Como é** (`lib/regions.ts`):
  - **Uma pasta conectada para as duas regiões.** O arquivo que está **dentro de uma pasta cujo nome tem a palavra "Leste"**
    (em qualquer nível; só as pastas contam, não o nome do arquivo; "Nordeste"/"Celeste" não valem; conectar direto a pasta
    "Leste" põe tudo na Leste) é **só da Leste**; **todo o resto é da Lagos, como sempre foi** (`regionOfPath`,
    `filesForRegion`, aplicados em `collectDirectoryFiles` e na escolha de arquivos sem a File System Access API). Assim a Lagos
    **deixa de ler** a subpasta Leste (a Leste tem o seu `Metas.xlsx`, as suas atividades etc.).
  - **Botões "LAGOS" e "LESTE" no cabeçalho** (`data-region-switch`, `REGION_BUTTON_LABELS`; pedido do usuário, 03/12/2026:
    "Coloque nos botões somente LAGOS e LESTE"), no lugar do rótulo "Interior Lagos"; o nome inteiro segue no `aria-label`, no
    rodapé, no título da Leste e no PDF. A escolha fica no navegador (`painel-executivo:regiao`).
  - **Trocar não recarrega** (pedido do usuário, 03/12/2026: "Toda vez que eu mudar de superintendência vai carregar novamente?
    Isso é chato"): o painel de cada região é montado **na primeira visita e fica montado, escondido** (`<div hidden>`,
    `visitedRegions`, `MemoRegionDashboard`), então voltar a uma região já aberta é instantâneo, sem reler a cópia nem refazer as
    contas. **O painel escondido fica parado**, porque as listas de cidades (`INTERIOR_CITY_*`) e o banco da cópia são os da região
    na tela: `useRegionVisible`/`visibleRef` barram a leitura da pasta (`autoSyncFolder` devolve "deferred"), o aviso
    compartilhado, a conferência das trocas de matrícula e até o botão "voltar ao topo"; a troca de matrícula que chega com ele
    escondido só entra no estado quando ele aparece (`pendingMatriculaEditsRef`), e ao aparecer ele confere a pasta, como ao
    voltar para a aba do navegador. **As duas regiões carregam juntas desde 04/12/2026** (pedido do usuário: "Quando
    carregar, poderia carregar os dois juntos"): a região na tela abre primeiro e, quando termina de abrir (o `finally` da
    abertura chama `markRegionReady`), a outra é montada escondida e abre a cópia dela e confere a pasta, sem o usuário
    clicar (uma depois da outra, para não somar o pico de memória das duas leituras). Para isso o painel escondido passou a
    poder fazer contas: **cada render de `RegionDashboard` começa com `activateRegion(region)`** e um `useLayoutEffect` sem
    dependências devolve a região da tela depois de cada commit; `applyDataStore`, `summaryReportData`, as exportações e o
    efeito do fechamento mensal também fixam a região do painel; `regionCacheDb(region)`, `getCachedDashboard(region)`,
    `syncDashboardCache({ region })`, `closedImplantationStorageKey(rootName, region)` e `collectDirectoryFiles(handle,
    region)` recebem a região do painel (nunca a da tela); e a leitura das planilhas não depende mais da região: o
    Atendimento é filtrado na leitura com as cidades de **qualquer** região (`isOtherChannelAttendanceRowAtRead`,
    `isAnyRegionCity`) e, na conta, com as da região (`isOtherChannelAttendanceRow`), então nenhum número mudou. **Ao pôr
    código novo que use as cidades (`isInteriorCity`, `INTERIOR_CITY_*`, `ACTIVE_REGION`) fora do render (efeito, clique,
    leitura assíncrona), fixe a região do painel antes** (`activateRegion(region)`). O painel escondido continua sem
    conferir a pasta e o servidor sozinho (`visibleRef`). Os dois painéis na memória custam mais que um. Cada uma tem a sua cópia dos dados (banco
    `painel-executivo-interior` para a Lagos, o de sempre, e `painel-executivo-interior-leste` para a Leste; a pasta conectada
    fica sempre no da Lagos), o seu fechamento mensal (chave com `:LESTE`) e a sua atualização automática. O botão fica
    desligado enquanto o painel lê a pasta ou gera PDF/Excel. A primeira abertura da Leste lê a pasta dela; ao recarregar a
    página, abre pela cópia.
  - **Só lê a pasta se ela mudou** (pedido do usuário, 03/12/2026: "Ele só deve ler se houver alguma mudança nas pastas"). Ao
    abrir, os dados salvos aparecem na hora ("Abrindo dados salvos..." é só a cópia do navegador) e a pasta é conferida **em
    silêncio** (sem "carregando" nem botões travados): a assinatura da pasta da região (caminho, tamanho e data de cada planilha,
    `folderSignature`) é comparada com a da cópia guardada (`cachedFolderSignature`). **Igual: nada é lido** ("Tudo em dia ·
    nenhum arquivo novo ou alterado na pasta"). Diferente: espera a pasta parar de mudar (5 s, `detectStableFolderChange`) e lê
    **só o que entrou ou mudou** (`loadFiles` reaproveita o resto); só aí aparece o carregando. Vale também para a conferência de
    minuto em minuto e para a volta a uma região (`autoSyncFolder` não mexe mais em `loading`). Cada painel lê a pasta com a
    região dele (`collectDirectoryFiles(handle, region)`), e o painel que ficou escondido no meio da conferência não lê.
  - **Cores** (**histórico: desde 07/12/2026 valem as "Cores no padrão da empresa", logo abaixo**; pedido do usuário, 03/12/2026: "Temos que diferenciar as cores de um painel para o outro. O interior pode deixar
    como está"): a **Lagos não mudou** (azul-marinho e verde-água); a **Leste é ameixa (roxo escuro) com lilás**:
    cabeçalho, ícone, botões LAGOS/LESTE, aba ativa e fundo em `REGION_THEMES` (`lib/regions.ts`), e os títulos, botões,
    cabeçalhos de tabela e quadros claros de marca em `app/globals.css` (`[data-region-theme="leste"]`, fora das camadas do
    Tailwind). Os gráficos e as cores das frentes (Serviços/Comercial azul, VCG verde) **não mudam** nas duas. **Aba ativa
    com o mouse em cima (04/12/2026)**: o texto sumia na Leste ("quando o cursor do mouse está em cima do botão as palavras
    não ficam visíveis no painel da leste"), porque a regra da Leste que pinta de roxo o `hover:text-[#0B3B66]` vale mais que
    o `data-[state=active]:text-white` do Tailwind; agora ela tem `:not([data-state="active"])`. **Ao trocar mais uma cor de
    marca na Leste, confira o estado ativo e o do mouse** (a regra da Leste, fora das camadas, ganha das variantes).
  - **Cores no padrão da empresa (07/12/2026)** (pedido do usuário, com a tabela de cores de cada superintendência: **"preciso que
    padronize as cores deste dashboard para que fique igual aos de outros setores da empresa… utilize somente as cores principais
    sem perder o estilo que já existe em nosso painel. Antes de implementar, coloque prévias das abas aqui para validação."**; viu
    as prévias de todas as abas e respondeu **"Aprovado, pode publicar e aplicar nos PDFs também"**). No lugar do azul-marinho/
    verde-água da Lagos e do ameixa/lilás da Leste: **Lagos = Interior (padrão)**: faixa do topo em degradê 135° #0B2447 → #14375E →
    #1B4A76, azul-marinho **#102840** (abas, botões, títulos, cabeçalho das tabelas, linha de Total, borda de cima dos KPIs) e azul
    **#176B9C** (2ª linha do cabeçalho, fim do degradê da aba ativa); **Leste**: faixa #0E7482 → #16A5B8, **#0E7482** (abas,
    botões, títulos, linha de Total), **#16A5B8** (cabeçalho das tabelas, borda dos KPIs) e **#118A9B** (2ª linha do cabeçalho).
    Comuns: fundo **#F3F6F9**, texto **#1F2D3D**, fundo claro **#E7F0F6**, linhas **#DBE4EC**. **Como está no código**: a tela usa as
    cores do Interior nas classes (`text-[#102840]`, `bg-[#102840]`, hover `#0B1E30`, `bg-[#E7F0F6]`) e `app/globals.css` troca pelas
    da Leste em `[data-region-theme="leste"]`; as variáveis `--cabecalho-tabela`, `--cabecalho-tabela-2`, `--linha-total` e
    `--topo-kpi` (por região) pintavam (até o fim do mesmo dia; veja "Tabelas do painel como eram antes") **o cabeçalho de toda tabela** (menos a matriz "por dia", `data-heat-matrix`), **as linhas de
    Total** (`data-total-row`) e **a borda de cima dos KPIs** (`.dashboard-kpi-card`); faixa, abas e fundo em `REGION_THEMES`. O botão
    **LAGOS | LESTE** aceso é branco com a letra na cor da região; o **"Atualizar dashboard"** é branco; o **"Baixar Lagos + Leste"**
    vai do azul #176B9C ao ciano #16A5B8 (letra branca). **Ícone da aba** (`public/favicon.svg` e `public/favicon-leste.svg`,
    `regionFaviconHref`): "PI" na gota azul sobre o azul-marinho no Interior e "L" branco sobre #16A5B8 na Leste; troca com a região.
    **PDFs** (**desde o mesmo dia só no topo; veja o item seguinte**) (`lib/summary-report.ts`): as mesmas cores por variáveis (`main` = Interior, `main.leste` = Leste; `<body class="leste">`
    pinta a barra do alto): cabeçalho da folha com a faixa em degradê e o título branco, a etiqueta LAGOS/LESTE numa caixa branca
    com a letra da região, cabeçalho das tabelas e linha de Total cheios, títulos e números na cor da marca; no arquivo Lagos +
    Leste o interruptor e a barra "RESUMO LESTE" usam o ciano. **O lilás do PDF da Leste saiu.** Medido com Playwright: PDF 1 em
    1 folha e PDF 2 em 2, também com 13 frentes de termos. **Não mudaram**: as cores dos gráficos e das frentes (Serviços azul, VCG
    verde, Recuperação âmbar), as faixas Vendas/Implantações/Termos da tabela de metas, o verde de Implantações e o violeta de
    Termos nos PDFs, os tons de alerta (o usuário pediu só as cores principais: zebra e laranja do padrão não foram aplicados).
    Ao pôr uma cor de marca nova na tela, use as do Interior e confira a regra da Leste (e o estado ativo e o do mouse).
  - **PDFs: cor nova só no topo, "Interior" no lugar de "Lagos" e Comercial sem dado fora (07/12/2026)** (pedido do usuário,
    com os prints dos PDFs do Interior e da Leste com as tabelas pintadas e o print do PDF de antes: **"Volte as cores que eram
    antes nos quadros e deixe essa cor nova somente nos topos. E, Mude de Lagos para Interior. E, comercial não precisa aparecer
    pois não tem nenhum dado."**). (1) **Nos PDFs a cor da região fica só no topo**: a barra do alto (azul-marinho #102840 no
    Interior, ciano #0E7482 na Leste), o cabeçalho da folha (faixa em degradê com o título branco e a etiqueta numa caixa branca) e,
    no arquivo das duas regiões, o interruptor e a barra "RESUMO …". **Os quadros voltaram às cores de antes, iguais nas duas
    regiões**: cabeçalho das tabelas claro (#f8fafc, letra #64748b), linha de Total em negrito com uma linha em cima (sem
    preenchimento), títulos e números em #0b3b66, Vendas com a faixa #eef4f9, árvores do PDF 2 como antes. As variáveis
    `--cabecalho-tabela` e `--linha-total` saíram do PDF (ficam `--marca` e `--topo`). **O painel não mudou** (o usuário mostrou só os
    PDFs; na tela os quadros seguem com o cabeçalho e o Total na cor da região, como na prévia aprovada). (2) **"Lagos" virou
    "Interior"** em tudo que aparece: botão do cabeçalho **INTERIOR | LESTE** (`REGION_BUTTON_LABELS`), `REGION_LABELS.lagos =
    "Interior"` (rodapé "Painel Executivo Interior"), etiqueta do PDF **INTERIOR**, interruptor e barra "RESUMO INTERIOR" do arquivo
    das duas regiões, o botão **"Baixar Interior + Leste"**, os nomes dos arquivos (`Resumo_Executivo_Interior_…`,
    `Resumo_Executivo_Arvores_Interior_…`, `Resumo_Executivo_Interior_e_Leste_…`), o título da aba do navegador e o nome do
    aplicativo instalado ("Painel Executivo Interior"). **No código a região segue com o id `lagos`** (pastas, cache, chaves): só o
    nome mostrado mudou. (3) **Leste: Comercial sem dado não aparece no quadro de Vendas dos PDFs** (`hideEmptySalesFronts`, que o
    painel manda só na Leste): a linha Comercial some quando não há venda comercial nem meta comercial maior que zero, e "Outros
    canais" (a linha "fora do total" e o cartão do PDF 2) some sem venda nem meta; o nó Comercial da árvore do PDF 2 também, e o
    nó da Base lá se chama "Venda VCG" (`lesteSalesTree`), como na tela. O Total não muda. Medido com Playwright: PDF 1 em 1 folha e
    PDF 2 em 2, também com 13 frentes de termos.
  - **Tabelas do painel como eram antes e Comercial/Outros canais sem dado fora da tabela de metas da Leste (07/12/2026)**
    (pedido do usuário, com os prints da tabela "Metas e realizado por frente" do Interior e da Leste pintadas: **"Deixe essa parte
    como era antes. E, Comercial e outros canais não precisam aparecer pois estão sem dados."**). (1) **Na tela, o cabeçalho das
    tabelas e as linhas de Total voltaram a ser como antes do padrão de cores** (cabeçalho claro com a letra cinza e Total em
    negrito sobre o fundo cinza-claro): saíram de `app/globals.css` as regras de `thead` e de `[data-total-row]` e as variáveis
    `--cabecalho-tabela`, `--cabecalho-tabela-2` e `--linha-total`. Vale para todas as tabelas, como nos PDFs ("deixe essa cor nova
    somente nos topos"). **Ficam com a cor da região**: a faixa do topo, as abas, os botões, os títulos, a borda de cima dos KPIs e o
    que já era colorido antes (a tabela "Mês de aplicação × mês de faturamento" dos Termos). A marca `data-total-row` segue nas
    linhas (não pinta nada). (2) **Leste: Comercial e Outros canais sem venda e sem meta maior que zero saem da tabela de metas e
    dos gráficos da evolução** (`isEmptyLesteSalesFront`, aplicado em `shownGoalCards` só na Leste); o Total de Vendas é o mesmo
    (as linhas que saem são zero). Com venda ou meta, voltam. O Interior não mudou.
  - **Consulta Cliente da Leste (07/12/2026)** (pedido do usuário, com `Consulta_Cliente.xlsx` de São Gonçalo, na pasta
    `Leste\Consulta Cliente - Leste`: "Esse consulta cliente é de são gonçalo onde o vcg da leste atua. Inclua como já fazemos no
    interior"). **Nenhuma mudança de código**: o painel reconhece o Consulta Cliente pelas colunas (`N° da Ligação`, `Situação da
    Ligação`, `Sub-Categoria`) e o arquivo na pasta Leste só entra na Leste, com as mesmas regras do Interior (Social pela
    sub-categoria, "Ativa + titular válido" libera o serviço adicional da VCG, Troca de titularidade, etapas do Backlog). O arquivo é
    o formato de 49 colunas com a Sub-Categoria em texto (o mesmo de Rio Bonito). **Ele veio cortado em 100.000 linhas** (matrículas
    100,5 milhões a 101,8 milhões) e as matrículas do VCG da Leste são quase todas de 102,7 a 103,4 milhões: das 9.974 implantações VCG
    de 2026 em São Gonçalo só 888 estão nele, e das 4.288 vendas VCG, 160. Em nov/26 (atividades de out e nov) o efeito medido foi
    Social 0 → 8 (1 Serviços, 7 VCG), VCG sem cadastro 445 → 418, Backlog VCG 149 → 169, e na Venda VCG Pendente de Tratativa 167 → 161
    e Aguardando faturamento 2 → 8. **Recomendei exportar em partes de menos de 100 mil linhas** (por faixa de matrícula ou setor
    comercial) na mesma pasta: o painel junta os arquivos (a matrícula repetida vale pelo arquivo modificado por último).
  - **Cidades**: as listas `INTERIOR_CITY_*` passam a ser as da região na tela (`activateRegion` troca o conteúdo antes de
    montar o painel). **Lagos: as 12 de sempre.** **Leste: 6** — São Gonçalo (zona 16), Maricá (12), Itaboraí (9), Saquarema
    (18), Tanguá (19), lidas das atividades de 01 e 02/12/2026 e do arquivo "Atividades-INT-LESTE_Não agendado" (o "Código
    Localidade" segue a numeração das zonas da Lagos), e **Paquetá**, que o usuário informou ("Paquetá, que deve ser esse Rio
    A"), sem zona própria (a 001 é do Rio inteiro). O filtro e os Excel dizem "Todas as N cidades". **Paquetá pelo bairro
    (08/12/2026)** (pedido do usuário: **"Pode corrigir a regra pelo bairro"**): de 03 a 08/12 o painel tratava a localidade
    "RIO DE JANEIRO - A" inteira como Paquetá (apelido em `INTERIOR_CITY_ALIASES`), mas ela é um pedaço grande do Rio (88
    bairros no Serviço Avulso de dez/26: Penha, Irajá, Centro, Tijuca…; Paquetá eram 17 de 2.876 linhas). Agora a **leitura**
    (`normalizedRow`, `isPaquetaRow`, `PAQUETA_BAIRRO_KEYS`/`PAQUETA_CITY_KEYS`) troca por "PAQUETA" a cidade/localidade que
    diz "RIO DE JANEIRO…" na linha cujo **bairro** ("Bairro", "Nome do Bairro") é PAQUETA; o resto do Rio-A fica fora das duas
    regiões. Paquetá não tem mais apelido em `LESTE_CITY_ZONES`. **`PARSER_VERSION` 29** (o bairro não sobrevive à leitura; a
    pasta é relida uma vez). A Arrecadação (R1/R3/R4) não traz o bairro, então nela Paquetá não se separa. **Onde está
    Paquetá nos arquivos** (apurado em 08/12/2026): nenhuma linha nas atividades "INT-LESTE" de jan a nov/26 nem nos termos da
    Leste; o arquivo da empresa inteira "Atividades-ÁGUAS_DO_RIO_07_12_26.xlsx" (21.434 atividades de 07/12) tem **14
    atividades em Paquetá, todas de equipes da Leste**: RIOSTDLT-002 (Setorizada; 12 cortes por débito e 1 substituição de HD) e
    RIOMLTLT-043 (Manutenção; verificação de pressão baixa), com "Código Localidade" 001.10…; ou seja, o extrato "INT-LESTE"
    deixa de fora o serviço das equipes da Leste em Paquetá.
    **Paquetá zerado no painel (08/12/2026)** (pedido do usuário, com o print da Leste filtrada em Paquetá, tudo 0: "Paqueta não
    está apresentando serviços nenhum. Veja o que está acontecendo"; antes, sobre a regra: **"Paquetá não tem zona ele é o distrito
    7. Só preciso dele."**). **Não é conta errada, é falta de dado**: os extratos "INT-LESTE" não trazem Paquetá, os termos não
    têm linha de Paquetá e as 14 atividades do arquivo da empresa inteira são cortes, substituição de HD e verificação de pressão,
    que não entram em nenhum card (o painel conta venda, Ligação de Água e termo). O filtro mostrava "Paquetá · Zona" sem número
    e agora mostra só "Paquetá" (a cidade sem zona própria não ganha o " · Zona"). **A tabela de metas e os gráficos mês a mês não
    seguem o filtro de cidade** (são por frente, da região inteira; `monthlyEvolution` usa `scopedActivities` e `allTermCases`),
    por isso mostravam 143 implantações com Paquetá filtrada: é o comportamento de sempre, nas duas regiões. **Pendente**: para
    trazer Paquetá pelo **distrito 7** é preciso saber em que coluna o distrito vem em cada arquivo (o painel não lê distrito; o
    "Código Localidade" das atividades de Paquetá começa com "001.10…") e o usuário precisa pôr na pasta Leste um extrato que
    inclua Paquetá.
    **Termos de Paquetá (08/12/2026)** (pedido do usuário, com os caminhos `Leste\Termos da Leste\Status Termos - Leste` e
    `Leste\Termos da Leste\Faturamento Termos - Leste`: **"Preciso que pegue o faturamento e o status de termos de Paquetá destas
    pastas."**). (1) As duas pastas são reconhecidas **pelo nome** (`termFolderKindOf`: "Termo(s)" + "Status"/"Faturamento"; antes
    só valia o nome exato "Status Termos"/"Faturamento Termos" e a da Leste caía na regra das colunas). (2) **Na leitura**
    (`isPaquetaTermRow` em `normalizedRow`, `PARSER_VERSION` 30), a linha de pasta de termos é de Paquetá quando o **bairro** é
    PAQUETA, ou é da **zona 1 / Rio de Janeiro com distrito 7** (coluna com "Distrito" no nome), ou, **numa pasta de termos da
    Leste**, é da zona 1 / Rio e o arquivo não traz bairro nem distrito; com bairro ou distrito de outro lugar, fica fora. A linha
    marcada (`__PAQUETA_TERMO`) ganha CIDADE e LOCALIDADE "PAQUETA" e conta na Leste. (3) **As pastas de termos da Leste voltaram
    a ser lidas** (`filesForRegion`), mas, com a pasta compartilhada do mesmo tipo, **só os termos de Paquetá delas entram na conta**
    (`lesteTermRows` em `lib/regions.ts`); as outras cidades seguem vindo da pasta compartilhada. (4) O faturamento de termos usa,
    por mês, o arquivo mais novo; **Paquetá tem a escolha dela** (`termBillingPeriodKey`, mês + "|PAQUETA"), para o arquivo de
    Paquetá não tomar o lugar do arquivo das outras cidades. **Não apurado com os arquivos** (não os tenho): se o relatório de
    Paquetá trouxer outra zona que não a 1 (ou "RIO DE JANEIRO" na localidade), a linha não é reconhecida.
  - **Zona 1 - Rio de Janeiro retirada da Leste (11/12/2026)** (pedido do usuário: "A zona 1 deve pegar somente Paquetá" e, ao saber que
    eu a tinha cadastrado como o Rio inteiro, **"Então, retire a zona 1"**). A cidade "Rio de Janeiro" (zona 1) saiu de `LESTE_CITY_ZONES`
    (volta a **6 cidades**: São Gonçalo, Maricá, Itaboraí, Saquarema, Tanguá e Paquetá); **Paquetá segue só pelo que já existia** (a leitura
    troca a cidade por "PAQUETA" na linha de bairro Paquetá; nos termos, também a zona 1 com distrito 7 ou, na pasta de termos da Leste, sem
    bairro nem distrito). **Não ponha a zona 1 inteira na Leste** (é o Rio todo; só no Status Termos eram 1.817 linhas da Zona Sul). Limite: arquivo
    que traga Paquetá só pela zona 1, sem bairro nem distrito, não é reconhecido; o usuário manda uma amostra se existir. **`PARSER_VERSION`
    fica em 32** (subir para 32 já tinha mandado reler a pasta; voltar a 31 mandaria reler de novo; as linhas extras do Rio no cache do Atendimento
    são filtradas na conta e não contam).
  - **VCG na Leste**: o usuário disse "Lá não tem VCG", mas as atividades da Leste têm equipes VCG — **RIOVCGEXTLT** (52
    Ligações de Água finalizadas em 01–02/12, contra 26 das outras equipes; 20.610 pendentes no arquivo "Não agendado"),
    RIOVCGVENLT e RIOVCGCALTLT — e O.S. 313001. Mostrei isso e ele decidiu: **"Pode deixar como VCG mesmo"** (03/12/2026): a
    **RIOVCGEXTLT implanta na frente VCG** (`isImplantationTeam`, `activityFront` → "VCG - Leste"); depois, com o arquivo anual,
    ele incluiu a RIOVCGVARTLT e a RIOVCGIAGLT e as vendas VCG (veja "Anual Field Leste"). Na tabela de frentes dos termos, RIOVCGEXTLT, RIOVCGVENLT e RIOVCGCALTLT são "VCG Leste". A **aba Cadastro - VCG não aparece na Leste** (é o Forms e as equipes VCG de
    Rio Bonito); as frentes VCG das outras abas aparecem e mostram o que houver. As vendas VCG da Leste (313001 da RIOVCGVENLT e da
    RIOTRVLT, e depois toda 313001 de qualquer equipe) entram na Base Faturável desde 03/12/2026 (veja "Anual Field Leste").
  - **Títulos**: o cabeçalho, o rodapé e o PDF dizem a região. **No PDF, a região é o maior texto do cabeçalho (04/12/2026)**
    (pedido do usuário: "a gente vai ter que deixar mais claro que trata-se do PDF da leste. Ali o resumo executivo está grande,
    interior leste tá pequeno… Até também no do interior… Pode botar bem grande… não precisa colocar interior Lagos ou interior
    leste. Pode botar Lagos e leste"): os dois PDFs, nas duas regiões, têm à direita do título a etiqueta **"LAGOS"** ou
    **"LESTE"** (`<p class="region-tag" data-region-tag>`, 30px, negrito, com borda; ameixa na Leste e azul-marinho na Lagos), e a
    linha de cima diz só **"Painel Executivo"** (sem "Interior Lagos ·"). **Um título só desde 04/12/2026** (pedido do
    usuário: "Use painel executivo ou resumo executivo. Não os dois." e "Melhor é Painel Executivo"): o cabeçalho dos PDFs (e
    das folhas do arquivo Lagos + Leste) tem só o título grande **"Painel Executivo"**; a linha pequena de cima e o "Resumo
    executivo" saíram. Não recoloque os dois. A região vem de `summaryReportData().region` (ou do
    `regionLabel` com "Leste"); sem nenhum dos dois, é LAGOS. **O nome do arquivo também diz a região**:
    `Resumo_Executivo_Lagos_2026-12` / `Resumo_Executivo_Leste_…` e `Resumo_Executivo_Arvores_Lagos_…`. Os blocos de baixo não
    mudaram; medido com Playwright: PDF 1 em 1 folha e PDF 2 em 2, também com 13 frentes de termos. **Cabeçalho lilás nos PDFs da Leste
    (04/12/2026)** (pedido do usuário: "os PDF… estão muito parecidos. Em cima ali, coloca a cor, na leste, coloca o
    roxozinho, que a gente já predefiniu para ele, mas não muito exagerado. Só lá em cima, no cabeçalho"): com
    `summaryReportData().region === "leste"`, os dois PDFs ganham `<header class="region-leste">` e `LESTE_HEADER_STYLES`
    (`lib/summary-report.ts`): faixa lilás clara (#f3ecf8 → #fbf8fd), título e linha de baixo em ameixa (#4a1d6b), rótulo
    em #7a3a93. **Só o cabeçalho**: os blocos de Vendas, Implantações e Termos são os mesmos; o PDF da Lagos não leva o lilás.
    Medido com Playwright: PDF 1 em 1 folha e PDF 2 em 2, também com 13 frentes de termos. Na Leste o título é "Interior Leste ·
    Venda, Implantação e Termos". **Desde 07/12/2026 o lilás saiu**: os PDFs seguem as "Cores no padrão da empresa" (faixa ciano na
    Leste, azul-marinho do Interior na Lagos).
  - **As duas regiões num arquivo só, com interruptor (04/12/2026)** (pedido do usuário: "Preciso compartilhar um só PDF das
    duas superintendencias… Primeiro o da Lagos como está e nele terá um botão para mudar para o da Leste"; a primeira versão,
    um PDF com a Lagos na folha 1 e a Leste na folha 2 e um link que pulava de uma para a outra (#182), ele recusou: **"Ficou um
    embaixo do outro e eu não quero assim! Quero uma só folha e ao clicar no botão, aparece uma folha da outra
    superintendência. Como se fosse um interruptor."**). **Um PDF não faz isso** (o leitor mostra todas as folhas; as "camadas"
    só funcionam no Acrobat e o painel não gera esse PDF), e o usuário escolheu o **arquivo de página** ("Pode fazer assim, me
    mostra a prévia"). O botão **"Baixar Lagos + Leste"** (`data-both-regions-button`, `exportBothRegions`; **em destaque nas duas
    regiões, num degradê do verde-água da Lagos (#52E0D1) ao lilás da Leste (#F0B8F5)**, as cores do LAGOS | LESTE aceso, com a
    letra azul-marinho; o âmbar da primeira versão saiu: "não tem uma cor que combine com as cores dos paineis não?"; **sem
    aviso depois de baixar**: "Isso não precisa!", 04/12/2026) **baixa um .html**
    (`Resumo_Executivo_Lagos_e_Leste_<mês>.html`, `buildSummaryReportSwitchHtml` em `lib/summary-report.ts`) que abre no
    navegador com **uma folha só, a da Lagos** (o PDF 1 dela), e no cabeçalho o **interruptor LAGOS | LESTE** (a região na tela
    acesa: azul-marinho a Lagos, ameixa a Leste) troca, **na mesma folha**, pela da Leste e volta. **É só CSS (`:target`), sem
    JavaScript**: funciona no arquivo baixado e sem internet (conferido no Chromium com e sem JavaScript); a Leste vem antes no
    HTML para a regra `#regiao-leste:target ~ #regiao-lagos` esconder a Lagos sem `:has()`. O botão **"Imprimir / Salvar PDF"**
    do arquivo imprime **só a região na tela**, numa folha A4 (o zoom do PDF 1), com a etiqueta dela no lugar do interruptor.
    **No celular** (o usuário abriu a primeira prévia no Android: "No celular fica horrível!" — as tabelas espremiam e uma vazava
    do quadro): o arquivo tem **`<meta name="viewport" content="width=860">`**, então a folha aparece **inteira na largura da
    tela, como um PDF** (dá para ampliar com os dedos), e a barra fixa do alto fica **maior em tela de toque** (`@media
    (pointer: coarse)`). **Barra do alto (04/12/2026)**: o interruptor que tinha sido posto também nela saiu ("O botão ficou
    duplicado! Coloque no meio dessa barra superior 'RESUMO LAGOS' quando for da lagos e 'RESUMO LESTE' quando for da leste…
    Esse botão de Lagos/Leste que está na barra pode tirar e deixa somente o que está no cabeçalho"): **o interruptor fica só
    no cabeçalho da folha**, e a barra diz no meio **"RESUMO LAGOS"** ou **"RESUMO LESTE"** (troca por `:has`, e a barra fica
    ameixa na Leste), com o "Imprimir / Salvar PDF" à direita. Não recoloque o interruptor na barra. Não volte
    a `width=device-width`: o desenho da folha não é responsivo. **Deitado no computador, em pé no celular (08/12/2026)** (pedido
    do usuário: "Tem como fazer para computador 'Paisagem' e celular 'Retrato'?" e **"Estava me referindo a um só que se adeque
    as telas dos dispositivos"**): numa tela de 1.100 px ou mais o arquivo mostra a folha deitada, com os quadros em duas colunas
    (`ADAPTIVE_SWITCH_STYLES`, a mesma grade `LANDSCAPE_GRID` do PDF em paisagem); no celular (a folha de 860 px) e em janela
    estreita, a folha em pé de sempre. A impressão não mudou (A4 em pé, a região da tela). **Onde funciona**: no computador abre direto; no Android, pelo
    WhatsApp, costuma pedir "Abrir com" o navegador; no iPhone a prévia do WhatsApp pode não deixar o interruptor funcionar
    (abrir no Safari). **As duas no mesmo mês**: usa o mês do painel na
    tela; se a outra região está em outro mês, ela passa para esse mês (`setMonth` em `regionReportSources`) e o botão espera as
    contas dela (até 2 minutos). Cidade e frente são as de cada painel. **"Baixar PDF" e "Baixar PDF 2" continuam** (o usuário
    vai validar; não tire nenhum sem ele decidir). Os PDFs de uma região só são os de antes (um teste confere). **O PDF de duas
    folhas (#182, botão "Baixar PDF Lagos + Leste", `buildSummaryReportBothHtml`) saiu** a pedido do usuário, ao aprovar o
    interruptor ("Ficou bom, pode publicar. E, retire o de PDF que criamos agora pouco"). **Voltou em 08/12/2026, no próprio
    "Baixar PDF"** (veja "Baixar PDF = Interior + Leste" logo abaixo).
  - **"Baixar PDF" = Interior + Leste num PDF de duas folhas (08/12/2026)** (pedido do usuário, com o print do botão "Baixar
    PDF": **"Faça aqui, aquele pdf com botão para mudar de interior para leste que você havia feito antes mas, preserve o Baixar
    Interior + Leste"**). O "Baixar PDF" (`exportPdf`) abre a prévia de **um PDF com as duas regiões** (`buildSummaryReportBothHtml`
    em `lib/summary-report.ts`): o **Interior na primeira folha e a Leste na segunda** (`main + main { break-before: page }`), cada
    uma o PDF 1 da região (o mesmo quadro, o mesmo zoom de uma folha, a regra da Leste sem Vendas e sem Comercial/Outros canais
    vazios), e **embaixo da etiqueta INTERIOR/LESTE um botão que pula para a outra folha** ("Ver LESTE ›" no Interior, ciano;
    "‹ Ver INTERIOR" na Leste, azul-marinho; `data-region-jump`, `#regiao-lagos`/`#regiao-leste`). É um **link interno do PDF**:
    o Chrome o grava como destino nomeado e ele funciona no PDF salvo (conferido: o PDF gerado tem os dois links). **Vale nas duas
    regiões**: o PDF sempre começa pelo Interior, apertado na tela de qualquer uma. As duas no mesmo mês, como o arquivo de
    página: `bothRegionsData()` espera a outra região (e a passa para o mês desta) até 2 minutos. O nome é
    `Resumo_Executivo_Interior_e_Leste_<mês>`. **Ficam como estavam**: o "Baixar Interior + Leste" (o arquivo .html com o
    interruptor na mesma folha) e o "Baixar PDF 2" (árvores, de uma região). `buildSummaryReportHtml` (o PDF 1 de uma região)
    continua no código e é a base de cada folha. Medido com Playwright: 2 folhas A4, também com 13 frentes de termos.
    **Botão de troca consertado (08/12/2026)** (pedido do usuário: **"dê uma olhada que o botão do resumo do PDF não está
    funcionando"**): a prévia (`openPrintPreview`, `lib/print-dashboard.ts`) abria o relatório num iframe **`srcdoc`**, e num
    documento srcdoc o link `#regiao-leste` vale contra o endereço do painel: o clique em "Ver LESTE ›" **carregava o painel
    dentro da prévia** (reproduzido no Chromium) e o PDF salvo levaria um link para o site. **Agora a prévia abre por um endereço
    `blob:`** (`URL.createObjectURL`, liberado ao fechar): o "#" é a própria folha, o clique rola até a Leste e o PDF salvo tem os
    botões como destinos internos (conferido: nenhum link externo). Vale para os três relatórios da prévia (PDF das duas regiões,
    PDF 2); o conteúdo não mudou. **Não volte para `srcdoc`.**
    **Folha alinhada depois do clique (08/12/2026)** (pedido do usuário, com o print da folha da Leste cortada em cima: **"Faça o
    alinhamento após apertar o botão pois está ficando desalinhado"**): a folha parava colada no topo e a barra fixa do alto
    ("Imprimir / Salvar PDF") cobria o cabeçalho dela. Agora cada folha tem `scroll-margin-top: 74px` (110 px em tela de toque,
    onde a barra é maior), em `BOTH_REGIONS_STYLES`: o clique para logo abaixo da barra, com o cabeçalho inteiro à vista, nas
    duas direções (medido no Chromium: barra até 58 px, cabeçalho a partir de 102 px). Só a tela: a impressão não tem a barra.
  - **"Baixar PDF 2" = Interior + Leste em paisagem, no lugar do PDF das árvores (08/12/2026)** (pedido do usuário: "Me mostre
    como ficaria um modelo de pdf estilo paisagem com estes dados" e, ao ver a prévia, **"Faça no lugar do pdf de árvore"**). O
    botão "Baixar PDF 2" (`exportPdfLandscape`, `data-pdf-landscape-button`) abre a prévia de `buildSummaryReportLandscapeHtml`
    (`lib/summary-report.ts`): **as mesmas duas folhas do "Baixar PDF"** (Interior na 1ª, Leste na 2ª, com o botão de troca e a
    mesma espera da outra região, `bothRegionsData()`), em **A4 paisagem** (`LANDSCAPE_STYLES`), com os quadros em **duas
    colunas**: Vendas e, embaixo, Implantações à esquerda; Termos à direita (sem Vendas, Implantações sobe). **Sem o zoom de
    0,88** do PDF 1: cada região cabe numa folha deitada com a letra normal (medido no Chromium, também com 13 frentes de termos).
    Os quadros e números são os de `reportMain`, iguais ao "Baixar PDF" (um teste compara o HTML das folhas). Arquivo
    `Resumo_Executivo_Paisagem_Interior_e_Leste_<mês>`. **O PDF das árvores saiu do painel** (decisão do usuário): nenhum botão
    chama mais `buildSummaryReportTreesHtml`, mas a função, os testes dela e `summaryReportData().trees` ficaram, para ele poder
    voltar sem refazer a conta; onde este arquivo fala do "PDF 2" com árvores, leia como histórico. O "Baixar PDF" (retrato) e o
    "Baixar Interior + Leste" não mudaram.
    **A folha inteira na prévia (08/12/2026)** (pedido do usuário, com o print da prévia cortada embaixo: **"É só não cortar o
    conteúdo. Faça de forma que apareça o resumo sem cortar"**): a folha deitada tem ~670 px de altura e a janela, abaixo da
    barra, costuma ter menos. O PDF em paisagem leva `<body data-fit-sheet>` e a prévia (`fitSheetsToWindow` em
    `lib/print-dashboard.ts`) encolhe as folhas **só na tela** (`@media screen { main { zoom } }`) até caberem inteiras na altura
    e na largura da janela; ao aumentar a janela elas voltam a crescer, nunca acima do tamanho real (mínimo 0,4). **O PDF salvo
    e a impressão não mudam** (cada região já cabe numa folha A4 deitada). Só o PDF em paisagem faz isso.
    **Uma folha de cada vez na tela (08/12/2026)** (pedido do usuário, com o print da Leste e o fim do Interior em cima: **"Ficou
    aparecendo uma parte do outro em cima"**): com a folha cabendo na janela, a página não tinha para onde rolar e o clique em
    "Ver LESTE ›" deixava o fim do Interior à mostra. Agora, **só na tela**, o PDF em paisagem mostra uma folha de cada vez
    (`LANDSCAPE_STYLES`: `#regiao-leste:not(:target)` e `body:has(#regiao-leste:target) #regiao-lagos` escondidos) e o botão troca
    a folha. **O PDF salvo segue com as duas folhas e os links internos**; o "Baixar PDF" (retrato) não mudou.
  - **O que segue igual na Leste, sem conferir com a base dela** (o usuário ainda não mandou Metas, Atendimento, Consulta
    Cliente nem faturamento da Leste): todas as regras de conta da Lagos; os três usuários excluídos de Outros canais (até 10/12/2026;
    desde então a Leste não os exclui, veja "Venda Outros Canais da Leste pela pasta Atendimento") (Atendente A,
    Atendente B e Atendente C, do time da Lagos); os 90 dias da Troca de titularidade; o Social pelo Consulta Cliente. **Sem
    `Metas.xlsx` na pasta Leste, as metas da Leste aparecem como "Sem meta"** (o usuário vai mandar depois).
  - **"Anual Field Leste.xlsx" (03/12/2026)** (pedido do usuário: "são todos os serviços que foram realizados nesse ano na Leste…
    Repare que a coluna de datas está diferente… veja como a gente pode utilizar ele"). **303 MB, 524.479 linhas e 179 colunas**
    (1,1 GB de planilha e 0,8 GB de textos depois de aberto): **o navegador não abre um arquivo assim**, e ele **não deve ir para
    a pasta**. O que se viu nele: a coluna **Data vem por extenso** ("quinta-feira, 29 de janeiro de 2026"; o painel passou a
    ler esse formato em `parseDate`, com `PORTUGUESE_MONTHS`, e os formatos de antes seguem iguais); a coluna "Nome da Origem"
    diz o arquivo diário de onde veio cada linha; **não há março** (nenhum arquivo de origem de março); **janeiro vem em dobro**
    (cada "ID da Atividade" duas vezes; o painel já tira a repetida em `deduplicateActivities`); 186 linhas quebradas (colunas
    deslocadas, sem data); só atividades Finalizadas e Encerradas com Ocorrência (nada cancelado ou paralisado); dezembro (01 e
    02/12) repete os arquivos diários. **Entreguei ao usuário um arquivo por mês** (jan, fev, abr a nov,
    `Atividades-INT-LESTE_2026-MM_mes.xlsx`, ~6 MB cada, para a pasta Leste): uma linha por atividade, a data em dd/mm/aaaa, as
    16 colunas que o painel lê e as colunas grandes já reduzidas ao que o painel guarda delas na leitura (os códigos de termo de
    "Body Adicional Executado"/"Resposta Adicional Posterior JSON", só as notas fiscais mensais de "Dados dos Débitos" e o
    começo da "Observação"), então os números são os mesmos que o painel daria lendo o original. **Falta no anual a coluna
    "Categoria"** (a categoria Social da O.S.): no histórico da Leste o Social só vem do Consulta Cliente ou do Cadastro.
    **Decisão do usuário (03/12/2026, "Conta como venda VCG e as duas equipes também implantam")**: (1) a O.S. **313001 finalizada
    da RIOVCGVENLT e da RIOTRVLT** (esta de julho a setembro) é **venda VCG** (Base Faturável), não Comercial
    (`isVcgSale`; `isCommercialSale` não conta o que `isVcgSale` conta, e na Lagos nada muda porque a VENIN já ficava fora pela
    equipe); antes disso elas contavam no Comercial (até 954 por mês). **Depois, ao revalidar as vendas por equipe** (o usuário:
    "tem outras equipes lá que fazem vendas"), viu-se que de 4.418 vendas finalizadas no ano (113001/213001/313001) havia 313001
    também da RIOVCGEXTLT (30), RIOCMMCM (6), RIOSETLT (2) e RIOCOMLT (1), e ele decidiu **"Sim, toda 313001 conta como venda
    VCG"**: **na Leste, toda O.S. 313001 finalizada é venda VCG, de qualquer equipe** (`ACTIVE_REGION === "leste"` em
    `isVcgSale`); o 113001 e o 213001 seguem Comercial, de qualquer equipe (RIOCMMCM, RIOSETLT, RIOPCRNT, RIOVCGIAGLT…). Na Lagos
    segue só a 313001 das `VCG_TEAMS`. O "Caminhão pipa - venda de água" (115002/215002, RIOMNBLT, 665 no ano) não é venda de
    ligação e não entra em nenhuma conta. (2) a **RIOVCGVARTLT** e a **RIOVCGIAGLT** **implantam
    pela frente VCG**, como a RIOVCGEXTLT (`LESTE_VCG_IMPLANTATION_PREFIXES` em `isImplantationTeam`, `activityFront` →
    "VCG - Leste", e "VCG Leste" na tabela de frentes dos termos); na Lagos a RIOVCGVARTIN segue sem implantar.
  - **"Anual Termos - Leste.xlsx" (03/12/2026)** ("Faça os ajustes nele também, igual você fez nesse do field"): 13.601
    linhas, o relatório de termos de ocorrência (Nº O.S, Situação, Data Notificação, Data Negociação, Total, Situação da
    Ligação…), com as datas já como data. Tem **todas as situações** (8.451 Negociação, 3.945 Cancelada, 1.198 Aguardando
    comparecimento) e **zonas da Lagos e do Rio também** (o painel da Leste só lê as zonas 9, 12, 16, 18 e 19; a 001 do Rio não
    entra, então termo de Paquetá não aparece no status nem no faturamento). A "Data Negociação" vem preenchida até na
    Cancelada, por isso **o arquivo não pode ir inteiro para "Faturamento Termos"** (toda linha com data e total conta como
    faturada). **Entreguei dois arquivos**: `Status Termos/Status_Termos_Leste_2026.xlsx` (todas as linhas) e
    `Faturamento Termos/Faturamento_Termos_Leste_2026.xlsx` (**só as O.S. em NEGOCIAÇÃO**, o termo negociado = faturado, a
    mesma leitura de `termStatusPriority`), para as pastas de mesmo nome dentro da pasta Leste; sem as 7 linhas quebradas, valores
    em número e com a coluna "Situação Ligação" (cópia da "SITUAÇÃO DA LIGAÇÃO", que é o nome que `buildTermCases` lê). A O.S.
    das atividades ("9100002/2026-1") cruza com o Nº O.S ("9100002"): de 80% a 98% dos termos aplicados de cada mês estão no
    arquivo. **Os termos aplicados da Leste vêm das atividades em TODOS os meses** (`isLiveTermPeriod`; na Lagos, jan a ago/26
    seguem só da planilha conferida "Termos de Janeiro a Agosto", que a Leste não tem) — sem isso jan a ago da Leste ficavam
    zerados. **Confirmado pelo usuário (03/12/2026, "Sim, faturado é a negociação")**: o faturamento dos termos da Leste é a
    Situação "NEGOCIAÇÃO"; o arquivo de "Faturamento Termos" da Leste leva só as O.S. negociadas.
  - **Pasta de faturamento compartilhada (03/12/2026)** (pedido do usuário: "para o faturamento, pode usar a mesma pasta do
    faturamento que o interior Lagos usa… Pode conectar a essa pasta também"; a pasta se chama **"Faturamento"**, e à pergunta
    sobre a "Faturamento Termos": **"Não, só implantação"**). A Leste lê, além da pasta dela, **a pasta da Lagos cujo nome tem a
    palavra "Faturamento" e não tem "Termo(s)"** (`isSharedBillingPath` em `lib/regions.ts`, usado por `filesForRegion` só na
    Leste): o Serviço Avulso e o Faturamento Implantação trazem as cidades das duas regiões, e as contas de cada painel
    já filtram pela cidade dele (`isInteriorCity` da "Nome da Localidade" no Serviço Avulso). A **"Faturamento Termos" segue só
    da Lagos**: a Leste tem o faturamento de termos próprio (`Leste/Faturamento Termos/Faturamento_Termos_Leste_2026.xlsx`). A
    Lagos continua lendo a pasta Faturamento como sempre. Arquivo solto na raiz com "Faturamento" no nome não conta (só pastas).
  - **Status Termos e Faturamento Termos compartilhados (07/12/2026)** (pedido do usuário: **"Preciso que o painel da leste
    puxe o faturamento termos e o status termos do mesmo lugar que o interior. Mas, puxando cada um de suas zonas e veja o que
    sobra para ver se se encaixa em Paquetá."**). A Leste passa a ler as pastas **"Status Termos" e "Faturamento Termos" da
    Lagos** (`isSharedTermPath`, `termFolderKind` em `lib/regions.ts`: pasta fora da Leste cujo nome tem "Termo(s)" e "Status"
    ou "Faturamento"), e **cada painel conta só as zonas dele** pela coluna LOCALIDADE (o filtro por cidade/zona que as contas
    já faziam: `isInteriorCity(termBillingCity(row))` no faturamento e `isInteriorCity(row.city)` no status). **A cópia da
    Leste** (`Leste/Status Termos` e `Leste/Faturamento Termos`, os arquivos anuais que entreguei em 03/12/2026) **deixa de ser
    lida quando a pasta compartilhada do mesmo tipo tem arquivo** (para os termos virem de um lugar só; sem a pasta
    compartilhada daquele tipo, a cópia continua valendo); o usuário pode apagá-la. A Lagos não mudou. **O que sobra fora das
    zonas das duas regiões** (apurado no relatório anual de termos, 13.594 linhas, todas as zonas do estado): a **zona 1**
    (1.817 linhas: Botafogo, Copacabana, Ipanema, Catete, Laranjeiras… — Zona Sul do Rio, CEP 22xxx) e a **zona 11** (194
    linhas: Magé/Piabetá, CEP 259xx). **Nenhuma linha é de Paquetá** (nenhum bairro "Paquetá", nenhum CEP 2039x), então
    Paquetá segue sem termos de status e de faturamento; se o sistema passar a trazer Paquetá com uma zona ou localidade
    própria, é só pôr a zona em `LESTE_CITY_ZONES`. **Não ponha a zona 1 em Paquetá** (é o Rio inteiro).
  - **Venda Outros Canais da Leste pela pasta Atendimento (10/12/2026)** (pedido do usuário: **"na leste, coloque vendas de
    outros canais com essa atualização mas não precisa trazer as exoc´s. Para trazer as vendas de outros canais da leste, faça
    assim, tudo que não é venda do vcg naquele mesmo arquivo do atendimento é venda de outros canais. Ou seja, lá só que venda
    ligação nova é o vcg ou a loja. Aqui está o caminho da pasta para que use na leste filtrando as cidades de lá.
    …\Dashboard Executivo Interior\Atendimento. Então, traga somente as vendas realizadas e as pendentes na leste na árvore e no
    pdf."**). (1) **A Leste lê a pasta "Atendimento" da Lagos** (`isSharedAttendancePath` em `lib/regions.ts`: pasta fora da
    Leste cujo nome tem a palavra "Atendimento"; entra em `filesForRegion` da Leste, como o faturamento e os termos), e **cada
    painel conta só as cidades dele** (a LOCALIDADE, `isInteriorCity`). (2) **Regra da Leste**: Outros canais é todo pedido dos
    **mesmos dez serviços de ligação de água** (117002, 117007, 117071… — os de `OTHER_CHANNEL_SERVICES`), com Nº ligação, de uma
    cidade da Leste, **emitido por quem for**: a venda VCG é o serviço **3xxxxx** (317007, 317002, 317071; e a 313001 "Vendas
    factível"), que não está na lista, então "tudo que não é VCG" é a lista de sempre. **A exclusão de Atendentes A, B e C fica
    só na Lagos** (`excludesLagosAttendanceTeam`: elas lançam no sistema as vendas das equipes de campo da Lagos); a leitura passou a
    guardar o pedido delas (`isOtherChannelAttendanceRowAtRead` com `false`), e a conta da Lagos as tira como antes. **Ficam fora**,
    nas duas regiões: esgoto (118056/118057), repavimentação (117039/117043), retrabalho (117030), "Implantação de matrícula" (102010)
    e a "Vendas factível" 113001 (a do Field já conta no Comercial). (3) **Venda e pendentes na árvore e no PDF da Leste**: a venda
    é o pedido executado (soma no Total de vendas do painel, como na Lagos) e os pendentes, as não programadas e as programadas
    (veja "Pendentes da Venda Outros Canais"), sem Exoc; com pendente, o bloco de Vendas da Leste aparece mesmo sem venda nem meta
    (`hasSalesData`). **Sem novo `PARSER_VERSION`**: a Leste lê os arquivos do Atendimento pela primeira vez (o cache dela não os
    tem). **Apurado com o arquivo de 01 a 10/12/2026** (pedidos de dez/26): Leste **26 vendas** (São Gonçalo 22, Itaboraí 2, Maricá
    1, Tanguá 1) e **83 pendentes** (78 não programadas e 5 programadas; as 5 Exoc ficaram fora; a 78ª é o pedido 3100002 de Maricá,
    emitido pela Atendente B, que a regra antiga tirava); Interior: 0 vendas e nenhum pendente na tela. **Pontos de atenção que o usuário
    tem de saber**: (a) dos pedidos 117002 da Leste, 15 foram emitidos por **Atendente D**, que também emite os pedidos VCG 317,
    com a observação "CLIENTE REALIZOU A VENDA" (8 pendentes, 3 executados, 4 Exoc); pela regra (serviço 1xxxxx) eles contam em Outros
    canais. **Decisão do usuário (10/12/2026, "Pode manter o Atendente D em Outros canais")**: o pedido 1xxxxx emitido pelo Atendente D
    **continua em Outros canais**; não crie exclusão por usuário na Leste sem ele pedir; (b) **no PDF, sem a linha "Venda | Outros Canais" no `Metas_Leste.xlsx`**, a venda aparece como "Outros canais: 26 · fora
    do total" e o Total do quadro fica só no VCG (a regra dos PDFs de 15/10/2026), enquanto o painel soma; com a meta na planilha, ela
    vira uma linha comum e soma no Total. PDF medido no Chromium: a folha da Leste com a venda, a linha "fora do total" e os pendentes
    fica em 999 px (de 1032) no caso pesado (13 frentes de termos), retrato em 2 folhas, paisagem em 2, interruptor em 1.
  - **Vendas na Leste só com dado (07/12/2026)** (pedido do usuário: **"E, na leste, preciso que o campo de Vendas só apareça
    quando houver algum dado para exibir. Fora isso, não apareça no painel."**): na Leste, quando o período não tem venda
    (Comercial, VCG ou Outros canais) **nem meta de venda maior que zero** (`model.hasSalesData`, `showSales`), somem do painel
    o card **Total de vendas** do Resumo (a faixa de cima fica com dois cards), o bloco **Vendas** da tabela de metas, os gráficos
    de Vendas da "Evolução mês a mês por frente" (`shownGoalCards`) e a **seção de Vendas** da aba (árvore das vendas, Vendas por
    dia e os rankings, `data-sales-section`), e a aba passa a se chamar **"Implantação"**. Com qualquer venda ou meta, tudo volta.
    **A Lagos não mudou** (Vendas sempre aparece). **Os PDFs da Leste seguem a mesma regra desde 07/12/2026** (pedido do
    usuário: **"Aplica a mesma regra de Vendas nos PDFs da Leste"**): `summaryReportData()` manda `hideSales: true` quando a tela
    esconde Vendas, e o PDF 1, o PDF 2 e a folha da Leste do arquivo Lagos + Leste saem **sem o bloco Vendas** (`reportMain` em
    `lib/summary-report.ts`; sem `hideSales`, o PDF é o de antes, byte a byte). Medido com Playwright: PDF 1 em 1 folha e PDF 2
    em 2, também com 13 frentes de termos. **O Copiar Resumo (texto do WhatsApp) da Leste também** (pedido do usuário, 07/12/2026:
    **"Aplica a mesma regra no Copiar Resumo da Leste"**): com `hideSales`, `buildSummaryText` (`lib/summary-text.ts`) sai sem o
    bloco *VENDAS*; o resto do texto é o mesmo. **E o Excel da Leste** (pedido do usuário, 07/12/2026: **"Aplica a mesma regra no
    Excel da Leste"**): com `showSales` falso, o "Exportar Excel" (`exportExcel`) sai sem as quatro linhas de Vendas da aba
    `Resumo` (Total de vendas, Venda comercial, Faturável VCG, Venda Outros Canais), sem a parte de Vendas (totais e os dois rankings)
    da aba de vendas e implantação, que passa a se chamar **`Implantacao`** (como a aba do painel), e **sem a aba `Outros_Canais`**;
    as outras abas são as mesmas, na mesma ordem. **Não mudou**: o gráfico "Vendas × Implantações" do Resumo (é mês a mês, não do
    período) e a aba `Conferencias` do Excel (as conferências de Vendas, zeradas, seguem); se o usuário quiser, é outro pedido.
  - **Árvore das vendas da Leste (07/12/2026)** (pedido do usuário, com o print da árvore da Leste — TOTAL DE VENDAS 22 ·
    Venda Outros Canais 0 · Venda comercial 0 · Base Faturável 22: **"Coloque como Venda VCG e tire outros canais e comercial.
    Só devem aparecer se houver dado"**): na Leste, a **Base Faturável da árvore se chama "Venda VCG"** (`lesteSalesTree`,
    `LESTE_FATURABLE_LABEL` em `lib/sales-tree.ts`) e o nó **Venda comercial** só aparece com venda comercial, e o cartão **Venda
    Outros Canais** só com venda ou com meta de Outros canais (`salesTreeFrontsShown`; `hideEmptyFronts` do `SalesTreeView`).
    **Só o desenho da árvore na tela da Leste**: números, conferências, o total e as folhas (Faturadas, Social, Backlog) são os
    mesmos; a **Lagos não mudou** (segue "Base Faturável" e as três frentes sempre, mesmo em zero). **Não mudaram**: a árvore do
    PDF 2, os quadros Resultado dos PDFs, a tabela de metas, o texto do WhatsApp e o Excel (lá a Base segue "Faturável (VCG)" e o
    Comercial aparece); se o usuário quiser o mesmo neles, é outro pedido.
  - **Metas de Vendas zeradas e Outros canais abaixo do Faturável na Leste (10/12/2026)** (pedido do usuário, com os prints do
    quadro de Vendas do PDF da Leste — Faturável (VCG) 42 · 0, Total 42 · Sem meta e "Outros canais: 29 · fora do total" embaixo — e
    da tabela de metas da página inicial — VCG 42 · 0 · Meta atingida, Outros canais 29 · Sem meta, Total 71 · 0:
    **"Coloque outros canais em baixo de Faturável e traga as metas todas zeradas no pdf e na página inicial também"**). Na Leste: (1) **no quadro de
    Vendas dos PDFs** (retrato, paisagem e o arquivo Interior + Leste), a meta que falta no `Metas_Leste.xlsx` (Comercial, VCG, Outros
    canais e o Total) **vale 0**, e **Outros canais é uma linha comum logo abaixo do Faturável (VCG), somando no Total**: "Faturável
    (VCG) 42 · 0 · — · — / Outros canais 29 · 0 · — · — / Total 71 · 0 · — · —" (o Total do PDF passa a ser o da página inicial, 71);
    sem "fora do total". Com a meta zero, o PDF deixa o A Realizar em "—" (a regra de sempre da frente de meta zero).
    (`zeroMissingSalesGoals`, que o painel manda só na Leste; `salesSection` em `lib/summary-report.ts`). A linha de Outros canais sem
    venda e sem meta continua fora (`hideEmptySalesFronts`); com a meta de verdade na planilha, ela vale. (2) **Na tabela de metas
    da página inicial** (Resumo), a meta de Vendas que falta aparece como **0** em vez de "Sem meta" (`zeroMissingLesteSalesGoal` em
    `shownGoalCards` e a meta total de Vendas em `shownGoalTotals`; o A realizar segue a regra da tela, "Meta atingida"). Os gráficos
    da evolução mês a mês dizem 0 no cabeçalho. No quadro de Vendas da Leste, a meta total zero mostra 0 (fora dele, a meta
    total zero segue dizendo "Sem meta", como sempre). **Não mudaram**: a Lagos (o painel e os PDFs dela), Implantações e Termos,
    o texto do WhatsApp, o Excel, o selo de meta da aba Vendas e a árvore das vendas. Se o usuário puser a linha
    "Venda | Outros Canais" no `Metas_Leste.xlsx`, a meta dela entra no lugar do 0.
  - **Venda VCG por desdobro na Leste (07/12/2026)** (pedido do usuário, com o "Desdobro para venda - Leste.xlsx" e o arquivo
    original "Atividades-INT-LESTE_04_12_26.xlsx": **"houve venda de ligação nova na Leste após desdobro. Veja como podemos mapear
    e trazer essas vendas no painel."**). Na Leste, desde jul/26, a venda da ligação nova **não vem mais como O.S. 313001 própria**:
    a RIOVCGEXTLT executa a 317007 (implantação 3/4" terra), a 345014 (triagem) ou a 317030 (retrabalho) e lança **"313001 -
    VENDAS FACTÍVEL ÁGUA"** como serviço adicional ("Serviço adicionais resposta" e `"cadServicoDefinicaoExecutado":313001` no
    "Body Adicional Executado"). **Agora, na Leste, a O.S. FINALIZADA com esse desdobro também é venda VCG** (Base Faturável),
    no mês e na matrícula da O.S. que a trouxe (`SALE_ADDITIONAL_FLAG = "__VENDA_313001_ADICIONAL"`, marcada em `normalizedRow`;
    `isVcgSale`). A Base conta "mês + matrícula" uma vez só, então a venda em O.S. própria e em desdobro não conta duas vezes.
    **`PARSER_VERSION` 28** (as duas colunas são reduzidas na leitura; a pasta é relida uma vez). "Encerrada com Ocorrência" não
    conta (como a 313001 própria). **Na Lagos nada muda** (a venda VCG de lá segue a O.S. 313001 das equipes VCG e o Forms).
    **Efeito, apurado no histórico anual da Leste** (vendas VCG por mês, antes → depois): jun 971 → 980, jul 200 → 519, ago 97 →
    539, set 34 → 555, out 0 → 517, nov 2 → 175 (o histórico de nov/26 é parcial); jan a mai não mudam. Os arquivos mensais que
    entreguei em 03/12/2026 guardam o "Serviço adicionais resposta" inteiro, então também pegam essas vendas. **A mesma O.S.
    segue contando como implantação** (venda e implantação na mesma visita). **Pendente de decisão do usuário**: essas
    implantações têm o "Serviço adicionais resposta" preenchido, então na VCG caem em **"Com serviço adicional" → Clientes sem
    cadastro** (regra de 20/10/2026), a menos que o Consulta Cliente mostre Ativa com titular válido (a Leste ainda não tem
    Consulta Cliente); se a venda 313001 não deve contar como impedimento, é outro ajuste.
  - **O arquivo "Atividades-INT-LESTE_Não agendado.xlsx"** (151 MB, 143.446 atividades, todas "Pendente" e sem data) é a fila
    de serviços não agendados: não muda nenhum número do painel e pesa no navegador; recomendei não pô-lo na pasta.
- **Gráficos do painel**: Recharts (os "por dia" viraram matriz).
- **Cards sem legenda e sem "Vendas por origem"** (pedido do usuário, 07/10/2026): os
  cards de Vendas (Total de vendas, Venda comercial, Base Faturável, Venda Outros
  Canais), de Implantação (Implantações, Serviços, VCG, Faturadas) e de Termos (Termos
  aplicados, Serviços, VCG) **não têm a legenda abaixo do número** (`note` do `KpiCard`
  é opcional), e o gráfico "Vendas por origem" saiu. **Não recoloque** sem o usuário
  pedir; as legendas dos outros cards (Social, Backlog…) ficam como estavam. (Em 14/10/2026 os
  cards de Vendas e de Termos viraram árvores, veja acima; em 21/10/2026 saíram também as legendas dos três cards de produção da
  Resumo, veja "Ajustes de 21/10/2026".)
- **Termos: a tabela "mês de aplicação × faturamento" na tela é só a do ciclo 21 a 20**
  (aba Termos, `TermBillingMatrixPanel`). **Nome na tela (pedido do usuário, 14/10/2026: "Troque o
  Ciclo de faturamento por Mês de Faturamento")**: o painel se chama **"Mês de aplicação × mês de
  faturamento (21 a 20)"** e o cabeçalho **"Mês de aplicação / mês de faturamento — de 21 a 20"**; **só
  o NOME mudou**: os números seguem sendo os do ciclo (dia 21 a dia 20, como a regra do exemplo "fev/26
  considera faturamentos de 21/01/2026 a 20/02/2026"), a aba do Excel (`Matriz_Termos_21a20`) e as
  colunas de dentro não mudaram. Se o usuário quiser os números de mês de calendário (dia 1 ao último),
  é outro pedido — pergunte. A do **mês inteiro** (dia 1 ao último dia; pedido do
  usuário, 07/10/2026) **saiu da tela em 14/10/2026** ("Pode retirar esse visual do painel"):
  **não recoloque** sem o usuário pedir. Só o visual saiu: a conta (`termMonthColumns`,
  `termMonthRows`, `termMonthColumnTotals`, com as colunas de situação e os totais do ciclo,
  `termCycleTotals`) seguiu no modelo, **sem uso na tela nem no Excel**. **A aba `Matriz_Termos_MesInteiro`
  saiu do Excel em 14/10/2026** (pedido do usuário: "Pode remover a aba MesInteiro do Excel" e, ao
  perguntar qual aba era, "Pode tirar"): **não recoloque**. Fica a `Matriz_Termos_21a20`, a mesma da
  tela. Se um dia a conta do mês inteiro não for mais necessária, o modelo pode perdê-la também (só com
  o usuário pedindo).
- **Atualização automática da pasta** (pedido do usuário, 14/10/2026: "Como faço para que quando eu ou
  alguém atualizar a pasta com um novo arquivo ou modificar um existente a atualização aconteça
  simultaneamente para todos neste painel?" e, à proposta, "Pode fazer a opção A"). **Como era**: cada
  navegador lê a PRÓPRIA cópia da pasta do OneDrive; clicar em "Atualizar dashboard" gravava só um aviso
  (`/api/dashboard-update`, Durable Object: revisão, hora e e-mail, **nenhum dado de planilha**) e os
  outros navegadores mostravam a faixa "Nova atualização disponível" a cada 20 s, para cada um clicar.
  **Agora** (`lib/folder-watch.ts` + `autoSyncFolder` em `app/dashboard-client.tsx`): (1) a cada **60 s**
  (`FOLDER_POLL_MS`), ao voltar para a aba (`visibilitychange`) e ao focar a janela (no mínimo 15 s entre
  conferências), o painel compara a **assinatura da pasta** (caminho + tamanho + data de modificação de
  cada planilha, `folderSignature`; é a mesma regra do cache para "arquivo igual") com a da última leitura;
  (2) se difere, espera **5 s** (`FOLDER_SETTLE_MS`) e confere de novo, **só lê se a pasta ficou igual nas
  duas** (para não pegar planilha que o OneDrive ainda grava; pasta que "ficou vazia" de repente é tratada
  como indisponível e não recarrega) e então chama `loadFiles` (o cache reaproveita o que não mudou);
  (3) a mudança descoberta assim é **publicada** (`publishSharedUpdate`) para os outros; (4) o aviso de
  outra pessoa (`checkSharedUpdate`, a cada 20 s) agora **recarrega sozinho** em vez de só mostrar a
  faixa, e **não publica de volta** (senão cada recarga viraria um aviso novo). Só aparece a faixa "Nova
  atualização disponível" (e o clique em Atualizar dashboard) quando a leitura automática **não é
  possível**: sem pasta guardada, ou sem autorização (o Chrome/Edge pedem de novo ao reabrir o navegador:
  `queryPermission !== "granted"`), ou se a leitura falhar. O cabeçalho mostra "Atualização automática
  ligada" (`data-auto-sync`) quando está valendo. **A leitura automática espera** enquanto o painel carrega,
  gera PDF/Excel ou está com a aba escondida (`busyRef`), e `updateDashboard` recusa um clique durante uma
  leitura automática (duas leituras gravariam o cache duas vezes). **Limites que o usuário tem de saber**:
  cada computador lê a sua pasta, então a novidade só chega a quem já a tem no OneDrive (o painel de quem
  ainda não sincronizou pega sozinho na conferência seguinte); e **nenhum dado de planilha vai para o
  servidor** (centralizar os dados, ou ler do SharePoint pelo Microsoft Graph, foi a opção B e **não foi
  pedida**; exigiria decisão do usuário e da TI). `loadFiles` devolve `{ ok, changed }` e só grava a
  assinatura (`folderSignatureRef`) quando a leitura termina com sucesso. Testado também com Playwright num
  Chromium real e uma pasta de verdade (OPFS): arquivo novo achado sozinho em ~64 s, aviso de colega
  recarregando em ~20 s sem clique, e sem autorização caindo na faixa.
- **Painel offline (30/10/2026)** (pedido do usuário: "notei que o painel executivo ele fica offline quando estou sem
  internet. É possível eu montar alguma coisa para trabalhar com ele sem precisar de internet"; das quatro ideias que dei —
  painel offline no mesmo endereço, pacote local, HTML único e retrato offline — escolheu **"Pode fazer a opção 1"**). Como
  as contas já rodavam no navegador, o que faltava era a página: o `dashboard-cache-reset` de `app/page.tsx` apagava todo
  cache e todo service worker a cada abertura (para ninguém ficar preso numa versão velha). **Agora** há o service worker
  **`public/sw.js`** (registrado por esse mesmo script, escopo `${basePath}/`) com **uma regra só: com internet tudo vem
  da rede, como antes; a cópia guardada só entra quando a rede FALHA** (resposta da rede com erro — 500, redirecionamento
  de login — passa como veio). Ele guarda a página e os arquivos dela (`<script src>` e `<link href>` de `/_next/` lidos
  do HTML, mais `vendor/xlsx.full.min.js`, `favicon.svg`, `manifest.webmanifest` e os ícones), no cache
  **`painel-offline-v1`**; **nunca guarda nada de `/api/`** (aviso de atualização e trocas de matrícula, que sem internet
  já falhavam em silêncio ou ficam pendentes) nem as planilhas. A página só é trocada na cópia quando **todos** os arquivos
  dela foram guardados (senão fica a versão anterior inteira), e os arquivos de versões antigas saem quando a página nova
  entra. O `dashboard-cache-reset` **continua apagando** todo outro cache e todo outro service worker, e o recarregamento
  por versão (`_appv`) segue igual; só a cópia `painel-offline-` e o `/sw.js` ficam. O cabeçalho mostra **"Sem internet ·
  usando a cópia guardada do painel"** (`data-offline`, `navigator.onLine`). `public/manifest.webmanifest` + `icon-192.png`
  e `icon-512.png` (o favicon num quadrado azul-escuro) deixam **instalar como aplicativo** no Chrome/Edge. **Testado** com
  `tests/painel-offline.test.mjs` (o `sw.js` de verdade num `vm`, com rede e Cache Storage simulados) e no Chromium com
  Playwright, contra um servidor com os mesmos cabeçalhos da produção (`no-store` e `Clear-Site-Data: "cache"`, que **não**
  apaga a cópia): com o servidor desligado o painel abriu pela cópia, com o React e a biblioteca do Excel. **Limites que o
  usuário sabe**: precisa abrir uma vez com internet em cada computador; arquivos novos dos colegas só chegam quando o
  OneDrive sincroniza; recomendei marcar a pasta como "Sempre manter neste dispositivo". **Ao mudar o `sw.js`, suba
  `CACHE_NAME`** só se o formato da cópia mudar (a ativação apaga as cópias de outro nome); **não volte a apagar todos os
  caches no `dashboard-cache-reset`** sem o usuário pedir (o painel deixaria de abrir sem internet).
- **"Carregando dados" ao trocar o filtro (03/12/2026)** (pedido do usuário: "Quando mudo o mês no filtro demora a mudar a
  tela. Coloque uma mensagem grande dizendo 'Carregando Dados' e veja se diminui esse tempo de carregamento"). As contas do
  painel (`model`) são refeitas a cada troca de mês, cidade, frente ou dia, e com o ano inteiro carregado isso leva alguns
  segundos, com a tela congelada. **Agora** o filtro escolhido (`filters`) muda na hora e as contas usam a versão atrasada
  (`useDeferredValue` sobre `modelInputs` = `{ prepared, filters }`, `shownInputs`): o React mostra primeiro a tela com o
  aviso grande **"Carregando dados"** (`data-recalculating`, `recalculating`, fora da impressão) e depois calcula os números
  novos; o aviso some sozinho. Os seletores leem `filters.*`; tudo o mais (cards, PDF, Excel) lê os valores já calculados
  (`month`, `city`… de `shownInputs.filters`), então tela e exportação seguem batendo. **Ganho de tempo**: dados e filtros vão
  juntos para as contas, então a leitura de dados novos que também troca o mês faz as contas uma vez só (eram duas). **A conta
  em si não ficou mais rápida**; para isso seria preciso medir, com a pasta real, que parte do `model` pesa mais. O seletor de
  cidade passou a dizer "Todas as N cidades" (6 na Leste).
- **Painel mais leve (08/12/2026)** (pedido do usuário: "O painel está travando muito, será que é preciso fazer uma limpeza?" e
  **"Está travando até na troca de aba"**). Medido no Chromium com os dados da Leste de jan a nov/26: a troca de aba leva 0,2 a
  0,5 s, mas **abrir o painel pela cópia guardada travava a tela por blocos de 12 a 17 s** (38 s até ficar pronto), e o perfil
  mostrou ~20 s só em `norm()`, chamada milhões de vezes com os mesmos textos (`val()` normaliza os nomes de coluna a cada
  chamada; `interiorCityLabel` normaliza as 12 cidades a cada linha). **Agora `norm()` guarda o resultado** de cada texto curto
  (`globalThis.__painelNorm`, até 200 mil textos de até 120 caracteres; o resultado é o mesmo de antes, um teste compara). Medido: reabrir
  pela cópia **38 s → 12 s**, maior trava **17 s → 5,7 s**; ler a pasta inteira, de 123 s para 83 s de tela travada. A memória fica no
  `globalThis` porque o módulo chama `norm()` ao carregar e os testes copiam só a função. **Não limpe os dados do site
  no navegador para "desafogar"**: o fechamento mensal das implantações fica no `localStorage`. Ainda pesam: a leitura do XLSX
  na mesma linha da tela (`XLSX.read`, sem Web Worker) e as duas regiões carregadas juntas.
- **Leitura com menos memória (11/12/2026)** (pedido do usuário, com o print "Ah, não! Código de erro: Out of Memory" durante "Processando
  arquivo 50 de 60", depois da zona 1 na Leste: "Toda hora está dando isso aqui. Pode consertar?"). **Causa provável (não medida com a
  pasta real)**: o `PARSER_VERSION` 32 mandou reler a pasta inteira nas duas regiões, e a releitura segura todos os arquivos lidos na
  memória até o fim. **Agora** `parseSelectedFile` solta os bytes do arquivo (`buffer`/`bytes`) e cada aba (`delete wb.Sheets[...]`) assim
  que viram linhas; as contas não mudaram. **A releitura é progressiva**: o cache é gravado de 5 em 5 arquivos, então, se a aba cair,
  ao recarregar o painel continua dos arquivos que faltam. Se voltar a cair, o próximo passo é ler uma região de cada vez (a Leste só depois
  de a Interior terminar e liberar a memória) ou reduzir as linhas guardadas na leitura.
- **Nome do PDF com a data do dia (11/12/2026)** (pedido do usuário, com o print do nome `Resumo_Executivo_Interior_e_Leste_11.12.pdf`: "neste local do PDF, faça sair com a data do dia"): os três arquivos das duas regiões ("Baixar PDF", "Baixar PDF 2" e "Baixar Interior + Leste") terminam com a data de hoje em **dd.mm.aaaa** (`todayFileStamp`, ex.: `Resumo_Executivo_Interior_e_Leste_11.12.2026`), no lugar do mês do filtro. **Só o nome mudou**; conteúdo e layout são os mesmos.
- **Botões "Baixar PDF 2" e "Baixar Interior + Leste" retirados do painel (11/12/2026)** (pedido do usuário, com o print dos dois botões do cabeçalho: "Tire esses botões do painel. Pode remover!"): saíram do cabeçalho, nas duas regiões, junto com `exportPdfLandscape` e `exportBothRegions`. **Ficam** o "Baixar PDF" (as duas regiões em retrato), o Excel e o Copiar Resumo. **Não recoloque** sem o usuário pedir. `buildSummaryReportLandscapeHtml` e `buildSummaryReportSwitchHtml` seguem em `lib/summary-report.ts` (e os testes deles), para voltar sem refazer; **só o botão e a função do painel saíram**. Onde este arquivo fala desses dois botões, leia como histórico. O nome do PDF (data do dia) vale só para o "Baixar PDF".
- **Só a região aberta carrega (16/12/2026)** (pedido do usuário, com o print do "Out of Memory" que seguiu mesmo depois da leitura leve do arquivo da Comissão, `sheetRows` 20.000 em `isCommissionWorkbookPath`: "Só a região aberta"). **Desfaz o "carregar os dois juntos" de 04/12/2026**: `markRegionReady` só registra a própria região; a outra é montada (`mountRegion`) quando o usuário clica em LAGOS/LESTE ou quando o "Baixar PDF" precisa dela (`bothRegionsData`). Depois de visitada, a região segue montada (troca instantânea). **Não medido com a pasta real.**
- **Painel parado sem refazer a tela (11/12/2026)** (pedido do usuário: "Está travando muito!"; trava "em todas as etapas
  inclusive quando já está tudo carregado e aberto"). **Causa achada por leitura do código (não medida com a pasta real)**: a
  conferência do aviso compartilhado roda a cada 20 s e fazia `setLastSharedUpdate(latest)` com um objeto novo do JSON; esse
  estado nunca é lido (a linha "Última atualização compartilhada" saiu), mas o React refazia a tela inteira do painel a cada 20 s.
  Agora o estado só muda quando a **revisão** muda. **Se ainda travar**, o próximo passo é medir com a pasta real (aba Performance
  do Chrome) o que pesa no render e nas contas (`prepared`, `model`), e avaliar filtrar as linhas pelas cidades da região na leitura.
- **SheetJS**: vendorizado em `public/vendor/xlsx.full.min.js` (versão 0.18.5, sem o modo `dense` para gravar).
- **Exportar Excel com "Todos os meses" (08/12/2026)** (pedido do usuário, com o print do botão: **"De uma olhada pois a exportação
  excel não está funcionando"**). Reproduzido no Chromium com os dados da Leste de jan a dez/26: com um mês escolhido o Excel saía;
  com **"Todos os meses"** a aba `Atividades` tinha ~550 mil linhas × ~30 colunas e o `json_to_sheet` do SheetJS quebrava com
  **"Too many properties to enumerate"** (a aba guarda uma propriedade por célula), e o painel só dizia "Não foi possível gerar o
  Excel". **Agora a aba grande vira várias** (`excelSheetParts`, `EXCEL_SHEET_MAX_CELLS = 2_000_000` em
  `app/dashboard-client.tsx`, usado pelo `appendSheet` do `exportExcel`): a 1ª parte guarda o nome e as outras se chamam
  `Atividades_2`, `Atividades_3`… (o nome é cortado para caber em 31 caracteres), com as mesmas linhas na mesma ordem e **todas as partes com as mesmas colunas, na mesma ordem** (`header`). Medido: com a Leste de jan a dez/26 em "Todos os meses" o Excel saiu em ~40 s, com 170 MB e a aba Atividades em 8 partes (~77 mil linhas cada). Aba pequena
  não muda (com um mês escolhido o Excel é o de antes). O erro de verdade agora vai para o console do navegador (`console.error
  ("Exportar Excel falhou:", …)`). Os outros botões de Excel (faturáveis, reincidentes, Backlog…) exportam listas pequenas e não
  mudaram.

- **Faturamento de termos pelo Serviço Avulso (30/12/2026)** (pedido do usuário: "ao invés de puxar o faturamento de termos
  pelo arquivo histórico, puxe do arquivo serviços avulsos", com a lista de 32 rubricas; e **"você só vai somar o que
  aparecer ali. Apareceu a rúbrica… tá faturado, você soma"**). Vale nas duas regiões. **Regra**
  (`lib/term-billing-rubrics.ts`): toda linha do Serviço Avulso (pasta `Faturamento`) com uma das 32 rubricas, de cidade da
  região, é faturamento de termo, **tenha ou não termo aplicado no painel**; soma por matrícula e Referência de Leitura (o
  mês); vale o arquivo mais novo de cada referência. Como o Serviço Avulso **não tem número de O.S.**, a cobrança é ligada ao
  termo pela **matrícula** (termo aplicado até o mês da cobrança, primeiro o não faturado e não cancelado, o mais recente), e
  o termo ligado vira Faturado. A data é o dia 1 da referência (cai no mesmo mês no ciclo 21 a 20) e não há prazo em dias.
  **O Faturamento Termos só vale nos meses SEM arquivo do Serviço Avulso** (escolha minha, avisada ao usuário; se ele quiser
  só o Serviço Avulso, é tirar essa leitura). "Termos faturados" passa a contar matrículas cobradas por mês. Apurado com o
  arquivo de 12/2026: Interior R$ 616.924,02 (144) e Leste R$ 1.285.411,53 (241); Rio de Janeiro e Magé ficam fora. Sem novo
  `PARSER_VERSION`.
- **Negociado sem faturamento (30/12/2026)** (pedido do usuário: "Criar a situação"): o termo "Negociado" no Status Termos
  sem cobrança no Serviço Avulso ficava fora de todas as situações (conferência "Situação dos termos" 196 × 194). Ele tem
  situação própria, depois de Cancelado e Isento na precedência: barra no gráfico, folha na árvore dos termos, card (só
  quando há) e linha no Resumo do Excel. Não soma no valor faturado. A matriz 21 a 20 segue contando em "Sem status".
- **Pasta da Central de links e data dos dados (30/12/2026)** (pedido do usuário: "Quero que este painel deixe de ter o botão 'Conectar pasta' e
  passe a usar a pasta conectada na Central de links" e "adicione em baixo do nome do painel a data de modificação mais recente indicando a
  ultima atualização que foi carregada"). **Saíram "Conectar pasta", "Trocar pasta" e a escolha manual de pasta**: não recoloque. A
  pasta-raiz vem do IndexedDB `aguas_central_pasta` (loja `pasta`, chave `raiz`; nomes iguais em todos os painéis), por
  `lib/pasta-do-painel.js` (o mesmo arquivo em todos os repositórios); a que o painel guardava antes é só reserva. `findPanelFolder` acha
  a subpasta pelo nome ("Painel Executivo" ou "Dashboard Executivo", até 3 níveis; "Book Executivo DRE" é de outro painel) e
  `collectDirectoryFiles` lê só ela; sem achar, lê a raiz. Sem a permissão salva aparece "Carregar a pasta" e vale o primeiro clique
  na página. O fechamento mensal (guardado pelo nome da pasta) é copiado quando a pasta muda de nome
  (`carryClosedImplantationSnapshots`). A data embaixo do nome (`#dadosAtualizados`, `store.newestFile`) é a do arquivo reconhecido
  modificado por último; "Atualizado em…" continua sendo a hora da leitura. Onde este arquivo fala em "Conectar pasta" ou "Trocar
  pasta", leia como histórico.
- **Leitura mais rápida (31/12/2026)** (pedido do usuário: "otimizar o máximo possível o carregamento dos arquivos"). Três mudanças,
  **sem mudar nenhuma linha lida** (sem novo `PARSER_VERSION`): (1) `lib/planilha-enxuta.ts` tira do .xlsx e do .csv, antes do
  SheetJS, as colunas que `normalizedRow` não olha; quem diz quais são é **`isReadColumn`** (`app/dashboard-client.tsx`): **se
  `normalizedRow` passar a olhar outra coluna, ponha-a ali**, senão ela some antes da leitura (um teste confere). As 31 primeiras
  linhas (`HEADER_SEARCH_ROWS`) e a linha que só tem valor em coluna descartada ficam inteiras; formato inesperado segue inteiro pelo
  SheetJS; as Metas não são enxugadas. (2) A `parseSelectedFile` roda em segundo plano em `worker/leitor.ts`, que
  `scripts/build-reader.mjs` compila para `public/leitor.worker.js` (sai junto no `npm run build` e no `build:pages`; não edite à
  mão). Ele importa o `dashboard-client.tsx` sem as telas: **`parseSelectedFile` não pode usar `window` nem React**. `lib/leitores.ts`
  cuida da fila (até 3 leitores, metade dos processadores) e, se um falha ou é de outra versão, a página lê o arquivo. (3) A região
  aproveita o arquivo que a outra já leu (`getFilesReadByOtherRegion`), então **a leitura não pode depender da região**.
## Siglas e nomes

- **VCG = "Vem Com A Gente"**: um **projeto de varredura da Águas do Rio que visa levar saneamento
  básico à população do estado do Rio de Janeiro** (definição do usuário, 09/10/2026: "Para que
  fique gravado aí"). No painel, "VCG" é a frente de implantação desse projeto (a equipe que implanta é a
  `RIOVCGEXTIN`, veja "Quem implanta pelo VCG"), ao lado de "Serviços", que é a implantação de ligação
  de água comum (no Faturamento Implantação, `VEM COM A GENTE` = VCG e `IMPLANTAÇÃO DE LIGAÇÃO ÁGUA` =
  Serviços). A cobrança da VCG é parcelada (em 48x). **Nunca descreva a VCG de outro jeito**; em
  texto para quem não conhece a sigla (relatórios, explicações, documentos), escreva "Vem Com A Gente (VCG)".

## Regras permanentes do usuário

0. **Nenhum dado pessoal no repositório (LGPD, pedido do usuário, 30/12/2026).** Não escreva em código, testes,
   documentação, commit ou PR: nome de cliente ou de atendente, matrícula real, CPF, endereço, telefone ou caminho com
   nome de usuário. As matrículas daqui são códigos fictícios (1099…, 9269…, 100000…, 1030000…) e as pessoas são
   "Atendente A/B/C/D" e "PESSOA FICTICIA". Quem fica fora de Outros canais está em `EXCLUDED_ATTENDANCE_USERS` como
   código (`attendanceUserCode`).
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
   check `Workers Builds: painel-executivo` do commit **da `main`** tiver conclusão
   `success` (ou o usuário mostrar a versão nova em "Active deployment"). Mesmo assim,
   deixe claro se você não abriu o site.
10. **PDF**: depois de mudar o layout, gere uma prévia com Playwright e o
    Chromium pré-instalado, olhe a imagem e confira as páginas A4 (PDF 1: uma
    folha; PDF 2: no máximo 2). Teste também um caso pesado (13 frentes de termos).

## Fluxo de trabalho com o GitHub

- Repositório: `comercialadrclaude-adr/painel-executivo` (público), base `main`.
- Para cada pedido, crie um branch a partir do `main` atualizado
  (`feature/<descricao>`), faça commit, envie e abra o PR como **draft**.
- **Pode mesclar sozinha, sem esperar ordem.** O usuário autorizou em
  05/10/2026 ("Não espere minha ordem para mesclar. Grave isso!") e vale para
  qualquer sessão. Mescle quando o check `build-and-test` do último commit estiver
  `success` e não houver conflito nem pergunta sua em aberto para o usuário sobre
  aquele PR. **Desde 28/10/2026 os PRs não têm mais o check `Workers Builds`**: o
  usuário mandou desligar os builds de prévia ("Desliga os builds de prévia, pode
  mesclar assim"), porque eles falhavam sempre (veja "Publicação"). Antes de mesclar,
  tire o PR do modo draft e faça squash merge com `expectedHeadSha` (os 40 caracteres
  do commit). **Depois do merge, confira o build da `main`** (o check `Workers Builds:
  painel-executivo` do commit do merge) e avise o usuário o que foi mesclado e se
  foi ao ar. Check vermelho, conflito ou dúvida sobre o pedido: **não mescle**.
- Mensagens de commit e descrições de PR em português.

## Publicação (Cloudflare) — atenção

- **Hoje (28/10/2026) só a `main` builda e publica**: os builds de prévia dos PRs foram desligados a pedido do
  usuário (Settings → Builds → aba "Previews Base" → "Builds for Preview branches" desligado), e a produção usa
  `npm run build` + `npx wrangler deploy` (aba "Production"). O texto abaixo é histórico.
- Antes da reconexão de 27/10/2026, o Cloudflare Workers Builds **publicava em produção qualquer branch
  enviado**, não só o `main`. Um envio num branch de PR já ia ao ar. O bot
  comentava "Deployment successful" no PR.
- **Branch antigo perigoso**: `claude/painel-repositorio-git-75nbqt` tem
  código muito antigo. Já foi publicado por engano uma vez e o painel
  "retrocedeu" (o usuário reverteu pela Cloudflare). **Não envie nada para
  ele.** A solução combinada é o usuário apagá-lo no GitHub, ou autorizar
  explicitamente que ele seja substituído pelo conteúdo do `main`.
- **Branch que já teve PR mesclado por squash**: não o reutilize (o `git push` é recusado e **force-push não é
  permitido**). Comece cada pedido num branch novo a partir do `main` (`feature/<descricao>`), como manda o fluxo acima.
- **A Cloudflare parou de buildar (27/10/2026)**: desde o build de 23/10 (merge do #159), **nenhum envio gerou build**,
  nem de branch de PR (`claude/beautiful-wozniak-pbzwxd`, `feature/troca-de-titularidade`) nem da `main` (merge do #161,
  `9524d13`): sem check `Workers Builds: painel-executivo` e sem item novo em Deployments. As configurações estavam certas
  (Production branch `main`, "Builds for non-production branches" marcado, "Disable builds" desligado, repositório
  conectado) e o deploy simulado (`wrangler deploy --dry-run`) passou, então a falha é na ligação Cloudflare ↔ GitHub. O
  **#161 foi mesclado por ordem do usuário ("Mescle") só com o `build-and-test`**. Depois o usuário desconectou e
  reconectou o repositório na Cloudflare (Settings → Builds → Git repository); como reconectar não builda sozinho, este
  envio de documentação serviu de teste: o check voltou a aparecer, mas o build (#7b2794f5) **travou por mais de 27
  minutos** depois do `next build`. A reconexão tinha trocado o **token de build** pelo "sentinela-ai build token" (de outro
  Worker da conta) e o comando dos branches por `npx wrangler preview` (beta). O usuário pôs de volta o **"painel-executivo
  build token"**; a configuração de produção ficou `npm run build` + `npx wrangler deploy`, Root `/`. **Depois de reconectar,
  confira o token e os comandos das duas abas da seção Builds ("Production" e "Previews Base")**; o comando de branch que
  funcionava era `npx wrangler versions upload`. Com o token corrigido, o build seguinte (`2a51bcc7`) **falhou no deploy da
  prévia**: o build passou, e o `npx wrangler preview` parou em "Your Wrangler configuration needs a `previews` block" (e
  avisou que os Durable Objects não entram na prévia). Depois da reconexão a tela de Builds **não tem mais
  campo de comando para os branches**: a Cloudflare roda `npx wrangler preview` por conta própria nos PRs. A tentativa de
  trocar o comando acabou pondo `npx wrangler versions upload` no **Deploy command da produção**, que só sobe uma versão e
  **não publica**; o certo ali é **`npx wrangler deploy`** (o usuário foi avisado para voltar). **Solução, autorizada pelo
  usuário em 27/10/2026 ("Pode acrescentar")**: o `wrangler.jsonc` ganhou **`"previews": {}`**, que só vale para as prévias
  (o `wrangler deploy --dry-run` da produção segue igual, com o Durable Object; um teste confere). As prévias de PR não levam
  o Durable Object, então nelas a troca compartilhada de matrículas e o aviso de atualização não funcionam; a produção não
  muda. Depois de mudar a configuração, o "Retry" de um build antigo não serve: dispare um build novo com um envio novo.
  **Build da `main` "Ready" sem mudar o "Active deployment"** = o Deploy command da produção estava em `versions upload` (a
  versão subiu, mas não foi ao ar). Foi o que houve com o merge do #162 (build `c6cfc5f3`, 27/10/2026): o usuário publicou pelo
  **"⋯" da linha do build → Deploy version**, e a `c6cfc5f3` passou a ser a versão ativa (a coluna "Traffic %" mostra 0% nos
  primeiros segundos só porque ainda não houve acesso). As prévias de PR seguiram falhando depois do bloco `previews` (builds
  `c142f02f`, `524b46cb`, `4b8d30b5` e `5825b715`), mas **não por causa dele**: o log do `5825b715` mostrou que o build do
  branch rodava `npx wrangler versions upload` e parava em "The name in your wrangler.jsonc file (painel-executivo) must match
  the name of your Worker". O nome está certo; a mensagem é o teste `WRANGLER_CI_MATCH_TAG` do wrangler
  (`verifyWorkerMatchesCITag`, que roda no `deploy` e no `versions upload`, não no `preview`): no build de prévia a Cloudflare
  passa uma marca que não é a do Worker de produção, então **`deploy` e `versions upload` sempre falham nos branches**.
  **A configuração certa (Settings → Builds) é: aba "Production" com Deploy command `npx wrangler deploy`; aba "Previews
  Base" com Preview command `npx wrangler preview`** (Build command `npm run build` e Root `/` nas duas, token "painel-executivo
  build token"). Nunca ponha `npx wrangler deploy` no Preview command: é o comando que publica em produção. Em 28/10/2026 o usuário
  deixou as duas abas assim (print da aba Previews Base com `npx wrangler preview`). **Se o check não aparecer em ~2 minutos depois de um push, avise o usuário em vez
  de esperar**: daqui não há acesso à Cloudflare (nenhuma credencial no ambiente). Saída que independe da integração:
  um workflow do GitHub Actions com `wrangler deploy` e o segredo `CLOUDFLARE_API_TOKEN` (só se o usuário criar o token).
- **Builds de prévia desligados (28/10/2026)**. Mesmo com o Preview command em `npx wrangler preview` na aba
  "Previews Base", os builds dos PRs (`13717809` e `ed2623de`, commit `c97677b`) seguiram rodando `npx wrangler
  versions upload` e parando no erro do nome. O usuário escolheu desligar "Builds for Preview branches" e mesclar só
  com o `build-and-test` ("Desliga os builds de prévia, pode mesclar assim"). O bloco `"previews": {}` do
  `wrangler.jsonc` ficou (não atrapalha a produção e serve se as prévias forem religadas). Para religar as prévias, a
  causa do `versions upload` nos branches tem de ser achada antes, com o log do build na mão.

## Regras de negócio que mais causam confusão

- **Venda faturável** (o card se chama **Base Faturável** desde 07/10/2026, pedido do
  usuário; o PDF segue com "Venda faturável VCG"; o texto do WhatsApp, curto, só traz "Faturável (VCG)" em Vendas, o mesmo número): cada chave é Social, Faturada, Provisória, Sem base de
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
  total, nos cards, no PDF, no texto, no Excel e na aba Conferências. **Desde 27/10/2026 há uma
  quarta, a Troca de titularidade** (só aparece quando existe; veja o item dela mais abaixo), e a
  soma passa a ser Faturadas + Social + Troca de titularidade + Backlog = total. **O Backlog se
  abre em três etapas** (veja logo abaixo).
- **Backlog em etapas** (`backlogReason`, `backlogStageCounts`, `BacklogStages`; pedido
  do usuário, 07/10/2026: "no backlog se não houver implantação, abra embaixo por
  exemplo: Pendente de Implantação: 02"). Cada matrícula do Backlog tem um motivo, e cada
  motivo pertence a uma etapa; as três somam o Backlog (a aba Conferências confere):
  - **Pendente de Implantação**: não houve implantação finalizada (Ligação de Água
    finalizada, **Instalação de HD executada ou "Instalado em" do Consulta Cliente**, em qualquer dos
    meses lidos; veja o item logo abaixo). Inclui a matrícula provisória (926…), que não
    cruza com a implantação porque esta sai com a matrícula definitiva, e a ligação provisória
    no Consulta Cliente.
  - **Pendente de Tratativa**: houve implantação finalizada, mas **ainda
    falta nome válido, ou a ligação está inativa/desativada, ou está provisória** no
    Consulta Cliente (`UNTREATED_CONNECTION_STATUSES`). Na VCG, a implantação com serviço
    adicional também (nas Implantações ela conta em Clientes sem cadastro), **a menos que o
    Consulta Cliente mostre a ligação Ativa e com titular válido** (veja o item logo abaixo).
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
  **Etapas do Backlog em caixinha à parte (28/10/2026)** (pedido do usuário, com o print de "Backlog 37" e as três
  etapas no card Base Faturável da aba Cadastro - VCG: "Dá uma diferenciada para o olhar não se perder e pensar que é o
  mesmo"): `BacklogStages` desenha as etapas **recuadas (`ml-3`), numa caixinha de fundo cinza-claro com a barra na cor
  do Backlog, mais estreita que o card (`max-w-64`)**, cada etapa com "↳" e o número **sem negrito**; assim os números das
  etapas não ficam na coluna de Faturadas, Social e Backlog. **Só o desenho mudou** (etapas, números e ordem são os de
  antes). A árvore das vendas da aba Vendas não mudou (lá o número do Backlog é grande e as etapas já são pequenas).
- **Serviço adicional liberado pelo Consulta Cliente e Instalação de HD** (pedido do usuário,
  20/10/2026, com duas matrículas do Excel das faturáveis de out/26). Duas regras novas, nas respostas
  dele às perguntas "Ativa + titular válido libera" e "Só nas matrículas faturáveis":
  1. **VCG: Ativa + titular válido libera o serviço adicional.** A **109900015** (VCG, Rio Bonito)
     estava em Pendente de Tratativa só porque a O.S. de implantação trazia serviço adicional
     (em set/26 o `310013`, irregularidade), embora o Consulta Cliente a mostrasse `Ativa`, com titular de
     verdade (set/26 era `Cortada` com o nome genérico "REALIZE SEU CADASTRO…") e instalada em
     05/10/2026. Usuário: "Porque esse cliente está como tratativa pendente se já está tudo certo com
     ele?" e "Essa não teve nenhum serviço que fosse impeditivo". **Agora, na VCG, a implantação com
     serviço adicional só fica "Com serviço adicional" (Clientes sem cadastro nas Implantações,
     Pendente de Tratativa nas faturáveis) se o Consulta Cliente NÃO mostrar a ligação `Ativa` com nome
     válido**; mostrando, ela é **Backlog** (Aguardando faturamento nas faturáveis). A regra está em
     `buildRealizedImplantationRecords` e vale **na Base Faturável e nas Implantações da VCG** (os
     números dos cards, da mini árvore, do Excel do Backlog e do "Clientes sem cadastro" mudam juntos,
     porque todos usam a mesma conta). **Só a VCG**: em Serviços o serviço adicional já era Backlog.
     **Não libera** ligação `Inativa`, `Desativada`, `Provisória`, `Cortada` ou `Corte Pedido`, nem `Ativa`
     com nome genérico, nem matrícula sem registro no Consulta Cliente (nada prova que esteja pronta).
     **Mês encerrado não muda**: a coorte guardada fica como estava (`closedImplantationStatus` só deixa
     o Backlog diminuir). O tipo do serviço adicional não é olhado: o que libera é o Consulta Cliente
     provar que a ligação está pronta. O número informativo "Com serviço adicional" cai pelas liberadas.
  2. **Instalação de HD executada vale como implantação nas matrículas faturáveis.** A **109900025**
     (venda "Lote não cadastrado" de 14/10, Triagem e Instalação de HD executadas em 15/10, ligação
     ainda `Inativa` com titular válido, medidor instalado em 15/10) estava em **Pendente de
     Implantação** porque nenhuma O.S. de Ligação de Água foi finalizada. Usuário: "teve Instalação de HD
     mas está inativa e deveria contar como Pendente de Tratativa. Isso deve contar como implantação
     também". **Agora**, para a matrícula da Base Faturável, a O.S. **"INSTALAÇÃO DE HD"** (Hidrometria,
     204001/104001, **finalizada**; `isHdInstallation`) vale como implantação finalizada **quando a
     matrícula não tem nenhuma Ligação de Água finalizada** (se tem, a data da Ligação de Água é a que
     vale): `implantationTrailByConnection` põe a data da HD em `finalizedAt` (com `finalizedByHd`) e o
     motivo diz "Instalação de HD executada em dd/mm/aaaa (vale como implantação)". Com a ligação
     **Inativa** (ou sem titular válido, ou provisória) ela é **Pendente de Tratativa**; `Ativa` com
     titular válido (ou sem registro no Consulta Cliente), **Aguardando faturamento**. **A SUBSTITUIÇÃO de
     HD (204005) não vale, nem a Instalação de HD cancelada ou paralisada.** **Só nas matrículas
     faturáveis**: o usuário escolheu essa opção e **a aba Implantações NÃO conta a Instalação de HD**
     (`isImplantation` segue só Ligação de Água finalizada; em set/26 foram 271 Instalações de HD, a maioria
     de ligações que já existiam). **Não estenda à aba Implantações** sem o usuário pedir. Em set/26 nenhuma
     das 60 faturáveis sem Ligação de Água finalizada tinha Instalação de HD, então nenhum número de
     setembro muda. Sem novo `PARSER_VERSION` (as O.S. de Hidrometria já vêm no cache). **Não apurado
     com a pasta do usuário**: só tenho o Consulta Cliente de out/26 e o print do histórico da
     109900025, não as atividades de out/26.
- **"Instalado em" do Consulta Cliente vale como implantação no Backlog** (pedido do usuário, 23/10/2026, com duas
  matrículas de out/26 em Pendente de Implantação: **109900030**, "Esse teve implantação em 2023" — Consulta Cliente
  `Ativa`, nome "LOTE NAO CADASTRADO", instalada em 27/09/2023 —, e **109900025**, de novo "teve Instalação de HD e ainda
  está como pendente de implantação" — Consulta Cliente `Inativa`, titular válido, instalada em 15/10/2026 com medidor novo).
  **Causa**: a regra da Instalação de HD de 20/10 só funciona se a O.S. de HD estiver nos arquivos lidos, e a de Ligação de
  Água de 2023 nunca estaria (a pasta não tem 2023); sem O.S., `backlogReason` mandava a matrícula para
  `installedBefore`/`installedNoOrder` (Pendente de Implantação) mesmo com a ligação instalada. **Agora**: sem O.S. finalizada,
  a data **"Instalado em"** do Consulta Cliente prova que a ligação foi instalada, e **instalada é implantada** — a matrícula
  segue as mesmas regras de quem tem O.S.: sem titular válido ou Inativa/Desativada → Pendente de Tratativa (`implantedNoRegistration`
  / `implantedInactive`); Ativa com titular válido → Aguardando faturamento (`implantedAwaiting`). **A ligação PROVISÓRIA no
  Consulta Cliente não prova nada** e segue Pendente de Implantação (`installedBefore`/`installedNoOrder` só existem para ela
  agora); sem data de instalação nada muda (`attempt*`, `noImplantation`). **A O.S. finalizada (ou a HD) continua valendo mais**
  que a data do Consulta Cliente. **Só o Backlog da venda faturável lê isso** (`backlogReason`): a trilha
  `implantationTrailByConnection` — que alimenta "Faturada: onde está" — **não ganhou a data**, então Faturadas, Social, a aba
  Implantações e todos os números validados ficam como estavam; muda só a etapa de quem estava em Pendente de Implantação
  (o Backlog total é o mesmo). O Excel das faturáveis ganhou a coluna **"Prova da implantação (Backlog)"** (O.S. de Ligação
  de Água finalizada · Instalação de HD executada · Instalado em (Consulta Cliente)) e "Implantação finalizada"/"Data" mostram a
  do Consulta Cliente quando é ela a prova. **Não apurado com a pasta do usuário** (não tenho as O.S. de out/26): não sei
  por que a O.S. de HD da 109900025 não foi reconhecida; com esta regra ela cai em Pendente de Tratativa de qualquer jeito.
  Se o usuário mandar a linha da O.S. de HD, vale conferir `isHdInstallation` (status `FINALIZADA`, descrição com "INSTALACAO DE HD").
- **A data "Instalado em" só vale com o número do hidrômetro (31/12/2026)** (pedido do usuário, com uma matrícula do Excel das
  faturáveis em Pendente de Tratativa, "Instalado em" de 2021 e sem implantação: **"só porque aparece uma data dizendo que foi
  instalado não basta para afirmar que teve instalação. Tem que constar o número do hidrômetro também para essa afirmação."**).
  Corrige a regra de 23/10/2026 logo acima: em `backlogReason` o Consulta Cliente só prova a implantação com **"Instalado em" E
  "N° do Medidor"** preenchidos (`hasMeter`, o mesmo da Troca de titularidade) e ligação não provisória. **Data sem hidrômetro**:
  a matrícula sem O.S. finalizada (nem HD) volta a **Pendente de Implantação** (o motivo da última O.S. que não terminou, ou "Sem
  implantação"), e o detalhe do Excel avisa que há data sem hidrômetro; "Implantação finalizada" diz "Não". A prova no Excel se
  chama "Instalado em + N° do Medidor (Consulta Cliente)". **Só muda a etapa dentro do Backlog**: o total dele, Faturadas,
  Social, Troca de titularidade e a aba Implantações são os mesmos. Vale nas duas regiões. Sem novo `PARSER_VERSION` (o medidor
  já era lido). **Não volte a aceitar a data sozinha.** Não conferido com a pasta real.
- **Ligação "Potencial" não prova implantação (31/12/2026)** (o usuário informou como "Implantação Pendente" uma venda que o painel punha em Aguardando faturamento, com "Instalado em" e situação POTENCIAL no Consulta Cliente): em `backlogReason`, POTENCIAL vale como PROVISÓRIA — mesmo com data e hidrômetro, sem O.S. finalizada (Ligação de Água ou Instalação de HD) a matrícula fica em **Pendente de Implantação**. Só muda a etapa dentro do Backlog. Sem novo `PARSER_VERSION`.
- **Backlog de faturáveis exige O.S. ou nome válido (31/12/2026)** (regra do usuário: **"não houve nenhuma ordem de serviço que trouxesse venda ou cadastro completo via vistoria cadastral ou verificação cadastral. Se não teve nenhum desses serviços e o nome não está válido, não pode estar como backlog de faturáveis"**): a resposta faturável do Forms ("Venda factível" ou "Lote não cadastrado — novo cliente") cuja matrícula não tem, em nenhum mês, O.S. finalizada de venda nem de vistoria ou verificação cadastral (302002, 202002, 202012), **e** está sem nome válido no Consulta Cliente, sai do Backlog, da Base Faturável e do Total de vendas, nas duas regiões. A implantação não substitui a O.S. **Faturadas e Social não mudam.** Sem registro no Consulta Cliente (926… ou fora da base carregada) continua contando. No ranking do Forms ela aparece como "Sem O.S. de venda ou cadastro" (`markUnprovenRegistrations`, lido por `formType`). As respostas que negam a venda ("Não faturável", "Venda não factível", "Infactível") contavam como faturáveis por engano e viraram "Não faturável". Sem novo `PARSER_VERSION`. Não conferido com a pasta real.
- **Troca de titularidade (Base Faturável; pedido do usuário, 27/10/2026)**. O usuário mandou o `Consulta_Cliente_-_27.10.xlsx`
  (resumido, 12 cidades) e a ideia de usar a data de instalação e o hidrômetro do Consulta Cliente para classificar melhor
  as vendas pendentes; depois da minha análise, a regra dele: **"Se já houve implantação na matrícula antes da O.S., se o
  nome do cliente foi incluído ou modificado depois de comparar o que veio de rua com o Consulta Cliente Rio Bonito, ele
  deve ser classificado como Troca de titularidade, pois não vai faturar porque já havia instalação de hidrômetro."**
  **Quarta caixinha da Base Faturável**, ao lado de Faturadas, Social e Backlog: **não fatura e não é Backlog** (como o
  Social, é uma matrícula que sai da fila de cobrança). **Precedência**: Social > Faturada > **Troca de titularidade** >
  Provisória > Sem base > Faturável (`faturableStatus`, `ownerChange`); quem já foi faturada continua Faturada e Social
  continua Social. **Regra** (`ownerChangeEvidence`, `app/dashboard-client.tsx`), as três provas juntas:
  1. **hidrômetro**: o Consulta Cliente traz o **N° do Medidor** (`hasMeter`; a data "Instalado em" sozinha existe até em
     ligação inativa sem medidor, 46 mil linhas no arquivo, e essa ainda vai precisar de implantação de verdade);
  2. **instalado antes da venda, com folga**: "Instalado em" mais de **`OWNER_CHANGE_MIN_AGE_DAYS = 90`** dias antes do dia
     1º do mês da venda. A folga existe para a ligação nova, instalada no fim do mês anterior e vendida logo depois (a
     109900021, instalada em 31/08 e faturada em set/26), não virar troca e sair da fila de cobrança. Por isso as duas
     instalações de ago/26 (109900019 e 109900047) **seguem no Backlog**;
  3. **o nome mudou entre a rua e o Consulta**: **incluído** (a O.S. de Atividades trouxe nome genérico — "LOTE NAO CADASTRADO",
     "REALIZE SEU CADASTRO"… — ou a resposta do Forms foi "Lote não cadastrado", e hoje o Consulta tem nome de verdade) ou
     **modificado** (a rua trouxe o nome de uma pessoa e o Consulta tem o de outra, `sameCustomerName`: o mesmo nome escrito de
     outro jeito não conta; iguais, ou com pelo menos dois nomes em comum cobrindo 60% do menor, sem DA/DE/DO).
  A ligação **provisória** no Consulta e o Consulta **sem nome de verdade** não provam nada. "O que veio de rua" são os nomes
  das O.S. de Atividades da matrícula (`customerCandidatesByConnection`, fontes "Atividades · cliente informado/solicitante") e
  a resposta "Lote não cadastrado" do Forms (tipo Tratativa cadastral). **`PARSER_VERSION` 26**: "N° do Medidor" passou a ser
  preservado (`N DO MEDIDOR`) e entra no registro do Consulta (`hasMeter`); a pasta é relida uma vez.
  **Onde aparece**: card Base Faturável da aba Cadastro - VCG (linha "Troca de titularidade", só quando existe,
  `data-owner-change-box`), a **árvore das vendas** (folha "Troca de titularidade" entre Social e Backlog, só com valor
  maior que zero; `lib/sales-tree.ts`, tom `slate`), `FaturableKindLine` ("Faturadas · Social · Troca de titularidade ·
  Backlog"), a frase do Faturável no ranking do Forms, a **aba Conferências** (as linhas "Faturadas + Social + Troca de
  titularidade + Backlog", "caixinhas por tipo" e o critério da árvore somam o número grande) e a ponte
  `lib/base-implantation-bridge.ts` (`BASE_BOXES` tem a quarta linha). **Excel das faturáveis**: `Caixinha` = "Troca de
  titularidade", o motivo no lugar do Backlog, as colunas "Troca de titularidade: o que mudou / nome que veio da rua / nome no
  Consulta Cliente" e, no Resumo, as linhas e o "Critério da Troca de titularidade". **PDFs e WhatsApp**: o PDF 1 e o texto
  não desenham a caixinha (`summaryReportData().vcg.ownerChange` leva o número, para a soma fechar); **o PDF 2 mostra a folha
  na árvore das vendas** porque ela vem do mesmo modelo (`salesTreeForReport`). Sem nenhuma troca nos dados, tudo é igual
  ao de antes. **Não mexe**: o tipo "Troca de Titularidade" do Forms (card "Titularidade trocada" do Cadastro - VCG) é outra
  coisa; a aba Implantações; o Backlog em etapas das demais matrículas.
  **Limites e cuidados que o usuário tem de saber**: (a) **o arquivo novo do Consulta Cliente (146 mil linhas, 12 cidades, 21
  colunas) traz a Sub-Categoria como código numérico** e não como texto (as cargas antigas, só de Rio Bonito, 49 colunas, trazem
  o texto "CAD UNICO", "SOCIAL"…); o painel fica com o arquivo modificado por último de cada matrícula, então **soltar esse
  arquivo na pasta como está quebraria a detecção de Social**; a regra desta entrega funciona com o que a pasta já tem (o
  Consulta de Rio Bonito), e usar o arquivo das 12 cidades pede antes traduzir a Sub-Categoria; (b) a margem de 90 dias é
  escolha minha (conservadora, para não esconder venda que fatura) e **o usuário pode mudá-la**; (c) **não apurado com a pasta
  real do usuário** (só as planilhas de set/26 e o Consulta de 27/10): em out/26 ele ainda não mandou o Excel das faturáveis
  para a simulação. Dado que muda de uma extração para outra (corte que tira o medidor, troca de HD que muda a data) pode
  mover a matrícula entre Troca de titularidade e Backlog.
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
  VCG o card tem 6 Faturadas e a linha 5, porque a 109900038 (implantada em 02/10) só tem cobrança
  de ANTES de out/26 (R$ 1.471,68, nenhuma em out/26) e a 109900037 tem uma cobrança antiga
  (R$ 1.471,68) além da de out/26 (R$ 1.488,26): 2 × 1.471,68 = os R$ 8.830,08 que separam os
  R$ 29.166,54 do card dos R$ 20.336,46 da linha. A regra do card (cobrança até o mês, "não pegue mês
  posterior") conta a cobrança anterior de propósito. **Não dá para igualar o número sem mudar
  números validados**: em set/26 o valor das Faturadas do card (≈ R$ 25.250 na VCG, sem a Social) não
  é o da cobrança do mês (R$ 74.347,20), e passar a linha para a base do card muda o total de set/26.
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
  com "15 · R$ 1.289,55 · 4 parcela(s)" na VCG de out/26: "Essas 15 são todas parcelas, certo?" e "Pode
  mudar a etiqueta para contar todas"): conta as **matrículas com cobrança de valor de parcela** (menor
  que R$ 600 desde 14/10/2026; antes, menos da metade da mediana da cobrança cheia), **tenham ou não a implantação localizada nos arquivos**. Essa etiqueta saiu da tela com a árvore do faturamento (a classificação Parcela × Implantação a substituiu). Antes só contava
  as sem implantação localizada (4), embora as 15 tivessem valor de parcela (R$ 1.289,55 ÷ 15 ≈ R$ 28,66,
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
  Aguardando faturamento em Serviços (**na VCG, só se o Consulta Cliente não mostrar a ligação
  Ativa e com titular válido**; veja "Serviço adicional liberado pelo Consulta Cliente").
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
    duplicada com o mesmo serviço é desconsiderada** (a 109900058, executada em 21/09
    e em 23/09, conta uma vez: 211 execuções, 210 matrículas em Serviços); a nota embaixo da mini árvore
    diz isso e quantas repetidas houve no período, só quando há repetida (`duplicateImplantationsNote`).
    O usuário chegou a pedir para contá-la duas vezes e cancelou: segue uma vez.
  - Status possíveis: Faturada, Não faturada — Social, Backlog, Com serviço
    adicional e Clientes sem cadastro.
  - **Backlog** = finalizada, não Social, com nome válido e sem faturamento.
    **Em Serviços inclui as com serviço adicional**; na VCG elas contam em
    Clientes sem cadastro (a árvore e os cards batem, a pedido do usuário), **menos a
    que o Consulta Cliente mostra Ativa e com titular válido, que é Backlog** (20/10/2026).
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
    matrícula 109900024: "Essa matricula é na categoria CadUnico ou seja (Social) e não deveria estar
    como backlog"). Com a O.S. em "Residencial" e o Consulta Cliente em `CAD UNICO` a matrícula é Social
    (verificado com o código real); no painel do usuário ela aparecia no Backlog, então o registro
    lido não trazia a sub-categoria da lista. Três ajustes, **sem mudar a regra de Social**:
    (1) `canonicalSubCategory`: a sub-categoria é comparada **sem os espaços** ("CadUnico",
    "Cad. Único", "BaixaRenda" valem como "CAD UNICO", "BAIXA RENDA"); a que não está na lista segue como
    veio. (2) A matrícula em **mais de um arquivo** do Consulta Cliente vale pelo **modificado por último**
    (como as atividades repetidas; no empate, a primeira linha, como era). (3) O cartão da "Revisão dos
    casos VCG sem faturamento" termina com **"Consulta Cliente: {sub-categoria | sem registro}"**, que
    mostra o que o painel leu. **Não apurado**: qual dos dois motivos atingiu a 109900024 (não tenho a
    pasta do usuário); em outubro, os 17 Social da exportação vinham todos da categoria Social da
    O.S., nenhum só do Consulta Cliente. Se o cartão ainda disser outra coisa que não `CAD UNICO`,
    o problema é o arquivo lido, não a regra.
  - **Bairro Legal conta como Social (08/12/2026)** (pedido do usuário, ao ver o Consulta Cliente de Itaboraí, com ~10 mil
    ligações em "BAIRRO LEGAL 14", "BAIRRO LEGAL 28", "BAIRRO LEGAL 5"…: **"Sim, Bairro Legal conta como Social"**): a lista
    `NON_BILLING_SUB_CATEGORIES` ganhou **"BAIRRO LEGAL"**, e `canonicalSubCategory` junta todas as variantes com número
    ("BAIRRO LEGAL 14", "BAIRROLEGAL5") em "BAIRRO LEGAL". Vale nas duas regiões e em todo lugar que já lia a lista (Social das
    Implantações, Social da Base Faturável). Sem novo `PARSER_VERSION` (a sub-categoria já era guardada inteira). Os textos do
    card Social e do critério do Excel das faturáveis passaram a citar o Bairro Legal.
  - **IBGE também é Social (29/12/2026)** (pedido do usuário: **"IBGE também é Social! Pode gravar"**, ao pedir "o painel não está
    lendo o que é cad unico e bairro legal como social"): "IBGE" entrou em `NON_BILLING_SUB_CATEGORIES`, com qualquer número ou
    complemento. A categoria da O.S. e do Cadastro (vendas, implantações e termos) passou a usar a mesma lista
    (`isSocialCategory`), não só a palavra "SOCIAL". **Pendente**: as 24 matrículas do print dele (Leste, VCG, dez/26, todas "Com
    serviço adicional", 109900003 a 109900075) têm o Status Social/Bairro Legal anotado por fora e o painel não as via como Social.
    O Social já vem antes do serviço adicional, então o mais provável é o registro delas não estar no Consulta Cliente lido (o da
    Leste veio cortado em 100.000 linhas, até a 101,8 milhões) ou vir num formato não reconhecido. **Não apurado**: falta o arquivo.
  - **Variantes e códigos da sub-categoria Social (08/12/2026)** (pedido do usuário, com as telas do sistema "Utilização
    (Sub-Categoria)" **272 "BAIRRO LEGAL - COMERCIAL"** e **607 "CAD UNICO"**: **"Revise! O que for cad unico também é social"**):
    `canonicalSubCategory` passou a aceitar a sub-categoria que **traz** uma das sociais com outra coisa junto ("CAD UNICO -
    COMERCIAL", "BAIRRO LEGAL - COMERCIAL", "BAIXA RENDA RESIDENCIAL", "TARIFA SOCIAL", "607 - CAD UNICO") e o **código do
    sistema sozinho** (`SOCIAL_SUB_CATEGORY_CODES`: **607 = CAD UNICO, 272 = BAIRRO LEGAL**; são os dois códigos que o usuário
    mostrou). Antes só valia o texto exato (ou "BAIRRO LEGAL" + número). **O Bairro Legal comercial conta como Social** (foi o
    que o usuário mostrou ao pedir a revisão). Não valem "BAIRRO LEGALIZADO", "SOCIALIZADO" nem outro código. PROJETOS segue só
    exato (a palavra é genérica demais). O registro guarda o nome da lista ("CAD UNICO", "BAIRRO LEGAL"), então o Excel e o cartão
    da revisão mostram esse nome. **Os outros códigos numéricos do Consulta Cliente de 12 cidades (o que traz a Sub-Categoria em
    código) continuam desconhecidos**: se o usuário mandar a tabela código → nome, os códigos sociais entram no mapa. Sem novo
    `PARSER_VERSION` (a sub-categoria já era guardada inteira).
  - **Excel do Backlog e de Clientes sem cadastro** (botões "Baixar Excel" dos dois cards): trazem
    **as mesmas implantações que o número do card conta**, escolhidas por `implantationSituationKey`
    (a conta de `countImplantationSituations`) e não pelo status guardado. Pedido do usuário,
    09/10/2026: "Aqui está dizendo que tem três no backlog de serviços mas, no arquivo só tem duas".
    Causa: o arquivo filtrava `status === "Backlog"` e o card conta também a **"Com serviço
    adicional" de Serviços** (a 109900070); na VCG o mesmo vale para o "Clientes sem cadastro" (as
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
- **Quem implanta pelo VCG**: só a equipe `RIOVCGEXTIN` (`isImplantationTeam`) na Lagos; na Leste, a `RIOVCGEXTLT`, a
  `RIOVCGVARTLT` e a `RIOVCGIAGLT` (03/12/2026).
  Outras equipes com nome de VCG não implantam e não contam em nenhuma frente.
- **Arquivo duplicado**: a mesma atividade em dois arquivos vale pelo modificado
  por último (`deduplicateActivities`).
- **Meta diária** = meta do mês da frente ÷ dias úteis do mês (segunda a
  sexta). Há uma linha por frente (Comercial/Serviços e VCG). A frente sem
  meta fica sem linha.
- **Cores das matrizes "por dia"** (painel; saíram dos PDFs em 15/10/2026; pedido do usuário, 06/10/2026, "menos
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
- **Produção por dia** (painel; **não está mais nos PDFs**, 15/10/2026): matriz com os dias nas colunas. Só
  entram datas com serviço executado. **Sábado e domingo ficam em vermelho —
  só os números e as letras da data, sem fundo — e não têm meta**; a meta só
  existe nos dias úteis (uma linha "Meta X/dia", com um ponto por dia útil). O
  "Total do dia" é uma linha de células cinza-claro, sem cor forte. No topo vai a meta do mês ÷ dias úteis = quanto cada dia
  útil precisa render. **Sem legenda de cores** (o usuário pediu para tirar).
- **PDF**, um bloco por serviço, nesta ordem (**sem o acompanhamento por dia e sem o "Cadastro e Venda VCG"**,
  que saíram dos dois PDFs a pedido do usuário em 15/10/2026; o "Cadastro e Venda VCG" tinha ido para cima de
  Termos no mesmo dia, "Coloque essa parte em cima dos termos nos pdf", e depois saiu):
  1. **Vendas**: Resultado (o "Modelo A": uma linha por frente e o Total, com
     Realizado, Meta, A Realizar e A Realizar %; com a meta de Outros canais, ele é uma linha comum do quadro)
  2. **Implantações**: Resultado + Faturamento (valor
     TOTAL faturado, não só o do mês) + Situação das implantações (Frente,
     Implantadas, Faturadas, **% Faturadas**, Social, % Social,
     Sem cadastro; as duas % são sobre o que foi implantado na frente)
  3. **Termos**: Resultado + Termos aplicados por
     frente de serviço + Faturamento (valor total faturado)

  O bloco "Oportunidades e plano de ação" **saiu do PDF** (a pedido). Ele segue
  na aba Insights do painel e no Excel.

  No PDF a palavra é **A Realizar**, nunca "Falta". O **faturamento** de
  Implantações e de Termos é um cartão em destaque (valor grande, na cor do
  bloco). Cada bloco fica num quadro com borda e cor própria e nunca é cortado
  entre duas páginas. Sem as matrizes por dia, o PDF 1 cabe em **uma** folha A4 (zoom 0,88 na impressão, veja
  acima) e o PDF 2 fica em 2 páginas (Vendas e Implantações na 1, Termos na 2).
  **Meça com dados reais**, não
  só com um exemplo curto (foi assim que uma versão anterior prometeu 2 páginas
  e saiu com 3).
