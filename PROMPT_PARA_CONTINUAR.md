# Prompt para continuar o Painel Executivo Interior Lagos

Use este texto — ou peça para quem for editar o projeto (uma pessoa ou um
assistente de IA) ler este arquivo — antes de mexer em qualquer cálculo deste
repositório.

## Prompt

Você está trabalhando no **Painel Executivo Interior Lagos**, um dashboard
operacional que processa arquivos Excel e CSV diretamente no navegador.

Antes de alterar qualquer cálculo:

1. Preserve as abas, filtros, exportações e regras que já funcionam.
2. Não use valores fixos para corrigir cartões.
3. Calcule os resultados sempre a partir das bases carregadas.
4. Deduplicate Atividades pelo ID da Atividade e Forms pelo ID da resposta.
5. Ao consolidar Faturável, conte a matrícula uma vez por mês e desconte a
   interseção entre Forms e Base Interior.
6. Mantenha a distinção visual entre respostas do Forms, matrículas únicas e
   total consolidado.
7. Preserve a responsividade para computador, tablet e celular.
8. Execute os testes antes de publicar.
9. Só publique depois que os totais de conferência estiverem coerentes.

### Regras principais da aba VCG

- Período válido a partir de julho de 2026.
- Equipes: RIOVCGVENIN-001, 002, 003 e 004.
- O.S. percorridas: códigos 302002 ou 313001 com status Finalizada ou Encerrada
  com Ocorrência, sem duplicar o ID da atividade.
- Resultados do Forms: respostas únicas pela Hora de conclusão e pelo ID.
- Serviços exibidos: Ajuste de Endereço, Ajuste de Contato, Faturável, Troca de
  Titularidade, Alteração de Economia, Alteração/Ajuste de Categoria, Negociação
  e demais resultados válidos existentes na base.
- Ajuste de Endereço reúne Nome do Bairro, Endereço e Número da Porta.
- Ajuste de Contato reúne Telefone e E-mail.
- IDs 14 e 18, matrículas 109900044 e 109900043, são Ajuste de Endereço.
- Faturável no Forms pode ter mais respostas do que matrículas únicas.
- Base Interior faturável: código 313001 finalizado, por matrícula única.
- Total faturável: matrículas únicas do Forms + Base Interior − matrículas que
  aparecem nas duas origens.
- Efetividade: Resultados do Forms ÷ O.S. percorridas.
- O ranking de implantações ocupa toda a largura; a situação das implantações
  fica abaixo dele.

### Regras de implantação e faturamento

- Implantação executada: Ligação de Água finalizada, por matrícula distinta. A
  matrícula duplicada com o mesmo serviço é desconsiderada (a nota embaixo da mini árvore das implantações diz quantas, quando há).
- Venda faturável: dentro das faturáveis, "Venda" é a O.S. 313001 do Field ou a
  resposta "Venda factível" do Forms, e "Tratativa cadastral" é a resposta "Lote não
  cadastrado — novo cliente" do Forms sem venda; as duas somam o total do card. Cada
  matrícula cai em exatamente uma caixinha (Faturadas, Social ou Backlog), e o card
  mostra cada tipo com a sua conta ("Faturadas 14 · Social 1 · Backlog 30").
- **Ligação "Potencial" não prova implantação (31/12/2026)** (o usuário informou como "Implantação Pendente" uma venda que o painel punha em Aguardando faturamento, com "Instalado em" e situação POTENCIAL no Consulta Cliente): em `backlogReason`, POTENCIAL vale como PROVISÓRIA — mesmo com data e hidrômetro, sem O.S. finalizada (Ligação de Água ou Instalação de HD) a matrícula fica em **Pendente de Implantação**. Só muda a etapa dentro do Backlog. Sem novo `PARSER_VERSION`.
- **Backlog de faturáveis exige O.S. ou nome válido (31/12/2026)** (regra do usuário: **"não houve nenhuma ordem de serviço que trouxesse venda ou cadastro completo via vistoria cadastral ou verificação cadastral. Se não teve nenhum desses serviços e o nome não está válido, não pode estar como backlog de faturáveis"**): a resposta faturável do Forms ("Venda factível" ou "Lote não cadastrado — novo cliente") cuja matrícula não tem, em nenhum mês, O.S. finalizada de venda nem de vistoria ou verificação cadastral (302002, 202002, 202012), **e** está sem nome válido no Consulta Cliente, sai do Backlog, da Base Faturável e do Total de vendas, nas duas regiões. A implantação não substitui a O.S. **Faturadas e Social não mudam.** Sem registro no Consulta Cliente (926… ou fora da base carregada) continua contando. No ranking do Forms ela aparece como "Sem O.S. de venda ou cadastro" (`markUnprovenRegistrations`, lido por `formType`). As respostas que negam a venda ("Não faturável", "Venda não factível", "Infactível") contavam como faturáveis por engano e viraram "Não faturável". Sem novo `PARSER_VERSION`.
- Social não entra no backlog de faturamento.
- Backlog: finalizada, não Social, nome válido e ainda sem faturamento. A
  implantação com serviço adicional preenchido ("Serviço adicionais resposta") conta
  no Backlog em Serviços e em Clientes sem cadastro na VCG, para os cards e a
  árvore baterem (na VCG, **menos a que o Consulta Cliente mostra Ativa e com titular válido, que é
  Backlog**: pedido do usuário, 20/10/2026). Ordens judiciais ficam no Backlog.
