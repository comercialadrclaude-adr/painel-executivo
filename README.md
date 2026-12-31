# Painel Executivo Interior Lagos

Dashboard HTML integrado para Venda, Implantação, Faturamento, Termos e Produtividade VCG.

## Como atualizar

1. Abra o painel no Google Chrome ou Microsoft Edge.
2. Conecte a pasta uma vez na Central de links (veja abaixo). O painel acha nela a pasta **Painel Executivo Interior** ou **Dashboard Executivo Interior**.
3. No aviso do navegador, escolha **Permitir em todas as visitas**. A autorização fica gravada no navegador.
4. Abra o painel pelo link da Central: ele lê a pasta sozinho.
5. Nas próximas vezes, clique apenas em **Atualizar dashboard** — ou nem isso: com a pasta já autorizada, o painel se atualiza sozinho (veja "Atualização automática", logo abaixo).
6. Abra **Auditoria** e confirme quais bases foram reconhecidas.

Os arquivos são processados apenas no navegador. Nenhuma planilha é enviada ao servidor.

### Pasta conectada na Central de links

O painel não tem botão de conectar pasta. A pasta é conectada uma vez, na [Central de links](https://comercialadrclaude-adr.github.io/Central-Comercial/), e vale para todos os painéis do mesmo endereço (Chrome ou Edge).

- **Onde fica:** IndexedDB `aguas_central_pasta` (versão 1), loja `pasta`, chave `raiz`. Não mude esses nomes. A pasta que o painel guardava antes só é usada quando a Central não tem nenhuma.
- **Qual pasta é lida:** a subpasta com "Painel Executivo" ou "Dashboard Executivo" no nome. A busca olha só o nome das pastas, até 3 níveis abaixo da conectada, e ignora as que começam com ponto. Sem achar, lê a pasta toda.
- **Permissão:** com "Permitir em todas as visitas" a pasta abre sozinha. Sem isso, aparece o botão "Carregar a pasta", e o primeiro clique em qualquer lugar também carrega.
- **Data embaixo do nome:** a data de modificação do arquivo mais recente entre os carregados.
- **Pasta com nome novo:** o fechamento mensal guardado pelo nome antigo é copiado para o novo.
- **Código:** `lib/pasta-do-painel.js`, igual em todos os repositórios de painéis (`lib/pasta-central.ts` só dá os tipos). Ao mudar, copie para os outros.

### Atualização automática

Pedido do usuário (14/10/2026): quando alguém puser um arquivo novo na pasta ou mudar um existente, o painel de todos deve se atualizar sem clique. Com a pasta já autorizada no navegador (aparece **"Atualização automática ligada"** no cabeçalho):

- **O painel confere a pasta a cada minuto**, e na hora em que a aba ou a janela volta ao primeiro plano. Se um arquivo entrou, mudou ou saiu, ele espera cerca de 5 segundos, confere de novo (para não ler uma planilha que o OneDrive ainda está gravando) e então lê só o que mudou; o resto vem do cache.
- **Quando o painel descobre a mudança, ele avisa os outros** (o mesmo aviso de "alguém atualizou", sem dado de planilha). Os navegadores com o painel aberto conferem esse aviso a cada 20 segundos e, se a pasta deles também tem a novidade, **recarregam sozinhos**, sem clicar.
- **Cada computador lê a própria pasta.** A atualização só chega a quem já tem o arquivo novo no OneDrive: se o OneDrive de alguém ainda não sincronizou, o painel dessa pessoa pega a novidade sozinho assim que ele sincronizar (na conferência seguinte).
- **O que ainda pede um clique:** o Chrome e o Edge pedem a autorização da pasta de novo depois de fechar e reabrir o navegador. Enquanto isso não acontece, o painel mostra a faixa "Nova atualização disponível" e o botão **Atualizar dashboard** (um clique autoriza, e dali em diante volta a ser automático). Abas escondidas não conferem a pasta; ao voltar para a aba, a conferência roda na hora.
- A atualização automática espera quando o painel está lendo a pasta ou gerando PDF/Excel, para não trocar os dados no meio.

### Se o painel estiver lento ou travando

Pedido do usuário (08/12/2026): "O painel está travando muito, será que é preciso fazer uma limpeza?" e "Está travando até na troca de aba".

- **Não precisa limpar nada, e não apague os dados do site no navegador.** O fechamento de cada mês das implantações fica guardado ali (os números de um mês encerrado podem mudar se ele for apagado), e sem a cópia guardada a pasta inteira é lida de novo, o que demora muito mais.
- **O que travava era a abertura do painel, não a troca de aba.** Medido com os dados da Leste de jan a nov/26: trocar de aba leva 0,2 a 0,5 s, mas abrir pela cópia guardada deixava a tela parada por blocos de 12 a 17 segundos (38 s até ficar pronto); um clique numa aba nesse meio-tempo só respondia depois. Quase metade desse tempo era uma única conta repetida milhões de vezes: padronizar textos (nomes de coluna, cidades, situações) sem acento e sem símbolo.
- **Desde 08/12/2026 o painel guarda o resultado dessa padronização** e não a refaz para o mesmo texto. Nenhum número muda. Medido: abrir pela cópia **38 s → 12,8 s**; maior trava **17 s → 6,4 s**; ler a pasta inteira, de 123 s para 83 s de tela parada. No seu computador os tempos são outros, mas a proporção do ganho é parecida.
- **Quando é normal demorar mais:** na primeira abertura depois de uma atualização que muda a forma de ler as planilhas (a pasta inteira é relida uma vez), e quando entra um arquivo novo na pasta (ele é lido uma vez; depois vem da cópia).
- **Leitura mais rápida (31/12/2026)**, pedido do usuário: "otimizar o máximo possível o carregamento dos arquivos". Nenhum número muda: as linhas lidas foram comparadas uma a uma com as da leitura antiga.
  - As colunas que o painel já descartava (o export de Atividades tem ~179 e ele usa umas 60) saem do arquivo **antes** de a planilha ser aberta (`lib/planilha-enxuta.ts`).
  - A leitura roda **em segundo plano** (`worker/leitor.ts`, publicado como `leitor.worker.js`), em até 3 arquivos ao mesmo tempo, conforme o processador. A tela não trava. Se o leitor não abrir, a página lê como antes.
  - A **Leste aproveita** o que o Interior já leu nas pastas Faturamento, Atendimento e Termos, e vice-versa.
  - Medido com uma pasta sintética, com 1 leitor: Interior **47 s → 18 s**, Leste **31 s → 6 s**, tela parada **47 s → 3 s**.
- **Confira a pasta:** arquivos muito grandes, como o "Atividades-INT-LESTE_Não agendado" (151 MB) ou o "Anual Field Leste" (303 MB), não devem ficar nela.

### Trocar a matrícula provisória pela real

Pedido do usuário (21/10/2026). A venda de ligação nova nasce com uma matrícula provisória de 11 dígitos (926…) e só vira matrícula real (9 dígitos, começando em 1) depois da tratativa; o número provisório não fica guardado em nenhum arquivo. Em vez de corrigir a planilha do Forms **e** a do Field todos os dias, a aba **Cadastro - VCG** tem o painel **"Trocar a matrícula provisória pela real"** (logo abaixo dos cards do topo, antes de "Produtividade e efetividade por equipe"; o painel "Matrículas provisórias de venda" segue na aba Vendas e Implantação):

- Ele lista cada 926 das vendas VCG do Forms (resposta Faturável) e do Field (O.S. 313001 finalizada), uma vez só, com a fonte (Forms, Field ou as duas), a data, a equipe e a cidade, e um campo para a matrícula real. Só aceita 9 dígitos começando em 1 e avisa quando a matrícula já pertence a outra venda (as duas contam como uma só).
- A troca é aplicada **nas linhas do Forms e do Field antes de qualquer conta**: vale em todas as abas, nos PDFs, no texto do resumo e nos Excel. Forms e Field viram uma venda só, o Consulta Cliente passa a achar a matrícula e a venda deixa de ser "provisória". O Excel das faturáveis traz a coluna "Matrícula original (provisória)".
- **A troca é compartilhada**: o par "926… → matrícula real" (só os dois números, quem trocou e quando) fica no servidor (`/api/matriculas-editadas`, no mesmo Durable Object do aviso de atualização) e todo painel o confere a cada 30 segundos. Nenhuma linha de planilha nem nome de cliente vai ao servidor. Sem servidor, a troca vale no navegador e é reenviada sozinha.
- Os **arquivos do OneDrive não mudam**: quem lê a planilha fora do painel (Power BI, por exemplo) continua vendo 926. Se a planilha for corrigida depois, a troca deixa de ser necessária e aparece como "sem uso", para remover.

Depois da leitura, o painel seleciona automaticamente o mês mais recente encontrado na base de atividades. Isso vale tanto na primeira leitura quanto sempre que **Atualizar dashboard** encontrar um mês mais novo do que qualquer um já carregado antes — mesmo que algum filtro já tenha sido alterado na sessão. Para consultar outro período, escolha-o no filtro de mês; **Todos os meses** consolida todo o histórico carregado.

Para termos, mantenha duas subpastas dentro de `Dashboard Executivo Interior`:

```text
Dashboard Executivo Interior/
├── Faturamento Termos/  # data de negociação e valor
└── Status Termos/       # situação e data de notificação
```

O Consulta Cliente pode ficar em qualquer subpasta da pasta conectada — o
reconhecimento é pelas colunas, não pelo caminho. O que ele precisa é estar
**dentro** da pasta que você autorizou; um arquivo fora dela não é lido.

Ele ajuda a classificar as matrículas faturáveis do VCG em situações, nesta ordem de
precedência (a primeira que vale é a da matrícula):

```text
Social  >  Faturada  >  Provisória de venda  >  Sem base de consulta  >  Ligação provisória  >  Faturável
```

- **Social**: a **mesma regra das Implantações** — sub-categoria SOCIAL, CAD UNICO,
  PROJETOS ou BAIXA RENDA no Consulta Cliente, ou categoria Social da O.S. ou do
  Cadastro (`socialConnectionSet`). A isenção não depende de tratativa, e a matrícula
  Social que já tem cobrança conta só como Social, não em Faturadas. (Pedido do usuário,
  05/10/2026, para a venda e a implantação dizerem a mesma coisa.) O card abre o Social
  em onde ele está: implantadas no período e Social nas Implantações, implantadas mas
  não Social lá, e fora das implantações do período. O Social do card (das 60 faturáveis)
  e o das Implantações (das implantações do período) medem universos diferentes e não
  precisam ser iguais; o resto não vai para o Backlog.
- **Provisória de venda**: a matrícula ainda não é real (não tem 9 dígitos
  começando em 1). Vem da venda de ligação nova e só vira matrícula de verdade
  depois da tratativa.
- **Sem base de consulta**: a cidade daquela matrícula não está no arquivo. O
  painel não classifica o que não pode consultar.
- **Ligação provisória**: matrícula real com a ligação ainda provisória — não
  dá para saber se vai faturar antes de tratar.

As situações são exclusivas e somam o total apurado no Forms + Field.

**Nos cards de Base Faturável** (aba Vendas e Implantação e aba Cadastro - VCG)
o detalhe tem três linhas, que somam o número grande: **Faturadas**, **Social**
(a regra das Implantações) e **Backlog**. O PDF traz as mesmas
três caixinhas (o texto do resumo não: é curto, 09/10/2026). Os cards não trazem frases explicando o Social nem a Venda × Tratativa
cadastral (o usuário mandou tirar, 07/10/2026).

**O Backlog se abre em três etapas**, logo abaixo do número, e as três o somam. Cada
matrícula do Backlog é lida com as O.S. de **Ligação de Água de todos os meses lidos** (a
implantação de uma venda de setembro pode ser de outubro) e com o Consulta Cliente:

- **Pendente de Implantação**: não houve implantação (Ligação de Água finalizada; ou, só
  para a matrícula da venda faturável, **Instalação de HD executada**: pedido do usuário,
  20/10/2026, a substituição de HD não vale e a aba Implantações não conta a Instalação de
  HD; ou **as colunas "Instalado em" e "N° do Medidor" do Consulta Cliente preenchidas**: pedido do usuário,
  23/10/2026, com a 109900030, "teve implantação em 2023", e a 109900025, "teve Instalação
  de HD", corrigido em 31/12/2026: **a data sozinha, sem o número do hidrômetro, não prova
  instalação**). Ligação instalada é implantada, mesmo sem a O.S. nos arquivos lidos e mesmo que a
  instalação seja de antes do mês da venda; ela segue para Pendente de Tratativa ou
  Aguardando faturamento. O motivo diz a última O.S. de implantação que não terminou
  (paralisada, encerrada com ocorrência ou cancelada). **A ligação provisória no Consulta
  Cliente não prova implantação** e a matrícula provisória (926…) também cai aqui: a
  implantação sai com a matrícula definitiva. Sem nada disso, não há O.S. de Ligação de
  Água para a matrícula nos arquivos lidos. O Excel das faturáveis traz a "Prova da
  implantação (Backlog)": O.S. de Ligação de Água finalizada, Instalação de HD executada ou
  Instalado em + N° do Medidor (Consulta Cliente).
- **Pendente de Tratativa**: houve implantação finalizada, mas **falta nome de cliente
  válido**, ou a ligação está **inativa/desativada** ou **provisória** no Consulta Cliente.
  Na VCG, a implantação com serviço adicional também (nas Implantações ela conta em Clientes
  sem cadastro), **a menos que o Consulta Cliente mostre a ligação Ativa e com titular válido:
  aí o serviço adicional não segura e ela é Backlog / Aguardando faturamento** (pedido do usuário,
  20/10/2026; vale na Base Faturável e nas Implantações da VCG, e não muda mês encerrado). A
  Instalação de HD executada, ou a ligação instalada segundo o Consulta Cliente, numa ligação
  ainda Inativa (ou sem titular válido) cai aqui. Fora do mês filtrado, a situação
  da implantação é calculada das O.S. da matrícula pela mesma regra das Implantações.
- **Aguardando faturamento**: tudo certo para faturar, só falta a cobrança. Em Serviços o
  serviço adicional continua aqui, como nas Implantações. Sem registro no Consulta Cliente
  nada prova que a ligação esteja inativa, então a matrícula com nome válido segue aqui.

Os dois cards têm a lista recolhida "Por que o Backlog ainda não faturou" (contagem por
motivo). No Excel das matrículas faturáveis, cada linha traz `Caixinha`, `Situação do
Backlog` (a etapa), `Implantação finalizada`, `Data da implantação finalizada`, `Situação
nas Implantações`, `Ligação instalada em (Consulta Cliente)`, `Motivo de ainda não ter
faturado` e `Categoria do motivo`, e o Resumo conta as etapas e os motivos. O PDF e o texto
não levam as etapas nem os motivos. A leitura de "Instalado em" subiu o `PARSER_VERSION`
para 20 e a do desdobro para 21: a pasta em cache é relida uma vez em cada subida.

**Troca de titularidade** (pedido do usuário, 27/10/2026). Quarta caixinha da Base Faturável, ao lado de
Faturadas, Social e Backlog: a venda de uma matrícula que **já tinha hidrômetro antes da O.S.** e cujo **nome
foi incluído ou modificado** quando se compara o que veio da rua (as O.S. de Atividades e a resposta "Lote não
cadastrado" do Forms) com o Consulta Cliente. **Não fatura**, porque a ligação já existia, então sai do Backlog.
Três provas juntas: (1) o Consulta Cliente traz o **N° do Medidor**; (2) "Instalado em" é mais de **90 dias**
antes do mês da venda (a folga evita tirar da cobrança a ligação nova instalada no fim do mês anterior); (3) o
nome mudou: **incluído** (a rua trouxe nome genérico ou "Lote não cadastrado" e o Consulta tem nome de verdade) ou
**modificado** (a rua trouxe uma pessoa e o Consulta, outra; o mesmo nome escrito de outro jeito não conta). A
precedência é Social > Faturada > Troca de titularidade > Provisória > Sem base > Faturável. Aparece no card
Base Faturável do Cadastro - VCG, na árvore das vendas (folha só quando existe), nas Conferências e no Excel das
faturáveis (colunas com a prova de cada matrícula); o texto do WhatsApp e o PDF 1 não a desenham. A leitura do
"N° do Medidor" subiu o `PARSER_VERSION` para 26. **Atenção**: o Consulta Cliente de 12 cidades traz a
Sub-Categoria como código numérico, e não como texto; não o coloque na pasta como está.

**Desdobro.** O desdobro se acha na coluna `Serviço adicionais resposta`: o usuário
explicou que ali "aparece alguma frase ou tipo de serviço", que se o campo está vazio não
houve desdobro e que "toda frase na coluna é desdobro". Então **não há palavra fixa**: a
coluna **preenchida** com qualquer frase ou serviço (inclusive "Pós Varredura" e
"Substituição de HD") é desdobro. A exceção é a resposta que traz algum código que o painel
já reconhece (os códigos de termo 110013/210013/310013, o 218003 e a equipe RIOVCGEXTIN): é a
de um termo ou de um serviço do VCG, não de desdobro. A palavra "desdobro" vale sempre.

A matrícula com desdobro em **qualquer O.S. dela** **conta como as outras**, nas vendas
faturáveis (a O.S. 313001 e a resposta Faturável do Forms) e nas implantações. Houve uma versão
que a tirava das faturáveis (a "Venda Faturável" caiu de 62 para 45); o usuário pediu em
07/10/2026 para voltar à contagem anterior ("volte para quando os faturáveis eram 62"), então
**o desdobro não tira mais nada**. Ele só é contado à parte: cartão "Faturáveis com desdobro" na
Auditoria e linha "Matrículas faturáveis com desdobro (já contadas)" no Resumo do Excel das
faturáveis (se a contagem fica em zero, a coluna não está vindo preenchida nos arquivos).
Na VCG, a implantação com a coluna preenchida segue como "Com serviço adicional" (Clientes
sem cadastro) e, no Backlog da faturável, cai em Pendente de Tratativa; em Serviços ela segue
em Aguardando faturamento. A leitura do desdobro subiu o `PARSER_VERSION` para 22. Na O.S. de implantação (Ligação de Água) a coluna preenchida conta como desdobro mesmo com só código de termo, como o 310013 (pedido de 08/10/2026, "Pode contar"); o código de termo continua não marcando a O.S. que não é de implantação.

**Venda × tratativa cadastral.** Os dois cards "Base Faturável" (antes "Venda Faturável"; aba Vendas e aba
Cadastro VCG) e o Excel das matrículas faturáveis separam o número grande em duas
partes que somam o total: **Venda** (a O.S. de venda VCG 313001 do Field ou a resposta
"Venda factível" do Forms) e **Tratativa cadastral** (a resposta "Lote não cadastrado
— novo cliente" do Forms, sem venda em nenhuma das duas fontes). No Excel, a coluna
`Tipo` da aba `Matriculas_Faturaveis` traz isso por matrícula. O Total de vendas
continua somando o número grande inteiro.

**Ligação "Potencial" não prova implantação (31/12/2026)** (o usuário informou como "Implantação Pendente" uma venda que o painel punha em Aguardando faturamento, com "Instalado em" e situação POTENCIAL no Consulta Cliente): em `backlogReason`, POTENCIAL vale como PROVISÓRIA — mesmo com data e hidrômetro, sem O.S. finalizada (Ligação de Água ou Instalação de HD) a matrícula fica em **Pendente de Implantação**. Só muda a etapa dentro do Backlog. Sem novo `PARSER_VERSION`.

**Backlog de faturáveis exige O.S. ou nome válido (31/12/2026)** (regra do usuário: **"não houve nenhuma ordem de serviço que trouxesse venda ou cadastro completo via vistoria cadastral ou verificação cadastral. Se não teve nenhum desses serviços e o nome não está válido, não pode estar como backlog de faturáveis"**): a resposta faturável do Forms ("Venda factível" ou "Lote não cadastrado — novo cliente") cuja matrícula não tem, em nenhum mês, O.S. finalizada de venda nem de vistoria ou verificação cadastral (302002, 202002, 202012), **e** está sem nome válido no Consulta Cliente, sai do Backlog, da Base Faturável e do Total de vendas, nas duas regiões. A implantação não substitui a O.S. **Faturadas e Social não mudam.** Sem registro no Consulta Cliente (926… ou fora da base carregada) continua contando. No ranking do Forms ela aparece como "Sem O.S. de venda ou cadastro" (`markUnprovenRegistrations`, lido por `formType`). As respostas que negam a venda ("Não faturável", "Venda não factível", "Infactível") contavam como faturáveis por engano e viraram "Não faturável". Sem novo `PARSER_VERSION`.

**Nenhum número fica solto.** Cada matrícula faturável, venda ou tratativa cadastral, cai
em exatamente uma caixinha: **Faturadas** (já tem cobrança de ligação de água no Serviço
Avulso ou no Faturamento Implantação), **Social** (a regra das Implantações) ou **Backlog**
(o que falta faturar, aberto em três etapas). Faturadas + Social + Backlog = o total
de cada tipo, e o card mostra cada tipo assim: "Faturadas 14 · Social 1 · Backlog 30".
No Excel, a coluna `Caixinha` traz isso por matrícula, junto com a prova da cobrança
(`Cobrança — referência`, `valor` e `origem`) e, quando existe, a cobrança de outro
serviço do Serviço Avulso (religação, corte...) que **não** é ligação de água e por isso
não faz a matrícula faturada. A aba Conferências confere que as caixinhas fecham com o
número grande. O card de Base Faturável olha a cobrança de qualquer referência, e o das
implantações só até o mês selecionado — por isso as Faturadas dos dois não são a mesma
conta (uma é venda, a outra é implantação).

**A ponte entre a Base Faturável e as Implantações da VCG** (pedido do usuário, 08/10/2026:
"os números devem conversar entre si"). Os dois lados medem universos diferentes (a venda vira
implantação, e a faturável de um mês pode ser implantada em outro), então **nenhum número
mudou**: cada lado ganhou a abertura do que o outro conta, e as partes somam o número do card
(a aba Conferências confere).
- **Faturadas da Base** (nos dois cards): implantadas no período e faturadas nas Implantações ·
  implantadas no período, mas não faturadas lá (a cobrança é de um mês posterior, que as
  Implantações não olham) · implantadas antes · implantadas depois · sem implantação finalizada
  (`lib/base-implantation-bridge.ts`, `BilledSplitNote`). O Excel das faturáveis traz a coluna
  `Faturada: onde está` e as linhas do Resumo.
- **Implantações da VCG** (cards Faturadas, Social, Backlog e Clientes sem cadastro): cada situação
  abre em "N na Base Faturável · M fora da Base", a Base do mês (`BaseBridgeNote`). A conta é a
  mesma dos cards (`countImplantationSituations`), então dentro + fora = o card.
- **Clientes sem cadastro da VCG** abrem pela origem da O.S., cada matrícula numa origem só:
  **Com conta mensal já emitida** (o XML de "Dados dos Débitos" tem NOTA FISCAL MENSAL: a matrícula
  já foi faturada antes, mesmo sem titular válido; mostra valor e a referência mais antiga) →
  **Projeto VCG, aguardando tratativa** (a "Observação" da O.S. começa com "FAVOR EXECUTAR
  IMPLANTAÇÃO - CLIENTE ACEITA") → **Outras origens**. As duas marcas nascem em `normalizedRow`
  (`PARSER_VERSION` 23: a pasta é relida uma vez). Os Excel de situação das implantações trazem
  `Na Base Faturável?`, `Origem da O.S.`, `Sem cadastro: origem` e as notas mensais.
- A coluna **Nome válido** dos Excel de implantações passou a dizer o que a coluna `Cliente` mostra:
  "Sim" também quando o nome de verdade vem do Consulta Cliente. A situação não mudou.
- O painel **"Faturamento dos termos"** (aba Termos) também é uma árvore, no mesmo desenho da do
  faturamento das implantações: "Aplicados no período e já faturados" (2 · R$ 21.430,92 → mesmo mês 2,
  outro mês 0) e "Faturamento ocorrido no período" (48 · R$ 169.792,17 → aplicados no próprio mês 2 · R$
  21.430,92 e em meses anteriores 46 · R$ 148.361,25). Os números são os dos cards que as árvores
  substituíram; a aba Conferências confere que as partes somam o total (em quantidade e em valor).
  No topo do painel há o card **"Total faturado de termos"** (pedido do usuário, 14/10/2026: "Coloque
  um card total faturado juntando tudo. Os do mês e os de outros meses."): o valor total faturado no
  período em destaque (R$ 626.010,84), os termos faturados (74) e, embaixo, os aplicados no próprio mês
  (6 · R$ 34.877,22) e os aplicados em meses anteriores (68 · R$ 591.133,62), que somam o total. É o
  mesmo total do card "Termos faturados no mês" do Resumo e do PDF; não soma a coorte "Aplicados no
  período e já faturados", que se sobrepõe a ele.
  A árvore **"Aplicados no período e já faturados" saiu da tela em 14/10/2026** (pedido do usuário:
  "pois já temos a informação na árvore de baixo"): ficam o card, a árvore "Faturamento ocorrido no
  período" e a linha "No ciclo 21 a 20"; a conta e a conferência continuam no modelo. A tabela "mês de
  aplicação × faturamento" passou a se chamar **"Mês de aplicação × mês de faturamento (21 a 20)"** (só
  o nome; os números seguem o ciclo do dia 21 ao dia 20).
- O **quadro** "Base Faturável × Implantações da VCG" saiu da tela em 09/10/2026 (pedido do usuário); a
  conta segue no modelo e na aba Conferências. O faturado de Serviços e da VCG aparece numa **árvore
  do faturamento** por frente (total do período → neste mês e meses anteriores, cada um com o valor), e
  Faturadas, Social, Backlog e Sem cadastro ficam numa **mini árvore das implantações** no topo da aba
  (IMPLANTAÇÕES TOTAL → Serviços e VCG → as quatro folhas). O cabeçalho mostra a data e a hora da
  última atualização, e "Vendas por dia" chama a segunda linha de VCG.

## Bases reconhecidas pelas colunas

- **Atividades**: Tipo de Atividade, Status da Atividade e Recurso.
- **Forms VCG**: Atualização realizada e Hora de conclusão.
- **Faturamento Implantação**: Tipo de Solicitação, Ocorrência Encerramento e Nº Ligação.
- **Faturamento Termos**: Nº O.S/NUMERO_OS, Data Negociação e Total; a pasta define esta função.
- **Status Termos**: Nº O.S/NUMERO_OS, Situação e Data Notificação; a pasta define esta função.
- **Atendimento**: Descrição do Serviço, Localidade e Usuário emitiu O.S.
- **Cadastro**: NUM_LIGACAO e CIDADE.
- **Consulta Cliente**: N° da Ligação, Situação da Ligação e Sub-Categoria; é a
  fotografia da base comercial e responde, por matrícula, se a ligação fatura
  (sub-categoria) e se já foi tratada (situação da ligação).

O nome do arquivo pode mudar. A estrutura das colunas é a referência principal.

A linha do cabeçalho de cada aba é detectada automaticamente (até 30 linhas
de deslocamento), usando só uma amostra da planilha para isso — a leitura
completa da aba acontece uma única vez, depois que a linha certa já foi
encontrada. Isso evita reprocessar arquivos com dezenas de milhares de
linhas repetidas vezes e ficar sem memória no navegador ao acumular vários
meses na pasta.

Ao processar uma pasta com muitos arquivos novos ou alterados (por exemplo,
depois de inserir vários meses anteriores de uma vez), o painel grava os
dados no armazenamento local do navegador em pequenos lotes — a cada 5
arquivos — em vez de acumular tudo em memória para gravar de uma só vez no
final. Isso reduz o pico de memória usado durante a atualização e, mais
importante, garante que cada arquivo já processado fique salvo
definitivamente assim que seu lote é gravado: se o navegador fechar a aba
por falta de memória no meio de uma importação muito grande, os arquivos
dos lotes já gravados **não** precisam ser reprocessados na tentativa
seguinte — só o que ainda não tinha sido salvo. Para bases muito grandes
(vários anos de histórico), importar em algumas etapas — por exemplo, um
grupo de meses por vez, clicando em **Atualizar dashboard** entre um grupo
e outro — é a forma mais confiável de carregar tudo sem esbarrar no limite
de memória da aba.

Ao abrir o painel numa aba nova com uma pasta já autorizada antes, ele lê o
cache salvo e, em seguida, confirma sozinho se algum arquivo mudou desde a
última vez — sem exigir clique em nada. Essa confirmação automática reusa
os dados já lidos do cache em vez de lê-los de novo do zero: reler tudo uma
segunda vez faria o navegador manter duas cópias de todo o histórico
salvo na memória ao mesmo tempo (a que já está na tela e a da própria
conferência), o que pesava mais quanto mais meses já estivessem
acumulados no cache — justamente o cenário de quem já usa o painel há
algum tempo e só volta a abrir a aba no dia seguinte.

Além disso, essa mesma conferência automática só redesenha o painel se
algo realmente mudou (arquivo novo, alterado ou removido). Sem essa
checagem, o painel recalcularia do zero — duas vezes seguidas, uma pela
tela que já estava aberta e outra pela própria conferência — todos os
cruzamentos pesados que ficam prontos uma única vez por carregamento
(`prepared`, em `app/dashboard-client.tsx`), mesmo quando nada mudou desde
a última vez.

Cada linha lida de uma planilha só é guardada na memória do navegador (e no
cache local) com as colunas que o painel realmente usa em algum cálculo,
indicador ou regra de classificação — não com uma cópia completa de todas
as colunas da planilha de origem. Manter todas as colunas originais de
todas as linhas de vários meses de histórico ao mesmo tempo era a maior
causa restante de falta de memória num carregamento grande; descartar as
colunas não usadas reduz bastante o espaço ocupado por cada linha sem
mudar nenhuma conta. O efeito visível dessa escolha é só na função
**Exportar Excel**: os arquivos exportados (Atividades, Forms_VCG,
Faturamento, Termos etc.) agora trazem apenas as colunas que o painel usa,
em vez de reproduzir cópia integral de todas as colunas da planilha
original. Se uma coluna nova passar a ser necessária em algum cálculo
futuro, ela precisa ser adicionada à lista de colunas mantidas
(`NORMALIZED_ROW_KEEP_KEYS`, em `app/dashboard-client.tsx`) — um teste
automatizado (`tests/normalized-row-columns.test.mjs`) falha caso essa
lista fique desatualizada em relação ao que o código realmente lê.

Algumas planilhas que passam pelo Excel guardam um **intervalo declarado
muito maior do que os dados reais** (o famoso `A1:XFD1048576`, deixado quando
alguém seleciona colunas ou linhas inteiras e salva). O arquivo no disco quase
não cresce, mas qualquer leitor que confie nesse intervalo passa a percorrer
mais de um milhão de linhas por dezesseis mil colunas de nada. Medido aqui:
um arquivo de 193 KB, com apenas 5.000 linhas de verdade, levava mais de dez
minutos para ser lido; com o intervalo real deduzido das próprias células do
arquivo, passou a levar **0,4 segundo**. Por isso o painel ignora o intervalo
declarado e usa como limite a última célula que realmente existe — o ajuste só
encolhe o intervalo, nunca o estende, então nenhuma linha ou coluna com dado
se perde.

A pasta **Atendimento** costuma ser, de longe, a mais pesada em bytes
dentro de "Dashboard Executivo Interior" — ela cobre todo tipo de contato do
call center para a região inteira, embora o painel só use uma fatia bem
pequena dela (implantações feitas por esse canal secundário, já filtradas
pelo mesmo critério que a aba Vendas e Implantação mostra em "Outros
canais"). Por isso, as linhas de Atendimento que não se encaixam nesse
critério são descartadas já na leitura do arquivo, não só depois — a
planilha inteira nunca fica guardada em memória ou no cache. A contagem de
linhas exibida na Auditoria continua mostrando o total real do arquivo;
só o que fica guardado depois de lido é que é reduzido.

### Termos: o código vem em colunas diferentes conforme o mês

O que marca uma atividade como termo aplicado é o código do serviço
adicional (110013/210013 para Serviços, 310013 para VCG). Esse código **não
vem sempre na mesma coluna**: dependendo de quando a atividade foi
exportada, ele aparece em `Serviço adicionais resposta`, em `Resposta
Adicional Posterior JSON` ou em `Body Adicional Executado`.

Conferido linha a linha contra uma base fechada de 2026 (2.459 termos):
janeiro a junho traziam o código **só** na coluna JSON, julho **só** na
Body, e agosto/setembro em ambas. Lendo apenas a primeira coluna, o painel
encontrava 2.395 termos — 64 a menos, com janeiro fechando 270 em vez de
295. Lendo as três, chega a 2.455; os 4 restantes são 2 atividades
"Paralisada" (fora da regra de executadas, de propósito) e 2 sem código
nenhum.

Duas dessas colunas são blobs inteiros de JSON ou XML com o histórico da
atividade. Guardá-las por completo em cada linha custaria mais memória que
todo o resto da base junta, então só os marcadores que as regras realmente
leem ficam retidos (`TERM_SERVICE_MARKERS`, em `app/dashboard-client.tsx`);
o resto do conteúdo não entra na memória nem no cache.

Na leitura atual, uma resposta explícita preenchida decide quais serviços
adicionais foram aplicados. JSON/Body continuam disponíveis como fallback
quando essa resposta está vazia, preservando os formatos históricos acima.
Uma resposta contendo apenas outros serviços (por exemplo, 107002 ou 123001)
não pode virar termo por encontrar um código no histórico. Os marcadores
numéricos precisam ser códigos completos, nunca trechos de IDs maiores.
O cache v13 preserva a diferença entre resposta vazia e resposta sem termo;
arquivos do cache anterior são relidos. O código da atividade principal não
substitui o código do serviço adicional. A referência histórica validada
continua preenchendo respostas ausentes, mas não sobrepõe uma resposta
explícita contendo somente outros serviços.

### Árvore dos termos

Na aba Termos, no lugar dos três cards "Termos aplicados", "Serviços" e "VCG" (pedido do usuário,
14/10/2026) e no mesmo desenho da árvore das implantações: **TERMOS APLICADOS**
(os Termos aplicados no período) → **Serviços** e **VCG** (a frente pela equipe que aplicou)
→ a situação de cada termo: **Faturado**, **Aguardando no prazo**, **Aguardando vencido**,
**Sem Status**, **Cancelado** e **Isento**. Cada termo aparece em uma só situação, na mesma
ordem da aba Termos (Faturado, depois Cancelado, depois Isento, depois o prazo), e a árvore
só reúne as mesmas listas dos cards de lá, então bate com eles. Cada número tem um "+" que
abre a contagem por cidade (termo sem cidade entra como "Sem cidade"). A aba Conferências
confere a árvore contra os Termos aplicados.

### Árvore das vendas (aba Vendas e Implantação)

Pedido do usuário (14/10/2026): "Transforme esses cartões em árvore". Os quatro cards da aba
(Total de vendas, Venda comercial, Base Faturável e Venda Outros Canais) viraram **TOTAL DE
VENDAS** → **Venda comercial** e **Base Faturável** → **Faturadas**, **Social** e **Backlog**
(com as três etapas do Backlog embaixo: Pendente de Implantação, Pendente de Tratativa e
Aguardando faturamento). A **Venda Outros Canais** ficava à parte, "fora do total" (desde 21/10/2026 soma no total, veja "Outros canais nos totais do painel"). É só o que os
cards já mostravam, nos mesmos números: Comercial + Base Faturável = Total, Faturadas + Social +
Backlog = Base Faturável e as etapas somam o Backlog (a árvore avisa se não fechar e a aba
Conferências tem a linha "Árvore das vendas"). Os detalhes da Base Faturável (onde estão as Social
e as Faturadas, Venda × Tratativa cadastral e "Por que o Backlog ainda não faturou") seguem logo
abaixo da árvore. O card Base Faturável da aba Cadastro - VCG continua card.

Cada número da árvore, **menos o da Base Faturável** (e o das caixinhas dela), tem um "+" que abre a
contagem por cidade (pedido do usuário, 14/10/2026: "Faturável não precisa pois sabemos que são
todas de Rio Bonito"): o Total de vendas, a Venda comercial e a Venda Outros Canais. As cidades do
Total são as do ranking de vendas por cidade (sem o corte do top 10), e a soma das cidades de cada
nó dá o número dele (a aba Conferências confere).

A árvore das vendas **da época de 05/10/2026** (a dos faturáveis, que cruzava a venda com a
implantação) continua retirada, a pedido do usuário, até ser estruturada da forma correta. O
motivo: a venda do Comercial sai com matrícula provisória (926…) e a implantação com a
definitiva, então não se cruzam; só a faturável, que vem do Forms/Field com a matrícula real,
cruza. A tentativa só das faturáveis está no PR #95 (fechado, não mesclado).

### Árvore das implantações (mini árvore da aba Vendas e Implantação)

A **aba Árvore saiu do painel** em 14/10/2026 (pedido do usuário: "pode retirar a aba árvore do
painel pois não é mais necessária"); a árvore das implantações ficou na aba Vendas e Implantação
e a dos termos na aba Termos.

Mostra, como no desenho que o time montou, **LNA** (as ligações de água
implantadas no período) → **Serviços** e **VCG** → a situação de cada matrícula:
Serviços tem Faturado, Social e Backlog; a VCG tem Faturado, Social, "Base
faturável (clientes com cadastro)" e Clientes sem cadastro. Só nomes e números.

- **Social é só Social.** A matrícula Social conta só na folha Social, tenha
  faturado ou não; o Faturado é quem faturou e não é Social. Não existe "Social
  faturado" na árvore (nem em nenhuma outra tela: foi retirado a pedido, "por
  enquanto").
- **"Com serviço adicional" não aparece.** A contagem do painel inteiro já o põe
  no **Backlog** em Serviços (10 + 2 = 12 em set/26) e em **Clientes sem
  cadastro** na VCG (83 + 6 = 89), então a árvore bate com os cards da aba
  Implantações e a soma das folhas fecha com a frente.
- **Cada número tem um "+"** (o LNA, as duas frentes e todas as folhas) que abre,
  no lugar, a contagem daquele número **por cidade**, da maior para a menor; o "−"
  fecha. A soma das cidades dá o número do nó, e a aba confere isso sozinha. As
  cidades saem dos mesmos registros e da mesma contagem das folhas
  (`countImplantationSituations`).

Os números respondem aos mesmos filtros (mês, cidade, frente, dia) e a aba confere
sozinha se as situações somam cada frente, as frentes somam o LNA e as cidades
somam cada número (`lib/implantation-tree.ts`). Como a contagem é por **matrícula distinta**, a matrícula duplicada com o mesmo serviço é desconsiderada (a nota embaixo da mini árvore traz as repetidas do período, quando há, por exemplo "Serviços 211 execuções → 210 matrículas") e uma
matrícula executada duas vezes (por exemplo, 21/09 e 23/09 com o mesmo protocolo)
conta uma vez só.

### Meses encerrados e a coorte congelada

Um mês já encerrado guarda a coorte de implantações no navegador: um caso
fechado só pode sair do Backlog ou virar Faturada (ou Social, quando o dado atual
diz Social: um caso guardado como sem cadastro ou com serviço adicional vira Social,
o que não aumenta o Backlog), nunca voltar a aumentar o
Backlog daquele mês. Essa coorte guardada **substitui** o dado ao vivo na tela.

**Casos que chegam depois do fechamento entram na coorte.** Quando o arquivo de
um dia foi exportado pela metade, o mês fechou e o arquivo completo só chegou
depois, a coorte guardada ficava sem esses casos para sempre (setembro/26 ficou
com 1 implantação em 30/09 contra 12 do arquivo completo). Agora, a cada carga,
`mergeClosedImplantationSnapshot` acrescenta à coorte os casos do dado atual que
ela ainda não tinha, e tira os de equipes que não implantam (ver abaixo). Os
casos que já estavam continuam só saindo do Backlog.

**A mesma atividade em dois arquivos vale pelo arquivo modificado por último**
(`deduplicateActivities`, como já era com formulários e Status Termos). Antes
valia a ordem em que o sistema de arquivos listava a pasta, e a cópia parcial de
um dia podia vencer a completa que a substituiu.

Por isso, uma captura vazia nunca é gravada nem considerada válida. Um
snapshot sem nenhum registro não congela coorte alguma — só esconderia o mês
inteiro, já que a partir dele o painel para de olhar o dado ao vivo e a
mesclagem nunca acrescenta registro que apareça depois. Isso acontecia quando
a captura rodava antes da base daquele mês estar carregada (uma leitura
interrompida no meio, por exemplo), e o mês ficava zerado para sempre. Agora
esse caso é tratado como "ainda não capturado": o dado real volta a aparecer
e a coorte é gravada quando houver o que congelar.

### Termos: faturamento do mês × mês de aplicação

O faturamento de um termo costuma cair depois do mês em que ele foi
aplicado. Por isso a aba Termos separa, dentro do que foi faturado no
período, quanto veio de termos aplicados no próprio mês e quanto veio de
meses anteriores (com o valor correspondente).

Pela mesma razão, dois indicadores parecidos não batem — e não deveriam:

- **Aplicados neste mês e já faturados**: aplicados no mês, faturados em
  qualquer momento, inclusive depois.
- **Aplicados e faturados neste mês**: exige que aplicação e negociação
  caiam no mesmo mês.

A diferença entre os dois é exibida decomposta na própria tela: quantos
foram faturados em outro mês e quantos estão marcados como faturados sem
data de negociação registrada.

A matriz "Mês de aplicação × mês de faturamento" agrupa cada caso pela
**Data de aplicação** (a data do próprio export de Atividades); só cai para
a Data de Notificação (Status Termos) quando a aplicação está faltando.
Já foi o contrário, e o mês só batia com a tabela dinâmica que o usuário
monta na própria planilha de referência (que usa a data de aplicação bruta)
quando, por coincidência, nenhuma O.S. do mês tinha notificação registrada
em data diferente da aplicação — conferido diretamente contra o Excel
exportado pelo painel: invertendo a prioridade, fevereiro, março, maio e
setembro passam a fechar exatos contra essa tabela dinâmica.

O que sobra depois disso — o painel encontrando mais casos do que a
planilha de referência do usuário lista para o mesmo período — não é erro
de eixo nem duplicidade (conferido O.S. a O.S.: nenhuma aparece com origem
"Ao vivo" e "Referência" ao mesmo tempo no Excel exportado). São O.S. que
os arquivos diários de Atividades reconhecem pela regra já validada
(status executado + código do termo) mas que não estão na planilha de
referência — possivelmente porque ela foi gerada com um corte mais antigo,
ou pela própria regra de extração do usuário não cobrir todos os casos. O
painel não descarta essas O.S. só para bater com um total externo; elas
ficam com origem "Ao vivo" no Excel exportado para o usuário conferir contra
o sistema de origem.

### Uma aba fantasma não pode derrubar o arquivo inteiro

O SheetJS às vezes lista o nome de uma aba em `SheetNames` sem
materializá-la em `Sheets` — uma aba de gráfico, uma dialog sheet, uma
particularidade de `.xls` antigo. Ler `sheet["!ref"]` nesse caso lançava
`Cannot read properties of undefined (reading '!ref')` sem tratamento
dentro do laço de abas, o que abortava a leitura do **arquivo inteiro**:
um export de Atendimento perdeu todas as suas ~360.000 linhas por causa de
uma segunda aba vazia ao lado da aba real com os dados. A leitura agora
ignora só essa aba (registrando um aviso na Auditoria) e continua lendo o
resto do arquivo normalmente.

### Termos: fonte histórica e fonte corrente

A aba Termos divide as fontes por período:

- de **jan/26 a ago/26**, usa exclusivamente o arquivo cujo nome começa com
  `Termos de Janeiro a Agosto`;
- de **set/26 em diante**, usa exclusivamente os demais exports de
  Atividades da pasta, aplicando as regras correntes de status e código.

Colocado em qualquer lugar dentro da pasta selecionada, o arquivo histórico:

- **não** entra em `store.activities` — só em `store.termReference`, para
  não inflar Venda, Implantação, SLA ou qualquer métrica de equipe com essas
  mesmas linhas contadas de novo;
- em `buildTermCases`, fornece todos os casos de jan/26 a ago/26; os exports
  correntes não acrescentam nem substituem casos nesse intervalo;
- cada caso que só existe por causa dela fica marcado (`fromReference`), e a
  contagem aparece tanto na aba Auditoria ("Histórico Jan–Ago") quanto
  como nota abaixo da matriz "Mês de aplicação × mês de faturamento" na aba
  Termos — para deixar claro que parte do total não vem dos arquivos
  mensais.

Setembro/2026 e os meses seguintes continuam vindo inteiramente dos arquivos
ao vivo, sem sobreposição com o histórico.

Dentro da planilha de referência, toda linha é aceita como termo — o
usuário já validou isso manualmente, então `buildTermCases` não reaplica a
regra de status/código dos exports diários (`appliedTermFront`, que segue
intocada, validada mês a mês contra dados reais) a essas linhas; só exige
que a cidade seja do Interior.

**A frente do termo (Serviços ou VCG) vem da equipe, não do código.** Vale para
as duas origens (arquivos ao vivo e planilha de referência) e para todos os
números: cards, produção por dia, metas, ranking, Excel, PDF e texto do
resumo. A equipe é o prefixo do `Recurso`, pela mesma tabela dos termos por
frente de serviço (`lib/service-fronts.ts`, função `termFrontForTeam`): as
equipes da frente **VCG Rio Bonito** (`RIOVCGEXTIN`, `RIOVCGVARTIN`) são VCG e
todas as outras — inclusive equipe sem prefixo cadastrado, que aparece como
"Não mapeada" na tabela — são Serviços. Assim o card VCG e a linha "VCG Rio
Bonito" da tabela são sempre o mesmo número. O código do serviço (`110013`,
`210013`, `310013`) só decide **se a linha é um termo**: um `310013` aplicado
por uma equipe de Fiscalização continua sendo um termo, mas é de Serviços.

Cada linha exportada para Excel na aba "Termos" carrega uma coluna
**Origem** (`Ao vivo` / `Referência`), então a mesma distinção que aparece
no painel também vai para a planilha baixada.

## Regras implementadas

### Escopo territorial fixo

Todos os indicadores, gráficos, tabelas e filtros consideram somente estas 12 cidades:

- Aperibé — zona 2;
- Cachoeiras de Macacu — zona 3;
- Cambuci — zona 4;
- Cantagalo — zona 5;
- Casimiro de Abreu — zona 6;
- Cordeiro — zona 7;
- Duas Barras — zona 8;
- Itaocara — zona 10;
- Miracema — zona 13;
- Rio Bonito — zona 14;
- S.Fco. do Itabapoana — zona 15;
- S.Sebastião do Alto — zona 17.

Registros de outras cidades são descartados antes dos cálculos. Quando uma base traz somente o número da zona na coluna Localidade, o painel converte esse código para a cidade correspondente antes de filtrar.

### Executado

- Finalizada.
- Encerrada com Ocorrência.

### Venda comercial

- Tipo: Venda Potenciais/Factíveis.
- Status: Finalizada.
- Exclui 114003 e 118048.
- Exclui equipe VCG (RIOVCGPOPIN, RIOVCGEXTIN ou RIOVCGVENIN), **exceto no código
  113001**, que entra como Venda comercial venha de qual equipe VCG vier. É por
  aqui que as vendas do RIOVCGPOPIN em S. Fco. do Itabapoana são contadas.
- Cálculo: quantidade de linhas, igual a `COUNTROWS(Interior)`.
- Antes da contagem, cópias repetidas da mesma atividade são removidas pela `Chave Atividade` ou pela combinação Data + Matrícula + Código + Recurso + Tipo + Status + Protocolo.
- Cada linha entra somente no `AnoMes` correspondente à sua Data. Agosto de 2026 deve apresentar 215 vendas comerciais na base de referência.

### Venda VCG (Faturável)

- Equipes **RIOVCGVENIN-001 a 004**, e só elas (a constante `VCG_TEAMS`).
- Status Finalizada.
- Código 313001.
- Cálculo: quantidade de linhas, igual a `COUNTROWS(Interior)`.

RIOVCGPOPIN e RIOVCGEXTIN têm o prefixo VCG mas não entram no faturável: a
régua é a equipe de vendas do VCG, não a sigla.

#### O vão entre as duas contagens, e por que ele fica

As duas regras acima não cobrem todas as linhas de equipe VCG. Uma venda de
equipe VCG que não seja 113001 (não vira comercial) e que não seja
VENIN + 313001 (não vira faturável) não é contada em lugar nenhum.

Na base de referência de 2026 isso são 18 linhas, todas Finalizadas:

| Equipe | Código | Cidade | Linhas |
|---|---|---|---|
| RIOVCGEXTIN-\* | 313001 | Rio Bonito | 14 |
| RIOVCGPOPIN-\* | 213001 | S. Fco. do Itabapoana | 4 |

**Isso é uma decisão, não um esquecimento** — foi revisto e mantido assim. Está
escrito aqui porque um vão que ninguém documentou vira, mais tarde, um número
que não fecha e que ninguém sabe explicar. `tests/vendas-fora-da-conta.test.mjs`
trava as duas regras: se alguém ampliar uma delas sem querer, o teste avisa.

Se um dia essas 18 forem para alguma conta, vale lembrar o efeito colateral:
as 4 do POPIN são de S. Fco. do Itabapoana, então levá-las para o faturável
faz o faturável passar a ter duas cidades — e a dedução automática de cidade
(ver "Ranking de vendas por cidade") se desliga sozinha, como projetado.

### Implantação

- Tipo de Atividade `Ligação de Água`.
- Status `Finalizada`.
- Matrícula preenchida.
- **Social conta só como Social**: a matrícula é Social (categoria da
  O.S./Cadastro ou Consulta Cliente: Social, Projetos, Cad Único, Baixa Renda) e
  vai para a contagem Social **mesmo quando já tem cobrança** lançada no Serviço
  Avulso (ou no Faturamento Implantação). As Faturadas são as que faturaram e não
  são Social (`countImplantationSituations`), e Faturadas + Social + Backlog +
  sem cadastro = implantadas. O registro dela segue
  "Faturada" e o valor dela continua no valor faturado e no ticket médio; só a
  contagem a trata como Social. Não há "Social faturado" separado (retirado a
  pedido, "por enquanto"); a coluna `Social` (Sim/Não) da aba
  `Situacao_Implantacoes` do Excel continua.
- Serviços e VCG são separados pela mesma regra de frente já usada no painel.
  **Pelo VCG, quem implanta é só a equipe `RIOVCGEXTIN`** (Rio Bonito). As outras
  equipes com nome de VCG (`RIOVCGPOPIN`, `RIOVCGVENIN`, `RIOVCGVARTIN`…) não
  implantam: uma Ligação de Água delas não conta como implantação, nem de VCG
  nem de Serviços (`isImplantationTeam`).
- Contagem distinta de Matrícula em cada mês e frente.
- Quando mais de um mês estiver selecionado, divide o realizado pela quantidade distinta de `AnoMes`.
- Média diária Serviços = implantação de Serviços dividida pelos dias distintos com atividade finalizada em Serviços.
- Média diária VCG = implantação VCG dividida pelos dias distintos com atividade finalizada em VCG.

### Outros canais

- **Não soma com as demais vendas.** No PDF, o quadro Resultado de Vendas traz a
  quantidade numa coluna à parte, separada por um traço ("Outros canais · fora do
  total"); o Total e a Meta continuam sendo só Comercial + Faturável.
- Conta linhas da base Atendimento com ocorrência `0-Executado` e número de ligação preenchido.
- Considera somente os dez serviços informados (os cinco de antes; o 117007, "3/4\" - TERRA", acrescentado em 15/10/2026 a pedido do usuário; e o 117071, 117099, 117090 e 117053, que a medida "Vendas Outros Canais" do Power BI do usuário já contava e o painel não, acrescentados em 17/10/2026), as 12 cidades e exclui Atendente A, Atendente B e Atendente C.
- A base Atendimento tem prioridade na identificação dos arquivos para não ser confundida com a base de Faturamento.
- O leitor procura a base Atendimento em todas as abas do arquivo e aceita os códigos 117002, 117007, 117081, 117076, 117045, 117006, 117071, 117099, 117090 e 117053 mesmo quando a descrição tiver diferenças de pontuação (inclusive o hífen sem espaços, "117071-IMPLANTAÇÃO…").
- Arquivos de Atendimento com centenas de milhares de linhas são adicionados sem expansão de argumentos, evitando o erro `Maximum call stack size exceeded`.
- **Pendentes (10/12/2026), só na Leste**: o pedido de Outros canais (mesmos serviços, cidades e Nº de ligação) que **não foi executado** aparece no cartão da Venda Outros Canais **da Leste**, sem somar em nenhum total: **Não programadas** ("não programada" no Nº da programação) e **Programadas, aguardando execução** (com o número da programação e sem ocorrência; só aparece quando existe). A **Exoc** (encerrada sem execução, com `OCORRENCIA_ENCERRAMENTO` preenchida) não é pendente e não aparece, e as `OBSERVAÇÕES TÉCNICAS` não são guardadas. O mês é o da `DATA DO PEDIDO`; o mesmo pedido em dois arquivos vale pelo mais novo e a matrícula vale pelo pedido mais recente (se ele foi executado ou é Exoc, não há pendência). A situação é a do arquivo: o pedido que só aparece num arquivo antigo fica como estava nele até um arquivo novo o trazer. No Interior os pendentes não aparecem (decisão do usuário, 10/12/2026: "Não vamos implementar agora").
- **Pendentes no PDF (10/12/2026), só na Leste**: no quadro de Vendas da folha da Leste, na linha do título "Resultado", uma linha discreta com os pendentes de Outros canais ("Pendentes de Outros canais 83 · 78 não programadas · 5 programadas — não entram na conta"). Só as contagens; o quadro e o Total não mudam, e sem pendente (o Interior) o PDF é o de antes.
- **Outros canais na Leste (10/12/2026)**: a Leste lê a pasta `Atendimento` da raiz (a mesma do Interior) e conta só as cidades dela. Lá, "tudo que não é venda do VCG" é Outros canais: o pedido VCG é o serviço 3xxxxx (317007, 317002…), fora da lista, e os dez serviços de ligação de água contam **emitidos por quem for** (a exclusão de Atendentes A, B e C, que lançam as vendas das equipes de campo do Interior, vale só no Interior). Os pedidos 117002 emitidos pelo Atendente D (que também emite os pedidos do VCG) contam em Outros canais, por decisão do usuário (10/12/2026).
- **Metas de Vendas zeradas na Leste (10/12/2026)**: no quadro de Vendas dos PDFs da Leste, Outros canais é uma linha logo abaixo do Faturável (VCG) e soma no Total (o mesmo Total da página inicial), e a meta que falta no `Metas_Leste.xlsx` aparece como 0, no PDF e na tabela de metas da página inicial. Implantações, Termos, a Lagos e o texto do WhatsApp não mudam.
- **O .xls do Atendimento que é texto** (o "Analítico - acomp. de solicitação" sai do sistema como texto separado por tabulação, em windows-1252, sem aspas) é lido por um leitor próprio (`tabSeparatedTextSheet`): o SheetJS lia a data "04/12/2026" como 12 de abril e o campo que começa com `"` engolia as linhas seguintes (no arquivo de 01 a 10/12/2026, 60.287 registros viravam 57.804). Só vale para o arquivo em texto com as colunas do Atendimento; as outras planilhas seguem pelo SheetJS.

### Como não perder uma melhoria

- `npm test` roda `next build` (que inclui o `tsc`) e depois os testes. O CI executa lint + `npm test` em toda PR e em todo push para `main`, então um erro de tipo ou um teste quebrado reprova antes de chegar à produção.
- `tests/melhorias-entregues.test.mjs` é o **inventário**: cada teste específico trava COMO uma melhoria funciona, e esse arquivo trava QUE ela existe. Ele falha nomeando o que sumiu e por que aquilo importava — inclusive quando o teste detalhado correspondente foi apagado junto.
- Ao acrescentar uma melhoria, acrescente uma linha no inventário. Ao remover uma de propósito, tire a linha no mesmo commit: a lista é o registro de quais decisões foram tomadas, e mexer nela precisa ser deliberado.
- O CI só protege de verdade se `main` exigir que ele passe. Em **Settings → Branches → Add branch ruleset**, para `main`: exigir pull request e marcar `build-and-test` como status obrigatório. Sem isso, um push direto entra sem passar pelos testes.
- Quando a tela parecer desatualizada, é cache do navegador, não perda de código: `Ctrl+Shift+R`. O `APP_BUILD` em `app/page.tsx` muda a cada publicação e força a limpeza do Cache API, mas não apaga os arquivos já carregados.

### Faturamento das implantações

- Usa exclusivamente a **Data de Encerramento** para separar os meses.
- Considera ocorrência `0-EXECUTADO` e os departamentos definidos na medida original.
- Conta somente solicitações de **IMPLANTAÇÃO DE LIGAÇÃO DE ÁGUA**.
- Exclui IMPLANTAÇÃO DE MATRÍCULA e qualquer IMPLANTAÇÃO DE LIGAÇÃO DE ESGOTO.
- O mês do faturamento é definido exclusivamente pela `Data de Encerramento`.
- Cruza o Nº Ligação com as matrículas finalizadas na mesma frente, mesmo quando a implantação ocorreu antes do mês do faturamento.
- A correspondência da frente no faturamento é: `IMPLANTAÇÃO DE LIGAÇÃO ÁGUA` = Serviços; `VEM COM A GENTE` = VCG.
- A frente de uma implantação, porém, vem da equipe que executou (`Recurso`), não do departamento do lançamento. Quando a matrícula tem uma única frente executora, o faturamento dela é creditado a essa frente mesmo que o departamento aponte para a outra — era o caso de implantações do VCG faturadas em `IMPLANTAÇÃO DE LIGAÇÃO ÁGUA`, que apareciam como Backlog do VCG com valor zero. Se as duas frentes implantaram a mesma matrícula, o casamento estrito por departamento é mantido para não duplicar o valor.
- No arquivo de Serviços Avulsos, cada linha física de `LIG. AGUA` é um lançamento faturado independente. Matrículas repetidas são contadas e seus valores são somados, inclusive quando matrícula e valor são idênticos.
- O card de faturamento mensal conta lançamentos com `Valor Parcela` maior que zero; não conta matrículas distintas.
- No cruzamento operacional das implantações finalizadas, a matrícula continua representando uma única implantação. Quando houver vários lançamentos para ela, todos os valores são somados sem multiplicar a implantação.
- Referência de agosto/2026: Serviços 97 faturadas, 73 não faturadas e R$ 418.720,32; VCG 11 faturadas, 11 não faturadas e R$ 42.007,68.
- O painel **Faturamento do período por mês de implantação** (aba Vendas e Implantação) abre o faturamento do período pela data da implantação de cada matrícula, com Serviços, VCG, matrículas, lançamentos e valor por mês. A cobrança sai pela referência de leitura, então um mês de faturamento mistura implantações do próprio mês com implantações anteriores faturadas só agora — sem essa separação, "faturadas" parece não bater com "implantadas". A mesma quebra vai para a aba `Faturamento_Por_Mes_Implantacao` do Excel.
- **A cobrança só conta até o mês selecionado.** A situação das implantações de um mês (Faturadas, Backlog…) olha a cobrança das referências **até** ele, sem as posteriores (`billingReferenceCounts`, `billingThrough`). Uma implantação de 30/09 cobrada só na referência de out/26 não é Faturada em set/26: ela volta ao Backlog em setembro, e aparece em outubro como "implantação de outros meses". Assim, em set/26 as Faturadas, o faturamento do período e as "implantações de outros meses" fecham (Serviços 117 Faturadas + 2 de outros meses = 119 faturados no período). Em "todos os meses" não há corte. A coorte guardada de um mês fechado também respeita o corte (`closedImplantationStatus` com `billedLater`): uma Faturada guardada por cobrança posterior volta à situação do mês. **O card de Venda faturável ainda olha a cobrança de qualquer referência.**
- **Como a tabela fecha com as Faturadas.** Abaixo da tabela, o painel mostra a conta de cada frente (`reconcileBilledWithPeriod`): "117 nesta tabela = 117 Faturadas", com "− N Social cobrada no mês (conta em Social)" quando a tabela conta uma Social que as Faturadas não contam, e "+ N com cobrança em referência posterior" quando há cobrança de outra base fora da tabela. Cada bloco de frente também traz o **total faturado no período** (o total da coluna da tabela) e de que ele é feito ("= 117 Faturadas + 2 de outros meses"; no VCG, "= 18 Faturadas + 1 Social (cobrada no mês) + 9 de outros meses").
- "Implantação não localizada" nesse painel são cobranças cuja matrícula não tem implantação nos arquivos carregados, normalmente de meses ainda não importados.
- O "Vem Com a Gente" (VCG, o projeto de varredura da Águas do Rio que leva saneamento básico à população do estado do Rio de Janeiro) cobra a implantação parcelada, em 48x, então uma linha do Serviço Avulso com uma fração do valor cheio é parcela dele. **A classificação é do usuário (14/10/2026): cobrança com valor menor que R$ 600 é Parcela; de R$ 600 para cima é Implantação** (`INSTALLMENT_CEILING` em `lib/billing-kind.ts`, o único lugar com o limite; antes era a metade da mediana das cobranças `LIG AGUA` carregadas). Cada matrícula cai numa classe só — Implantação se alguma cobrança dela é de R$ 600 ou mais, Parcela se todas ficam abaixo — e as duas classes somam as matrículas e o valor de cada parte. A classificação aparece na árvore do faturamento (embaixo do "Valor" de "Neste mês" e "Meses anteriores"), nas colunas Implantação e Parcela da tabela por mês de implantação, na coluna `Classificação` da aba `Situacao_Implantacoes` do Excel e na aba Conferências. Uma parcela cuja matrícula não tem implantação nos arquivos carregados é creditada ao VCG; uma cobrança **cheia** sem implantação continua sem frente, porque nada a distingue de uma implantação de Serviços ainda não importada. A frente de quem executou a implantação sempre tem prioridade sobre essa regra.
- A coluna `Serviço adicionais resposta` preenchida (por exemplo `VISTORIA DE IRREGULARIDADE - PÓS VARREDURA` ou `SUBSTITUIÇÃO DE HD (SEM CUSTO)`) marca a implantação como **Com serviço adicional** (o status guardado). Na contagem do painel ela não tem situação própria: em **Serviços conta no Backlog** e na **VCG conta em Clientes sem cadastro**, para os cards, o Excel, a árvore e a auditoria baterem (o Excel mostra quantas são, só como informação). Como a coluna é reduzida aos códigos de termo já na leitura, a marca `__SERVICO_ADICIONAL` nasce em `normalizedRow` (PARSER_VERSION 19).
- Uma implantação faturada **só por parcela** continua contando como faturada: ela está sendo cobrada, em 48x, e devolvê-la ao Backlog faria o VCG inteiro parecer não faturado de novo. O que ela não faz é passar por cobrança cheia — a contagem (`billedByInstallment`) e o valor (`installmentValue`) das parceladas aparecem destacados ao lado de Faturadas e do valor da frente, e a aba `Situacao_Implantacoes` do Excel ganha a coluna "Cobrança parcelada".
- (Histórico: antes da árvore do faturamento, os blocos Serviços e VCG de "Situação das implantações finalizadas" separavam o faturamento em duas linhas rotuladas; hoje a árvore mostra "Neste mês" e "Meses anteriores".) Os blocos separam o faturamento em duas partes: **Faturado · implantações de {mês}** (a coorte do período, mesma base dos contadores Faturadas/Social/Backlog/Sem cadastro) e **Faturado · implantações de outros meses** (matrículas · valor, com a contagem de parcelas quando houver). Em "todos os meses" os rótulos passam a comparar contra a referência de cada cobrança. A nota do painel repete que os quatro contadores são só a coorte do mês.
- Uma implantação de mês fechado que só é faturada depois **sai do Backlog daquele mês** e passa a contar como faturada nele: o valor volta para a coorte da implantação, não para a do mês da cobrança. Um caso já faturado nunca retorna ao Backlog (`closedImplantationStatus`).

### Adaptação de tela

- Cabeçalho, filtros, cartões, gráficos e botões reorganizam-se em celular, tablet, notebook e monitor amplo.
- Os cards de indicador usam colunas de `1fr` num grid, não flex com `grow`: todo card tem exatamente a largura da coluna, inclusive na última linha incompleta. Com flex, o card órfão esticava para preencher a faixa — em 1024px o quinto card do Resumo ficava com 992px ao lado de quatro de 239px, e em 768px o quarto card de Vendas ia a 736px contra 237px dos outros.
- Colunas por faixa: `dashboard-kpi-grid` vai de 1 a 4 colunas (640px, 960px, 1280px) e o atributo `data-cards` do JSX limita as colunas à quantidade real de cards, para que uma faixa de dois ou três ocupe a largura toda dividida entre eles em vez de deixar colunas vazias à direita; uma faixa de cinco ganha a quinta coluna em 1440px. `dashboard-kpi-grid-quad` vai de 1 a 4 colunas (640px, 1024px) e é usada nas duas faixas da aba Vendas e Implantação, de modo que os cards das duas tenham a mesma largura na mesma tela.
- No Resumo executivo, os três indicadores de produção (vendas, implantações, termos aplicados) ficam numa faixa e os dois valores faturados em outra, logo abaixo: cada faixa divide a largura inteira entre os seus cards.
- Os quatro indicadores de cada frente em "Percentual faturado por frente" ficam 2 em cima e 2 embaixo (`front-status-metrics` com duas colunas fixas). Com `auto-fit` cabiam três na primeira linha e um sozinho na segunda.
- O KpiCard "Total faturado de implantação" não carrega mais o detalhamento de implantações de outros meses: ele deixava a segunda faixa da aba 28% mais alta que a primeira, e a informação já aparece no painel de coorte por mês e na linha por frente.
- Venda e Implantação compartilham uma única aba, mas permanecem em seções visuais independentes, com cores, títulos e indicadores próprios.
- As médias diárias de Vendas, Implantação Serviços e Implantação VCG ficam em uma faixa compacta de apoio ao supervisor, fora dos cards principais.
- **Faturamento deste mês** representa o valor das implantações realizadas no período selecionado; **Total faturado no mês** inclui todos os lançamentos da referência, inclusive implantações abertas em outros meses.
- Na aba Vendas e Implantação, os painéis de implantação seguem esta ordem: situação das finalizadas, faturamento por mês de implantação, revisão dos casos VCG, ranking por cidade e implantações Social por cidade. O ranking é o penúltimo — a revisão do VCG é condicional e, quando não há caso, o ranking continua penúltimo.
- Implantações Social por cidade usa colunas agrupadas para comparar Serviços e VCG; em telas estreitas, somente o gráfico possui rolagem horizontal.
- O gráfico "Vendas por origem" foi retirado a pedido do usuário (07/10/2026): os cards do topo já mostram Comercial, Faturável e Outros Canais.
- A fila de ação dos termos combina informações relacionadas em seis colunas responsivas, sem barra de rolagem horizontal.
- A matriz de aplicação e faturamento segue o padrão executivo com cabeçalho e total em azul, meses de aplicação por data e células zeradas em branco.
- **Limpar filtros** redefine mês, cidade, frente e data VCG de forma atômica e preserva a visão sem filtros durante atualizações em segundo plano.
- Tabelas extensas mantêm rolagem horizontal própria e não quebram o restante do dashboard.

### Média de venda

- Venda Geral = Venda Comercial + Venda VCG.
- Média Venda / Dia = Venda Geral dividida pelos dias distintos com atividade finalizada.

### Termos

- Termo: linha executada com o serviço 110013, 210013 ou 310013 (o código só
  decide se é um termo).
- Serviços e VCG: pela **equipe** que aplicou (prefixo do `Recurso`). VCG são as
  equipes da frente "VCG Rio Bonito" (`RIOVCGEXTIN`, `RIOVCGVARTIN`); o resto é
  Serviços.
- Cada aplicação é preservada na contagem, inclusive quando a mesma O.S. aparece
  novamente; as duas fontes são cruzadas pelo número da O.S.
- Desde 30/12/2026, o faturamento dos termos vem do **Serviço Avulso** (pasta Faturamento): toda linha com uma das 32 rubricas de `lib/term-billing-rubrics.ts`, das cidades da região, somada por matrícula e Referência de Leitura e ligada ao termo pela matrícula. O **Faturamento Termos** só vale nos meses sem arquivo do Serviço Avulso.
- Situações e notificações vêm somente de **Status Termos**.
- **Valor faturado no mês** soma as cobranças do Serviço Avulso da referência (ou, em mês sem ele, as O.S. da pasta **Faturamento Termos** pela Data Negociação), mesmo quando a aplicação ocorreu em outro mês.
- **Valor destes termos** permanece restrito aos termos aplicados no período e localizados no faturamento.
- Valores faturados continuam consolidados uma única vez por NUMERO_OS.
- Precedência: Negociação, Cancelada, Aguardando comparecimento e Outro.
- Prazo: até 10 dias ou acima de 10 dias.
- **Termos que não faturam** (pedido do usuário, 21/10/2026): as O.S. que a comissão já
  respondeu que não faturam (`lib/non-billing-terms.ts`, 8 O.S. do Excel "Termos que não
  faturam") entram como termo **isento**, com o motivo "Não fatura (análise da comissão)":
  saem da fila faturável (Liberados, Futuros, Reincidentes, previsão e os Excel dessas listas) e
  aparecem em Isentos e em Motivos de Isenção. Os termos aplicados não mudam.
- **Faturáveis** (card de Situação e prazos): termos ainda não faturados, com
  status Aguardando comparecimento ou Sem Status, e sem motivo de isenção —
  é a mesma regra do rótulo "Faturável" exibido na fila de ação, mas contando
  a fila inteira em vez de só as primeiras 15 linhas mostradas na tabela.
- **Produção diária por frente**: matriz com os **dias nas colunas** e uma linha
  para cada frente (Serviços e VCG; Comercial e Faturável em Vendas), no mesmo
  quadro, com o Total de cada linha e o **Total do dia**. A cor da célula é a
  intensidade da produção do dia, na escala da própria linha; **a primeira linha
  é azul claro (Comercial, Serviços) e a segunda é verde claro (Faturável, VCG),
  nas três matrizes**, em **tons suaves** (do bem claro a um tom claro-médio, com
  a tinta escura da mesma cor nos números; pedido do usuário em 06/10/2026, para
  ficar menos agressivo ao olhar). Vendas, Implantação e Termos usam a mesma
  matriz — antes eram gráficos de colunas. O modelo é um só
  (`lib/daily-matrix.ts`, com as cores em `MATRIX_PALETTE`), usado pelo painel.
  **Os PDFs não trazem mais as matrizes por dia** (pedido do usuário, 15/10/2026: "Nos pdf, tire o
  acompanhamento por dia e o Cadastro e Venda VCG"); elas seguem no painel.
  - **Só entram datas com serviço executado.** Dia sem produção não vira coluna.
  - **Dia não útil** (sábado e domingo) aparece **em vermelho** — só os números e
    as letras da data (o dia e a inicial do dia da semana), sem fundo — e **não
    tem meta**. Só aparece se houve serviço. Não há legenda explicando as cores no
    painel nem no PDF (a pedido).
  - **Total do dia**: uma linha de células cinza-claro, com o número em negrito
    e escuro (sem cor forte), logo abaixo das frentes.
  - **Meta**: uma linha só, "Meta X/dia" (a meta do mês ÷ dias úteis do mês, a do
    total — a mesma comparada no quadro Resultado), com um ponto em cada dia útil
    do mês da meta; o fim de semana fica em branco. No topo, a faixa diz quanto
    cada dia útil precisa render, por frente e no total (ex.: 354 ÷ 22 = 16,1 por
    dia útil; Serviços 13,5 · VCG 2,5). Feriados não são considerados dias não
    úteis (a regra é segunda a sexta).
  - Com "Todos os meses", há uma faixa por mês; a meta só aparece no mês de
    referência da meta.
  - **Metas separadas por frente** (pedido do usuário, 14/10/2026: "Separe as metas. Exemplo:
    Implantação: Serviços = 215 VCG = 270 Total Meta: 485. Faça em todos os lugares que aparecem as
    metas."). Nas telas e no texto do WhatsApp, onde só aparecia a meta total passa a aparecer a meta
    de cada frente e o total, do mesmo Metas.xlsx: o selo de cada aba ("Meta de Implantação
    (out/26): Serviços 215 · VCG 270 · Total 485"; em Vendas as frentes são Comercial e VCG), o
    cabeçalho das três matrizes por dia ("Meta de out/26: Serviços 215 · VCG 270 · Total 485." e
    depois a divisão pelos dias úteis) e a linha "Meta" do texto. A frente sem meta na planilha diz
    "sem meta", a de meta zero mostra 0 e, quando a planilha só traz a meta total do indicador,
    aparece só o total. **O PDF também** (pedido do usuário, 14/10/2026: "As metas no pdf devem
    aparecer separadas também!"): o banner de cada matriz por dia dizia "Meta de out/26: Serviços 215 ·
    VCG 270 · Total 485 ÷ 22 dias úteis" (saiu dos PDFs em 15/10/2026 com as matrizes). O quadro Resultado de cada serviço, que nessa entrega ganhou
    as colunas de meta por frente, foi trocado em 15/10/2026 pelo "Modelo A" (veja abaixo). O texto do
    WhatsApp continua curto.
  - **"A Realizar" separado por frente nos dois PDFs** (pedido do usuário, 15/10/2026: "Me mostre um modelo
    que separa o que falta para atingir a meta de cada um. Aqui está tudo junto." e, escolhido o modelo,
    "Esse! Pode implementar nos dois PDF"). O quadro Resultado de Vendas, Implantações e Termos é uma
    tabela com **uma linha por frente e uma para o Total**, colunas Frente, Realizado, Meta, A Realizar e
    A Realizar (%) (Vendas: Comercial 93 · 295 · 202 · 68,5%; Faturável (VCG) 21 · 80 · 59 · 73,8%; Total
    114 · 375 · 261 · 69,6%). Em Vendas, o "Outros canais" fica numa linha embaixo ("fora do total"). A
    frente sem meta diz "Sem meta" e fica sem "A Realizar"; o Total é a meta total menos o total realizado
    (se uma frente passa da meta, o que passou abate no Total).
- **Baixar PDF 2** (pedido do usuário, 14/10/2026, para validar com o gestor qual PDF compartilhar):
  um segundo PDF, ao lado do primeiro (que não mudou). Tem os mesmos blocos (Vendas, Implantações e
  Termos), mas os totais de Vendas, Implantações e Termos vêm no formato das árvores das abas
  (TOTAL DE VENDAS, IMPLANTAÇÕES TOTAL, TERMOS APLICADOS, com os mesmos números dos cards) e uma faixa
  com a meta de cada frente, o total e quanto falta. A tabela "Situação das implantações finalizadas"
  não vai no PDF 2 (a árvore tem os mesmos números e a folha fecha em 2 páginas A4).
- **Interior Lagos × Interior Leste** (03/12/2026): um botão no cabeçalho troca a região do painel. Uma pasta só é
  conectada; o que está numa pasta "Leste" dentro dela é da Leste, e o resto é da Lagos. Cada região tem a sua cópia dos
  dados, as suas cidades (Lagos: 12; Leste: São Gonçalo, Maricá, Itaboraí, Saquarema, Tanguá e Paquetá, que nas
  planilhas vem como "RIO DE JANEIRO - A") e o seu `Metas.xlsx`. A Leste não tem a aba Cadastro - VCG; a equipe
  RIOVCGEXTLT implanta na frente VCG, como a RIOVCGEXTIN na Lagos. Veja `lib/regions.ts`.
- **Termos aplicados por frente de serviço**: abre os termos do card "Termos
  aplicados" pela frente da equipe que os aplicou (Fiscalização, Corte -
  Religa, Pós Corte, Recuperação de Cortados, Serviços - Comerciais, Cobrança,
  VCG Rio Bonito…). A regra é a do projeto Pós-Corte (aba "Frente de
  Serviço"): a Nomenclatura é o **prefixo do `Recurso`**, sem diferenciar caixa,
  e o prefixo mais longo vence. A tabela está em `lib/service-fronts.ts`
  (56 prefixos: os 52 do Pós-Corte e, desde 21/10/2026, os 4 das equipes que mudaram de nome —
  RIOCRSIN (Corte - Religa), RIOPCDIN (Pós Corte), RIORCDIN e RIORCSIN (Recuperação de Cortados, desde 04/12/2026; antes Fiscalização) —, com os nomes antigos
  mantidos para os meses anteriores). Desde 03/12/2026 são **67**: entraram os 11 grupos de equipe da
  **Interior Leste** (RIOCRSLT e RIOCRDLT Corte; RIOHDDLT e RIOHIDLT HD - Deslocamento; RIOFSCLT Fiscalização de
  Ativos; RIOPCRLT e RIOPCDLT Pós Corte; RIORCDNT e RIORCSNT Recuperação de Cortados; RIOCMSLT e RIOCMDLT
  Religação), com a frente do arquivo "Grupo de equipe x Projetos", prontos para o botão Lagos × Leste.
  **Desde 04/12/2026 são 147**: na Leste, Corte e Religação viraram **Corte e Religa** (com a RIOCERLT) e HD - Deslocamento
  virou **Hidrometria** (com a RIOHIDTLT), a pedido do usuário; RIOSTDLT/RIOSTSLT são Setorizada e RIOGCLLT é Grandes
  Clientes; e as equipes que estavam em "Não mapeada" foram alocadas pelo padrão das O.S. delas (jan a nov/26): de 476 mil
  atividades da Leste, só 0,09% seguem sem frente.
  Equipe sem prefixo cadastrado fica em **Não mapeada** — o
  painel não inventa frente — e é listada abaixo da tabela, para quem for
  acrescentar o prefixo. As linhas sempre somam os termos aplicados do período.
- **Meta das vendas de Outros Canais** (pedido do usuário, 15/10/2026): o `Metas.xlsx` traz a linha
  "Venda | Outros Canais" e o painel a lê como uma frente própria de Vendas. A meta total do painel segue
  Comercial + VCG (200 + 80 = 280), e a de Outros Canais aparece à parte no selo de meta e no cartão da Venda
  Outros Canais da aba Vendas (com "Total geral 295" no selo; desde 21/10/2026 o Total do selo já é 295). **Nos dois PDFs, Outros Canais é uma linha comum do
  quadro Resultado de Vendas, igual a Comercial e VCG, e o Total soma as três** (ex.: meta 200 + 80 + 15 = 295;
  realizado 93 + 21 + 2 = 116); sem a meta no `Metas.xlsx`, os PDFs são os de antes. Antes dessa mudança o painel
  não conhecia a frente e lia a linha como o Total da Venda.
- **Copiar Resumo** (texto para o grupo do WhatsApp; o botão "Baixar Resumo", que baixava o `.txt`, saiu do cabeçalho em
  04/12/2026, a pedido do usuário): sai dos
  **mesmos dados do PDF** (`summaryReportData()`), montado por `lib/summary-text.ts`, com os
  mesmos blocos — Vendas, Implantações, Termos e Cadastro e Venda VCG (o Cadastro e Venda VCG
  saiu dos PDFs em 15/10/2026 e o texto o manteve) — e os
  mesmos formatos de número e a mesma conta da meta (`lib/summary-format.ts`). **É curto, para a
  diretoria** (pedido do usuário, 09/10/2026: "Esse resumo está trazendo muito informação
  desnecessária…"), e **só o texto ficou curto: o PDF voltou à versão anterior** (14/10/2026,
  "Eu não dei o aval para modificar o PDF. Volte para a versão anterior"). Cada serviço traz o
  Resultado (o texto continua uma linha de realizado, Total, Meta — separada por frente quando o Metas.xlsx traz a meta
  de cada frente, "Serviços 215 · VCG 270 · Total 485" — e **A Realizar** do total); Vendas, os **Outros canais**
  (fora do total, só quando existem); Implantações, o **valor total faturado** e a situação do
  total (faturadas, Social e sem cadastro, com as duas %); Termos, o **valor total faturado**; e
  o bloco do VCG, as O.S. percorridas, o resultado e a efetividade. No topo vão os filtros
  ativos (período, cidade, frente). **O texto não traz** (o PDF e o painel trazem): a meta por
  dia útil, a produção por dia, os termos por frente de serviço, a situação de cada frente, a
  quantidade de lançamentos e de termos faturados e a venda faturável aberta em Faturadas,
  Social e Backlog. O bloco "Oportunidades e plano de ação" saiu do PDF e, por isso, do texto;
  ele segue na aba Insights e no Excel.
- **Previsão de faturamento**: estimativa, não valor já faturado. Multiplica
  a quantidade de Faturáveis pelo valor médio faturado por termo no período
  (total faturado das aplicações ÷ quantidade de termos faturados). Termos
  ainda não faturados não têm valor próprio na base — por isso é uma média,
  igual à lógica de "Potencial estimado" na aba Insights.

### Produtividade VCG

- Equipes RIOVCGVENIN-001 a 004.
- Códigos 302002 e 313001.
- Período desde 01/07/2026.
- Programados excluem paralisadas e canceladas.
- O.S. percorridas: Finalizada ou Encerrada com Ocorrência.
- Resultados: Novo cliente, Nome do bairro e Venda factível.
- Economia e Troca de Titularidade entram nos Resultados do Forms.
- O mês e o dia dos Resultados usam exclusivamente a coluna `Hora de conclusão` do Forms, preservando a data local sem conversão para UTC.
- Quando a pasta contém exportações cumulativas do Forms, a mesma resposta é identificada por `ID + Hora de conclusão + Matrícula + Equipe` e prevalece a linha do arquivo mais recente. IDs reutilizados em meses diferentes permanecem como respostas distintas.
- O filtro diário reúne as datas existentes nas O.S. e no Forms; assim, uma data com somente Resultados também fica disponível.
- Com um mês selecionado, todos os indicadores da aba VCG usam somente as O.S. percorridas naquele mês e as respostas cuja `Hora de conclusão` pertence ao mesmo mês. A opção **Todos os meses** consolida tudo o que já foi realizado desde 01/07/2026.
- Os faturáveis aparecem em barras horizontais compactas por origem: **Forms**, pela `Hora de conclusão`, e **Base Interior**, pelas O.S. 313001 finalizadas. O total consolidado deduz as matrículas presentes nas duas fontes para cada matrícula contar uma única vez.
- O card **Melhorias e faturáveis consolidados** apresenta o ranking dos serviços informados no Forms em barras horizontais; a origem fica no subtítulo, sem repetir etiquetas em cada linha.
- Troca de Titularidade, Alteração de Economia, Alteração de Categoria e Ajuste de Categoria permanecem no resultado e têm suas variações de escrita padronizadas.
- Os cruzamentos que independem do filtro são preparados somente quando os arquivos mudam, reduzindo o tempo de resposta ao trocar mês, cidade, frente ou dia.

### SLA

- Em atraso: prazo anterior a hoje.
- A vencer: prazo até três dias.
- Finalizadas e Encerradas com Ocorrência são concluídas.
- Canceladas não entram como atraso.

### Melhorias de leitura (21/10/2026)

Pedido do usuário, depois de uma varredura em todas as abas ("Pode fazer os
seguros. Não mexa no pdf."). **Só a tela mudou; nenhuma conta, Excel, PDF ou
texto do WhatsApp mudou.**

- **Resumo executivo**: no lugar dos cards de meta (um gráfico por frente), uma
  **tabela de metas** com Frente, Realizado, Meta, A realizar e % da meta, uma
  linha por frente e o Total ao fim de cada indicador (`goalTableRows`: meta
  total do `Metas.xlsx` contra a soma do realizado das frentes; com uma frente
  filtrada não há linha de Total). O gráfico único vem logo abaixo e os
  gráficos por frente ficaram **recolhidos** em "Evolução mês a mês por frente".
  Em 21/10/2026 a tabela ganhou a linha **Vendas · Outros canais** (no dia, "(fora do total)"; depois somou no Total) logo depois do
  Total de vendas, e os três cards de produção da Resumo
  perderam a legenda abaixo do número. Ainda em 21/10/2026 ("Faça uma separação pois está tudo
  muito igual ao outro") a tabela ganhou uma **faixa de título por indicador** (Vendas em azul,
  Implantações em verde, Termos em violeta, `data-goal-group`), uma barra lateral na mesma cor em
  cada linha, e as linhas deixaram de repetir o nome do indicador ("Comercial", não "Vendas ·
  Comercial"); (a linha de Outros canais virou uma linha comum no mesmo dia, veja abaixo). Só o desenho mudou: números, ordem das linhas e
  `goalTableRows` são os de antes.
- **Outros canais nos totais do painel (21/10/2026)** ("Pode juntar vendas de outros canais nos totais igual ao
  pdf"): no painel, o **Total de vendas soma a Venda Outros Canais** (Comercial + Base Faturável + Outros canais, como o
  Total do PDF) e a **meta total de Vendas soma a meta de Outros canais** (200 + 80 + 15 = 295). Vale no card da Resumo,
  na tabela de metas (Outros canais é uma linha comum antes do Total: 202 × 295), nos gráficos mensais, na árvore das
  vendas (o cartão diz "soma no total"), no selo de meta da aba Vendas, na aba Conferências, no Excel e no texto do WhatsApp.
  Só soma com todas as frentes no filtro (Outros canais é do Atendimento, não de uma frente). **Os PDFs e a matriz "por
  dia" não mudaram**: o painel entrega ao PDF só o que as equipes de campo venderam (`model.commercial + model.vcgSales`,
  meta `model.salesFieldGoal`) e o PDF soma Outros canais por conta própria; `goalTotalValue(..., withOther = false)` é a meta
  só de Comercial + VCG.
- **Gráficos mensais**: linhas retas (`type="linear"`; a curva suave sugeria
  valores entre os meses que não existem) e o **mês corrente marcado como
  "(parcial)"**, com uma linha tracejada, para o último ponto não parecer queda
  (`trendMonthLabel`).
- **"A realizar"** no lugar de "Faltam" nas mensagens de meta do painel, a mesma
  palavra do PDF.
- **Cadastro - VCG**: os cards pequenos (O.S. percorridas, Resultados do Forms e
  Efetividade) ficam empilhados à esquerda e a Base Faturável ocupa a coluna
  larga à direita, para o detalhe dela não ficar espremido.
- **Respostas do Forms**: o texto livre raro (até 2 respostas e que o painel não
  reconhece) aparece na tela como uma barra só, "Outros (N respostas
  diferentes)". O Excel segue com cada resposta (`groupFreeTextFormServices`).
- **Plural**: "implantações" (havia "implantaçãoões" em duas frases).

Ficaram **para decisão do usuário** (não foram feitas): tirar "Percentual
faturado por frente", os três rankings por cidade e a tabela/ranking de equipe
que se repetem, e mostrar "Revisão dos casos VCG" como tabela.

## Estrutura da interface

1. **Resumo executivo**: seis indicadores e quatro prioridades.
2. **Insights e oportunidades**: casos com receita destravável, potencial
   estimado, ganho possível na conversão VCG, plano de ação priorizado e
   cidades abaixo da média de vendas.
3. **Venda & implantação**: canais, cidades, faturamento e SLA.
4. **Termos**: produção diária em matriz, termos por frente de serviço,
   situação, prazo e fila de ação.
5. **VCG**: produtividade, resultados e efetividade por equipe.
6. **Auditoria**: arquivos, linhas, duplicidades e registros inválidos —
   acesso pelo botão discreto ao lado das exportações, fora da navegação
   principal por abas.

## Transferência para outra pessoa

A forma mais simples é compartilhar o endereço publicado do painel. A outra pessoa abre o endereço e escolhe a pasta de bases em seu próprio computador. Os caminhos locais não ficam gravados no sistema. Veja [COMO_ATUALIZAR.md](COMO_ATUALIZAR.md) para o passo a passo de publicação e atualização do código.

## Desenvolvimento

```bash
npm ci
npm run dev    # http://localhost:3000
npm run lint
npm test       # build de produção + testes automatizados
```

O leitor de Excel está incluído em `public/vendor/xlsx.full.min.js`, permitindo atualização sem depender de CDN.

O painel é 100% estático (todo o processamento acontece no navegador de quem
usa), então `npm run build` gera um export estático em `out/`. Para
pré-visualizar esse build localmente:

```bash
npm run build
npm start      # serve a pasta out/ em http://localhost:3000
```

## Publicação e integração contínua

O repositório já inclui **CI** via GitHub Actions
(`.github/workflows/ci.yml`): a cada push ou pull request, roda `npm run
lint` e `npm test` (que inclui o build de produção). Um PR só deve ser
mesclado com essa checagem verde.

Para publicar o painel (o site que as pessoas acessam), a plataforma usada é
o **Cloudflare** (Workers, servindo `out/` como assets estáticos — veja
`wrangler.jsonc` na raiz), não o GitHub Pages: o GitHub só publica Pages a
partir de repositório **privado** em planos pagos, e este repositório fica
privado porque guarda regras de negócio internas da AEGEA. O Cloudflare
publica a partir de repositório privado de graça — e, diferente de
Netlify/Vercel, ainda oferece controle de acesso por e-mail (Cloudflare
Access) sem custo, para até 50 pessoas.

1. Importe `analistafjp-design/painel-executivo` no Cloudflare (Workers &
   Pages → Create). O `wrangler.jsonc` do repositório já diz como fazer o
   build e o deploy — não é preciso reconfigurar isso manualmente.
2. A partir do primeiro deploy, todo push na branch conectada publica uma
   nova versão sozinho — sem passos manuais.
3. Ative o **Cloudflare Access** (Scope: "All traffic") para que só as
   pessoas autorizadas por e-mail consigam abrir o painel — sem isso, o
   link fica público para qualquer pessoa que o receber.

O passo a passo detalhado (incluindo o Access) está em
[COMO_ATUALIZAR.md](COMO_ATUALIZAR.md), junto com o fluxo recomendado de
alterações. Veja também [PROMPT_PARA_CONTINUAR.md](PROMPT_PARA_CONTINUAR.md)
antes de mexer em regras de cálculo.