- Clientes sem cadastro: finalizadas sem faturamento e sem nome válido.
- A cobrança só conta até o mês selecionado: a situação das implantações de um mês
  olha as referências até ele, sem as posteriores (uma implantação de 30/09 cobrada
  só em out/26 é Backlog em setembro e "de outros meses" em outubro).
- Em mês encerrado, um caso já na coorte só pode sair do Backlog (quando houver
  faturamento), nunca voltar a aumentá-lo. Casos que só aparecem depois — o
  arquivo de um dia foi exportado pela metade e o completo chegou depois do
  fechamento — entram na coorte: a contagem do mês tem que ficar completa.
  Um caso guardado como sem cadastro ou com serviço adicional vira Social quando o
  dado atual diz Social (o Consulta Cliente pode alcançá-lo depois do fechamento);
  isso não aumenta o Backlog.
- Social conta só como Social: a matrícula Social (O.S./Cadastro ou Consulta
  Cliente: Social, Projetos, Cad Único, Baixa Renda) que já faturou é contada em
  Social, não em Faturadas. Não existe "Social faturado" (o usuário pediu para
  tirar, "por enquanto").
- Árvore das implantações: só o desenho do usuário, com os mesmos números dos
  cards. "Com serviço adicional" não é folha (já está no Backlog de Serviços e nos
  sem cadastro da VCG). Cada número tem um "+" que abre a contagem por cidade.
- Venda faturável do VCG: Social é a mesma regra das Implantações (Consulta Cliente, O.S.
  ou Cadastro; decisão do usuário, 05/10/2026, para as árvores baterem). A Social que já
  faturou conta só como Social. Os cards e o PDF mostram as três caixinhas (o texto do WhatsApp não: é curto, 09/10/2026),
  Faturadas + Social + Backlog = total. O card abre o Social em onde ele está (implantadas
  no período e Social lá, implantadas mas não Social lá, fora das implantações do período;
  decisão do usuário, 05/10/2026): o Social do card e o das Implantações são universos
  diferentes, e o resto do Social não vai para o Backlog.
- A aba Árvore saiu do painel (pedido do usuário, 14/10/2026: "pode retirar a aba árvore do
  painel pois não é mais necessária"); não recoloque. As árvores ficam nas abas: a das
  implantações é a mini árvore da aba Vendas e Implantação e a dos termos (mesmo desenho:
  TERMOS APLICADOS → Serviços e VCG → Faturado, Aguardando no prazo, Aguardando vencido, Sem
  Status, Cancelado e Isento, com "+" por cidade; só reúne as listas dos cards da aba Termos;
  pedido do usuário, 06/10/2026) substituiu os três cards da aba Termos (14/10/2026).
- Metas separadas (14/10/2026): o selo de meta de cada aba, o cabeçalho das matrizes por dia e o
  texto do WhatsApp mostram a meta de cada frente e o total ("Serviços 215 · VCG 270 · Total 485"),
  do Metas.xlsx, e o PDF também (desde 15/10/2026 o quadro Resultado é o "Modelo A", uma linha por frente com o "A Realizar" de cada uma, nos dois PDFs; e a
  mesma frase no banner das matrizes; pedido do usuário, 14/10/2026: "As metas no pdf devem aparecer
  separadas também!"). O texto do WhatsApp continua curto. O card "Implantações Faturadas no Mês" da
  grade da aba Vendas e Implantação saiu (o total fica no card em destaque, 14/10/2026).
- Atualização automática (14/10/2026, "opção A"): com a pasta autorizada, o painel confere a pasta a cada
  minuto e recarrega sozinho quando um arquivo entra, muda ou sai, avisa os outros navegadores, e o aviso
  de outra pessoa também recarrega sozinho (sem clique). Só cai na faixa "Nova atualização disponível" sem
  autorização da pasta. Cada computador lê a própria pasta; nenhum dado de planilha vai ao servidor.
- Trocar a matrícula provisória pela real (21/10/2026, aba Cadastro - VCG): caixa que lista as 926 das vendas VCG do
  Forms e do Field e troca cada uma pela matrícula real, **compartilhada com todos os painéis** (par de números no
  servidor, `/api/matriculas-editadas`; é a única coisa de planilha que sai da máquina) e aplicada antes de qualquer
  conta (todas as abas, PDFs, texto e Excel). Os arquivos do OneDrive não mudam.
- Classificação do faturamento (14/10/2026): cobrança menor que R$ 600 é **Parcela**, de R$ 600 para
  cima é **Implantação** (`lib/billing-kind.ts`, limite único; no lugar da mediana); aparece na árvore do
  faturamento, na tabela por mês de implantação, no Excel (`Classificação`) e na aba Conferências.
- "Baixar PDF 2" (14/10/2026): segundo PDF, com os totais de Vendas, Implantações e Termos em árvores;
  o "Baixar PDF" não mudou. O usuário vai validar com o gestor qual fica melhor: não apague nenhum.
- Termos (14/10/2026): a árvore "Aplicados no período e já faturados" saiu da tela (não recoloque) e a
  tabela do ciclo passou a se chamar "Mês de aplicação × mês de faturamento (21 a 20)" (só o nome).
- Card do faturamento das implantações: o total faturado no período em destaque (valor e
  lançamentos) e, embaixo e menor, o valor das realizadas no período (14/10/2026). A "Verificação
  cadastral do VCG" mudou para a aba Cadastro - VCG (14/10/2026).
- Árvore das vendas (14/10/2026, "Transforme esses cartões em árvore"; com o "+" por cidade no Total,
  no Comercial e em Outros Canais, nunca na Base Faturável): TOTAL DE VENDAS →
  Comercial e Base Faturável → Faturadas, Social e Backlog (com as etapas); a Venda Outros
  Canais ficava à parte, fora do total (desde 21/10/2026 soma no total); só reúne os números dos cards e os detalhes da Base
  seguem embaixo dela. A árvore dos faturáveis que cruzava a venda com a implantação continua
  retirada (pedido do usuário, 05/10/2026); não recrie sem ele pedir. A venda do Comercial tem
  matrícula provisória e não cruza com a implantação; a faturável cruza pela matrícula
  (tentativa no PR #95, fechado sem mesclar).
- Backlog da venda faturável (pedido do usuário, 07/10/2026): abre embaixo em três etapas
  que o somam — Pendente de Implantação (não houve implantação finalizada), Pendente de
  Tratativa (houve, mas falta nome válido, ou está inativa ou provisória; na
  VCG, também com serviço adicional, salvo se o Consulta Cliente mostrar a ligação Ativa e com
  titular válido) e Aguardando faturamento (tudo certo, só falta a cobrança). A Instalação de HD
  executada vale como implantação finalizada só para a matrícula faturável sem Ligação de Água
  finalizada (20/10/2026); a aba Implantações não a conta. A data "Instalado em" do Consulta
  Cliente (ligação que não é provisória) também vale como implantação no Backlog da venda
  faturável (23/10/2026, matrículas 109900030 e 109900025), **só com o N° do Medidor também
  preenchido** (31/12/2026: a data sozinha não basta). Cada matrícula traz o motivo, cruzando com as O.S. de Ligação de Água de todos
  os meses lidos e com o Consulta Cliente. Lista recolhida nos dois cards e colunas
  `Situação do Backlog` e `Motivo de ainda não ter faturado` no Excel; o PDF e o texto não
  levam as etapas. Os cards não têm frases explicativas (o usuário mandou tirar).
- Troca de titularidade (pedido do usuário, 27/10/2026): quarta caixinha da Base Faturável (fora do Backlog, não fatura).
  Entra a matrícula com hidrômetro no Consulta Cliente (N° do Medidor), "Instalado em" mais de 90 dias antes do mês da
  venda e nome incluído (a rua trouxe nome genérico ou "Lote não cadastrado") ou modificado (a rua trouxe outra pessoa).
  Precedência: Social > Faturada > Troca de titularidade > Provisória > Sem base > Faturável. Só aparece quando existe;
  `PARSER_VERSION` 26; o Consulta de 12 cidades traz a Sub-Categoria em código numérico (não o ponha na pasta como está).
  Detalhes no CLAUDE.md.
- Termos que não faturam (pedido do usuário, 21/10/2026): as O.S. de `lib/non-billing-terms.ts` (8, do Excel que ele
  mandou) saem da fila faturável como termo isento (motivo "Não fatura (análise da comissão)"); os termos
  aplicados não mudam. Tabela de metas da Resumo com a linha Vendas · Outros canais e sem
  legenda nos três cards de produção.
- Outros canais nos totais do painel (pedido do usuário, 21/10/2026, "Pode juntar vendas de outros canais nos totais
  igual ao pdf"): o Total de vendas do painel soma a Venda Outros Canais (e a meta total soma a meta dela, 295); os PDFs e
  a matriz "por dia" não mudaram. Detalhes no CLAUDE.md.
- Desdobro (pedido do usuário, 07/10/2026): é a coluna "Serviço adicionais resposta"
  preenchida com qualquer frase ou serviço (campo vazio = sem desdobro; não há palavra
  fixa; exceto resposta com código de termo/VCG que o painel já reconhece). **A matrícula com
  desdobro CONTA nas vendas faturáveis e nas implantações** (o usuário pediu para voltar à
  contagem de 62: "volte para quando os faturáveis eram 62"; uma versão a tirava e dava 45).
  O painel só diz quantas faturáveis têm desdobro (Auditoria e Excel). A cobrança não é tocada. Na O.S. de implantação (Ligação de Água) a coluna preenchida conta como desdobro mesmo com só código de termo (310013…), pedido do usuário em 08/10/2026 ("Pode contar").
- O card da venda faturável se chama **Base Faturável** (pedido do usuário, 07/10/2026), com o
  mesmo resumo embaixo; o PDF segue com "Venda faturável VCG" (o texto do WhatsApp, curto desde 09/10/2026, não tem o bloco).
- A Base Faturável de set/26 tem **60** matrículas únicas (o usuário falou em 62 e depois mandou
  "Mantém 60 mesmo", 08/10/2026): não procure o 62 nem mude a contagem por matrícula única.
- **Ponte Base Faturável × Implantações da VCG** (pedido do usuário, 08/10/2026, "os números devem
  conversar entre si"; nenhum número mudou, só ganharam abertura que soma o card): as Faturadas da Base
  abrem por onde está a implantação (no período faturada ou não nas Implantações, antes, depois, sem
  implantação); as situações das Implantações da VCG abrem em na Base / fora da Base; os Clientes sem
  cadastro da VCG abrem em Com conta mensal já emitida (XML "Dados dos Débitos", NOTA FISCAL MENSAL) →
  Projeto VCG aguardando tratativa (Observação "FAVOR EXECUTAR IMPLANTAÇÃO - CLIENTE ACEITA") → Outras
  (`lib/base-implantation-bridge.ts`, `PARSER_VERSION` 23). A coluna "Nome válido" dos Excel diz o que a
  coluna "Cliente" mostra (inclui o nome vindo do Consulta Cliente).
  O quadro "Base Faturável × Implantações da VCG" **saiu da tela** (09/10/2026; o modelo e a
  Conferências ficam). Aba Vendas e Implantação (09/10/2026): uma **mini árvore das implantações**
  (IMPLANTAÇÕES TOTAL → Serviços e VCG → Faturadas, Social, Backlog de faturamento, Sem cadastro) no
  lugar dos três cards, e uma **árvore do faturamento** por frente (total → neste mês e meses
  anteriores, com o valor; só faturamento, sem Social/Backlog/Sem cadastro). O cabeçalho mostra data e
  hora da última atualização; "Vendas por dia" chama a segunda linha de VCG.
  Aba Termos (09/10/2026): o painel "Faturamento dos termos" virou duas árvores (aplicados no período e
  já faturados: mesmo mês / outro mês; faturamento ocorrido no período: aplicados no próprio mês /
  em meses anteriores, cada um com o valor), com os mesmos números dos dois cards que substituíram.
  Card "Total faturado de termos" no topo desse painel (14/10/2026, "juntando tudo. Os do mês e os de
  outros meses"): o total faturado no período em destaque, os termos faturados e as partes (aplicados
  no próprio mês + em meses anteriores) embaixo; sem número próprio, lê a árvore do faturamento
  ocorrido no período.
- Pelo VCG, quem implanta é só a equipe RIOVCGEXTIN. Outras equipes com nome de
  VCG não implantam e suas Ligações de Água não contam em nenhuma frente.
- A mesma atividade em mais de um arquivo vale pelo arquivo modificado por último.
- Mostrar quantidade e valor faturados no mês, incluindo separação das
  implantações realizadas em meses anteriores.

### Regras de segurança para alterações

- Não remova critérios existentes sem explicar o impacto.
- Não altere o arquivo de origem do usuário.
- Não conte o mesmo arquivo exportado pelo próprio dashboard como nova fonte.
- Mantenha a aba Auditoria e as conferências de coerência.
- Em caso de divergência, apresente registros, matrículas únicas, interseção e
  total consolidado separadamente.

Faça somente as mudanças solicitadas, valide os cálculos e publique pelo fluxo
do repositório Git: branch própria, commit descritivo, push e pull request.
Confira se o CI (lint, build e testes) fica verde antes de considerar a
mudança concluída — veja COMO_ATUALIZAR.md.

