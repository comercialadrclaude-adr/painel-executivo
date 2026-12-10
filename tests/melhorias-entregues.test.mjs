import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { fileURLToPath } from "node:url";

// Inventário das melhorias entregues. Cada teste específico desta pasta trava
// COMO uma melhoria funciona; este arquivo trava QUE ela existe.
//
// A diferença importa: um teste específico some junto com o arquivo dele numa
// limpeza mal calibrada, e aí a melhoria fica sem guarda nenhuma. Este
// inventário é um só, enumera tudo o que foi entregue e falha nomeando
// exatamente o que sumiu — mesmo que o teste detalhado correspondente tenha
// sido apagado.
//
// Ao acrescentar uma melhoria ao painel, acrescente uma linha aqui. Ao
// remover uma de propósito, remova a linha no mesmo commit: a lista é o
// registro de quais decisões foram tomadas, e mexer nela deve ser deliberado.

const root = fileURLToPath(new URL("..", import.meta.url));
const [dashboard, css, wrangler, page, billingTreeModel, summaryReport, regionsSource] = await Promise.all([
  readFile(`${root}/app/dashboard-client.tsx`, "utf8"),
  readFile(`${root}/app/globals.css`, "utf8"),
  readFile(`${root}/wrangler.jsonc`, "utf8"),
  readFile(`${root}/app/page.tsx`, "utf8"),
  readFile(`${root}/lib/billing-tree.ts`, "utf8"),
  readFile(`${root}/lib/summary-report.ts`, "utf8"),
  readFile(`${root}/lib/regions.ts`, "utf8"),
]);

const contem = (texto, ...partes) => partes.every((parte) => texto.includes(parte));

const MELHORIAS = [
  // --- Produção ---------------------------------------------------------
  {
    area: "Produção",
    nome: "worker.js e Durable Object no wrangler",
    porque:
      "sem isso o deploy volta a falhar em orphaned_provisioned_namespace e a produção congela numa versão antiga",
    presente: () =>
      contem(wrangler, '"main": "./worker.js"', "DashboardUpdate", '"storage": "sqlite"'),
  },
  {
    area: "Produção",
    nome: "Reset de cache por versão publicada",
    porque: "é o que faz o navegador largar a versão antiga do painel",
    presente: () => contem(page, "APP_BUILD", "dashboard-cache-reset", "_appv"),
  },

  // --- Visual e navegação -----------------------------------------------
  {
    area: "Visual e navegação",
    nome: "Tabela de ciclo igual em qualquer largura de tela",
    porque:
      "era o layout alternativo por viewport que fazia o mesmo link parecer diferente para cada pessoa",
    presente: () => contem(dashboard, "min-w-[920px] table-fixed"),
  },
  {
    area: "Visual e navegação",
    nome: "Resumo executivo em texto para compartilhar no grupo",
    porque:
      "a equipe redigitava à mão todo dia os mesmos números que o painel já tem; o texto sai no formato do WhatsApp, na mesma estrutura e com os mesmos dados do PDF, e sempre bate com os filtros ativos",
    presente: () =>
      contem(
        dashboard,
        "buildSummaryText(summaryReportData())",
        "copyExecutiveSummary()",
      ),
  },
  {
    area: "Faturamento",
    nome: "Fim de semana não conta como dia útil restante",
    porque:
      "o +1 de hoje era somado sempre, então sábado e domingo entravam como dia útil e inflavam a contagem em 1 — a medida ficava maior do que o mês tinha para dar",
    presente: () =>
      contem(
        dashboard,
        "const todayWeekday = now.getDay();",
        "todayWeekday !== 0 && todayWeekday !== 6 ? 1 : 0",
      ),
  },
  {
    area: "Visual e navegação",
    nome: "Badge de dias úteis restantes ao lado das abas",
    presente: () =>
      contem(dashboard, "dias úteis restantes", "remainingBusinessDays"),
  },
  {
    area: "Visual e navegação",
    nome: "Card duplicado de dias úteis removido do Resumo",
    presente: () => !dashboard.includes('label="Dias úteis restantes"'),
  },
  {
    area: "Visual e navegação",
    nome: "Filtro de dia, só com dias que tiveram serviço",
    presente: () =>
      contem(dashboard, "dayOptions", "CalendarClock", 'day: "all"'),
  },
  {
    area: "Visual e navegação",
    nome: "Lista completa dos casos VCG sem faturamento",
    presente: () => contem(dashboard, "vcgReviewExpanded"),
  },
  {
    area: "Visual e navegação",
    nome: "Rodapé Desenvolvido por AnalistaFJP",
    presente: () => contem(dashboard, "Desenvolvido por AnalistaFJP"),
  },
  {
    area: "Visual e navegação",
    nome: "Legenda do card de termos sem o jargão “coorte”",
    porque:
      "“coorte de aplicação” não é como ninguém descreve o próprio trabalho; a legenda diz em português o que o card conta",
    // A âncora acompanhou a reescrita da legenda: o texto antigo ("Termos
    // aplicados no período · faturados...") deu lugar ao que nomeia o eixo
    // fixado pelo card; e, em 14/10/2026, a árvore verde saiu da tela e ficou a
    // legenda da azul. O que esta linha trava continua sendo o mesmo — existe
    // legenda, e ela não usa o jargão.
    presente: () =>
      contem(dashboard, "de que mês veio a aplicação") &&
      !dashboard.includes("Coorte de aplicação"),
  },

  {
    area: "Visual e navegação",
    nome: "Gráfico de situações sem o status “Negociado”",
    porque: "essa situação não existe na operação; a fatia era sempre zero",
    presente: () =>
      !dashboard.includes("Negociados sem faturamento") &&
      !dashboard.includes("termDashboardNegotiatedWithoutBilling"),
  },

  // --- Faturamento -------------------------------------------------------
  {
    area: "Faturamento",
    nome: "VCG creditado mesmo quando faturado sob o departamento de Serviços",
    porque:
      "a frente da implantação vem da equipe que executou; a do faturamento, do departamento. Exigir que batessem fazia o VCG perder faturamento",
    presente: () =>
      contem(dashboard, "billingForRecord", "realizedFrontsByConnection"),
  },
  {
    area: "Faturamento",
    nome: "Data de implantação procurada nas duas frentes",
    presente: () => contem(dashboard, 'datesFor(["Serviços", "VCG"])'),
  },
  {
    area: "Faturamento",
    nome: "Diagnóstico de por que uma implantação não consta como faturada",
    presente: () =>
      contem(
        dashboard,
        "billingReconciliationSummary",
        "Conciliacao_Faturamento",
        "billingRejectionReason",
      ),
  },
  {
    area: "Faturamento",
    nome: "Painel de faturamento do período por mês de implantação",
    presente: () =>
      contem(
        dashboard,
        "Faturamento do período por mês de implantação",
        "billingByImplantationMonth",
        "Faturamento_Por_Mes_Implantacao",
      ),
  },
  {
    area: "Faturamento",
    nome: "Faturado de outros meses, separado por frente",
    presente: () =>
      contem(
        dashboard,
        "billingFromOtherMonthsServices",
        "billingFromOtherMonthsVcg",
      ),
  },
  {
    area: "Faturamento",
    nome: "Parcela sem implantação localizada creditada ao VCG",
    porque:
      "o Vem Com a Gente cobra a implantação em 48x; o limiar é o do usuário (menor que R$ 600 é Parcela), em um só lugar",
    presente: () =>
      contem(dashboard, "isServiceAvulsoInstallment", "INSTALLMENT_CEILING") &&
      !dashboard.includes("serviceAvulsoFullCharge"),
  },
  {
    area: "Faturamento",
    nome: "Faturamento classificado em Parcela (menor que R$ 600) e Implantação (de R$ 600 para cima)",
    porque:
      "R$ 30,66 de parcela e R$ 1.272,96 de implantação cheia dizem coisas diferentes; a árvore, a tabela por mês de implantação e o Excel mostram a classe de cada matrícula",
    presente: () =>
      contem(
        dashboard,
        "classifyBilling",
        "billingKindOf",
        "Classificação",
        "Implantação + Parcela",
      ),
  },
  {
    area: "Visual e navegação",
    nome: "Botão “Baixar PDF 2”, com o PDF das duas regiões em paisagem (no lugar do PDF das árvores, 08/12/2026)",
    porque:
      "o usuário pediu o PDF deitado no lugar do PDF das árvores; o PDF 1 não muda",
    presente: () =>
      contem(
        dashboard,
        "Baixar PDF 2",
        "exportPdfLandscape",
        "buildSummaryReportLandscapeHtml",
        "data-pdf-landscape-button",
      ),
  },
  {
    area: "Faturamento",
    nome: "Parcela destacada em vez de somar como cobrança cheia",
    porque:
      "R$ 30,66 não pode entrar no mesmo total que R$ 1.272,96 sem aviso — e devolver o caso ao Backlog faria o VCG parecer não faturado de novo",
    presente: () =>
      contem(
        dashboard,
        "billedByInstallment",
        "installmentValue",
        '"Cobrança parcelada"',
      ),
  },
  {
    area: "Implantação",
    nome: "Mini árvore das implantações no lugar dos três cards (Total → Serviços e VCG → Faturadas, Social, Backlog, Sem cadastro)",
    porque:
      "os cards Implantações, Implantação Serviços e Implantação VCG repetiam números que a soma de Serviços + VCG já mostrava, e os quatro números de cada frente ficavam em outro bloco: o usuário pediu uma árvore só (09/10/2026)",
    presente: () =>
      contem(dashboard, "data-implantation-summary-tree", "buildImplantationSummaryTree(implantationTree)"),
  },
  {
    area: "Faturamento",
    nome: "Árvore do faturamento por frente: total, neste mês e meses anteriores, cada um com o valor",
    porque:
      "os números dos cards de Serviços e VCG ainda confundiam pela soma (Social, Backlog e Sem cadastro misturados com o faturado): o usuário pediu uma árvore só do faturamento (09/10/2026)",
    presente: () =>
      contem(dashboard, "<BillingTreeView tree={model.billingTree} />", "buildBillingTree({"),
  },
  {
    area: "Visual e navegação",
    nome: "Data e hora da última atualização no cabeçalho",
    porque:
      "o cabeçalho só mostrava a hora; sem a data não dá para saber se a atualização é de hoje (09/10/2026)",
    presente: () =>
      contem(dashboard, "function dateTimeLabel(", "Atualizado em {dateTimeLabel(store.loadedAt)}"),
  },
  {
    area: "Faturamento",
    nome: "Venda Outros Canais conta os mesmos nove serviços da medida do Power BI (mais o 117007)",
    porque:
      "a medida 'Vendas Outros Canais' do usuário conta nove serviços e o painel não contava o 117071, 117099, 117090 e 117053: o número do painel ficava menor que o real (17/10/2026)",
    presente: () =>
      contem(
        dashboard,
        '"117071 - IMPLANTAÇÃO DE LIGAÇÃO DE ÁGUA SOCIAL - ASFALTO"',
        '"117053"',
        "A versão 25 acrescenta os serviços 117071, 117099, 117090 e 117053",
      ),
  },
  {
    area: "Faturamento",
    nome: "Pendentes da Venda Outros Canais (não programadas e programadas, só na Leste) e o .xls em texto do Atendimento lido certo",
    porque:
      "o usuário pediu (10/12/2026) as vendas de Outros canais pendentes: 'não programada' no Nº da programação; no mesmo dia, só na Leste e sem as Exoc; o .xls do Atendimento é texto e o SheetJS trocava dia e mês e perdia linhas",
    presente: () =>
      contem(
        dashboard,
        "function buildOtherChannelPending(",
        "function tabSeparatedTextSheet(",
        "otherPending={model.otherChannelPending}",
      ),
  },
  {
    area: "Faturamento",
    nome: "Pendentes da Venda Outros Canais no PDF, numa linha discreta que não entra na conta",
    porque:
      "o usuário pediu (10/12/2026) 'Coloque os pendentes no pdf de uma forma limpa' e 'Eles não entram na conta'",
    presente: () =>
      contem(summaryReport, "function otherChannelPendingLine(", "Outros Canais - Backlog") &&
      contem(dashboard, "otherChannelPending: {"),
  },
  {
    area: "Faturamento",
    nome: "Venda Outros Canais da Leste pela pasta Atendimento compartilhada: tudo que não é venda do VCG, com os pendentes",
    porque:
      "o usuário pediu (10/12/2026) 'tudo que não é venda do vcg naquele mesmo arquivo do atendimento é venda de outros canais', a pasta Atendimento filtrando as cidades da Leste, e as vendas realizadas e pendentes na árvore e no PDF, sem as Exoc",
    presente: () =>
      contem(regionsSource, "export function isSharedAttendancePath(", "isSharedAttendancePath(file.path, rootName)") &&
      contem(
        dashboard,
        "function excludesLagosAttendanceTeam()",
        'ACTIVE_REGION === "leste" ? store.attendance.filter(isOtherChannelRequestRow) : []',
      ),
  },
  {
    area: "Faturamento",
    nome: "Faturamento dos termos em árvores: aplicados e já faturados, e faturamento ocorrido no período",
    porque:
      "os dois cards do painel Faturamento dos termos misturavam contagens e valores em eixos opostos (mês de aplicação × mês de faturamento): o usuário pediu o mesmo formato de árvore do faturamento das implantações (09/10/2026)",
    presente: () =>
      contem(
        dashboard,
        "<TermBillingTreeView",
        "buildTermBillingTrees({",
        "termBilledAppliedSameMonthValue",
      ),
  },
  {
    area: "Faturamento",
    nome: "Rótulos dizendo de qual mês é cada faturamento (árvore: Neste mês e Meses anteriores)",
    presente: () =>
      contem(dashboard, "<BillingTreeView", "buildBillingTree({") &&
      contem(billingTreeModel, '"Neste mês"', '"Meses anteriores"'),
  },
  {
    area: "Faturamento",
    nome: "Caso de mês fechado sai do Backlog ao ser faturado depois",
    presente: () =>
      contem(dashboard, "closedImplantationStatus", "mergeClosedImplantationSnapshot"),
  },
  {
    area: "Faturamento",
    nome: "Faturáveis por mês de aplicação, com a situação de cada um",
    porque:
      "responde de uma vez quantos são por mês e em que pé estão; o prazo de 10 dias corre da notificação e só existe para Aguardando comparecimento, então Sem Status nunca aparece como vencido",
    presente: () =>
      contem(
        dashboard,
        'title="Faturáveis por mês de aplicação"',
        "termBillableByMonth",
        "Sem Status não tem prazo a vencer",
      ),
  },
  {
    area: "Faturamento",
    nome: "Excel da tabela de faturáveis por mês",
    porque:
      "leva a tabela como ela é lida na tela, para conferir sem refazer somas, e os termos por trás dela, para trabalhar a fila do ano inteiro",
    presente: () =>
      contem(
        dashboard,
        "exportBillableByMonthExcel",
        '"Faturaveis_Por_Mes"',
        "termBillableYearQueue",
      ),
  },
  {
    area: "Faturamento",
    nome: "Total faturado do período ao lado da coorte das realizadas",
    porque:
      "o valor da coorte conta só as implantações do período; o caixa do mês inclui a cobrança de implantações anteriores, e são duas perguntas que a mesma pessoa faz",
    presente: () =>
      contem(
        dashboard,
        "Total faturado no período, incluindo implantações de",
        "brCurrency(model.billedValue)",
      ),
  },
  {
    area: "Faturamento",
    nome: "Faturáveis acumulados no ano, em seção própria",
    porque:
      "a fila faturável conta só o mês filtrado; termo de março ainda aguardando comparecimento continua faturável e sumia da tela, fazendo o total parado parecer menor do que é",
    presente: () =>
      contem(
        dashboard,
        'aria-labelledby="terms-billable-title"',
        "Fila faturável e previsão",
        'label="Faturáveis acumulados no ano"',
        "termBillableYearTotal",
      ),
  },
  {
    area: "Faturamento",
    nome: "As cinco situações do termo particionam a base, sem isento invisível",
    porque:
      "“Aguardando” não descontava isentos e “Isentos” só contava os de Sem Status; o mesmo termo inflava Aguardando vencidos e não aparecia em Isentos — 315 na tela contra 95 na fila faturável",
    presente: () =>
      contem(
        dashboard,
        "Faturado > Cancelado > Isento > Aguardando / Sem Status",
        "!row.nonBillable &&\n          row.status === \"Aguardando comparecimento\"",
        'row.nonBillable && row.status !== "Cancelado"',
      ),
  },
  {
    area: "Implantação",
    nome: "Backlog de faturamento com um nome só em todas as telas",
    porque:
      "o mesmo número aparecia como “Backlog” num lugar e “Backlog de faturamento” no painel de cobertura, e backlog sozinho não diz backlog de quê",
    presente: () =>
      contem(
        dashboard,
        "function implantationStatusLabel(",
        'label="Backlog de faturamento"',
        "implantationStatusLabel(record.status)",
      ),
  },
  {
    area: "Implantação",
    nome: "Verificação cadastral do VCG, medida contra a régua da cidade",
    porque:
      "o toque do VCG serve de marcador do cadastro feito, contra 47% da cidade sem cadastro; e a troca de titularidade fica à parte, porque não se troca o titular de um lote não cadastrado — contá-la como cadastro novo inflaria a conversão",
    presente: () =>
      contem(
        dashboard,
        "vcgCadastralRecords",
        "Titularidade trocada",
        "A cidade, para comparar",
        "É o retrato de hoje, não uma medição antes e depois",
        "exportCadastralPendingExcel",
      ),
  },
  {
    area: "Implantação",
    nome: "Provisórias de venda com entradas por mês e envelhecimento",
    porque:
      "elas apareciam como um bloco sem idade, e sem ponte para a matrícula real pareciam um problema eterno; a idade é o que transforma isso numa fila com prazo",
    presente: () =>
      contem(
        dashboard,
        "vcgProvisionalSaleRecords",
        "vcgProvisionalAging",
        "Por que não existe uma contagem de “tratadas”",
        "exportProvisionalSalesExcel",
      ),
  },
  {
    area: "Implantação",
    nome: "Cliente cadastrado deixa de ser contado como sem cadastro",
    porque:
      "o rótulo decidia só pelo nome na O.S., e 43 de 48 implantações VCG caíam nele; a base comercial resolve quando traz um cliente de verdade com a ligação em serviço — existir na base não prova, porque 47% das matrículas estão lá com nome genérico",
    presente: () =>
      contem(
        dashboard,
        "validCustomer || isTreatedConsultaCliente(consulta)",
        "UNTREATED_CONNECTION_STATUSES",
        "NON_BILLING_SUB_CATEGORIES.has(consulta.subCategory)",
      ),
  },
  {
    area: "Faturamento",
    nome: "A situação real de cada faturável, cruzada com o Consulta Cliente",
    porque:
      "das 29 apuradas em set/26, 8 eram Social e 12 provisórias — 18 apareciam como faturáveis e não apareciam em lugar nenhum como Social ou a tratar",
    presente: () =>
      contem(
        dashboard,
        "function faturableStatus(",
        '"Consulta Cliente"',
        // O card mostra Faturadas, Social (a regra das Implantações) e Backlog.
        "a mesma regra das Implantações",
        "Sem base de consulta",
      ),
  },
  {
    area: "Faturamento",
    nome: "Cada matrícula do Backlog da venda faturável traz o motivo de ainda não ter faturado",
    porque:
      "o Backlog dizia 44 sem dizer se a matrícula já tinha implantação finalizada, estava paralisada ou nem tinha O.S. — sem o motivo não dá para saber o que tratar",
    presente: () =>
      contem(
        dashboard,
        "function backlogReason(",
        "function implantationTrailByConnection(",
        "function FaturableBacklogReasons(",
        "Por que o Backlog ainda não faturou",
        '"Motivo de ainda não ter faturado"',
        "installedAt: parseDate(val(row, \"Instalado em\")),",
      ),
  },
  {
    area: "Faturamento",
    nome: "O Backlog da venda faturável abre em Pendente de Implantação, Pendente de Tratativa e Aguardando faturamento",
    porque:
      "o Backlog era um número só, e matrícula sem implantação finalizada aparecia nele como se estivesse pronta para faturar; agora cada matrícula cai numa etapa (sem implantação finalizada; implantada mas sem nome válido, inativa ou provisória; ou tudo certo) e as três somam o Backlog (pedido do usuário, 07/10/2026)",
    presente: () =>
      contem(
        dashboard,
        "function backlogStageCounts(",
        "function BacklogStages(",
        '{ key: "pendingImplantation", label: "Pendente de Implantação" }',
        '{ key: "pendingTreatment", label: "Pendente de Tratativa" }',
        '{ key: "awaitingBilling", label: "Aguardando faturamento" }',
        '"Situação do Backlog"',
        "etapas do Backlog",
      ),
  },
  {
    area: "Faturamento",
    nome: "Matrícula com desdobro segue contando como venda faturável (o painel só diz quantas são)",
    porque:
      "o desdobro (coluna Serviço adicionais resposta preenchida com alguma frase ou serviço, em qualquer O.S. da matrícula; campo vazio é sem desdobro) chegou a tirar a matrícula das faturáveis (45), e o usuário pediu para voltar à contagem anterior (07/10/2026: volte para quando os faturáveis eram 62); hoje ela conta nas faturáveis e nas implantações, e a Auditoria e o Excel das faturáveis só dizem quantas têm desdobro",
    presente: () =>
      contem(
        dashboard,
        'const DESDOBRO_MATRICULA_FLAG = "__DESDOBRO_MATRICULA";',
        "function markDesdobroMatriculas(",
        "function isDesdobroResponse(",
        "function connectionsWithDesdobro(",
        "const faturablesWithDesdobro = new Set(",
        'label="Faturáveis com desdobro"',
      ),
  },
  {
    area: "Visual e navegação",
    nome: 'Os dois cards da venda faturável se chamam "Base Faturável"',
    porque:
      'o usuário pediu (07/10/2026) que o card "Venda Faturável" passasse a se chamar "Base Faturável", com o mesmo resumo embaixo (Faturadas, Social, Backlog em etapas, Venda e Tratativa cadastral)',
    presente: () =>
      contem(
        dashboard,
        'label="Base Faturável"',
        'indicator: "Base Faturável: Faturadas + Social + Troca de titularidade + Backlog"',
        'indicator: "Base Faturável (Cadastro VCG): Faturadas + Social + Troca de titularidade + Backlog"',
      ),
  },
  {
    area: "Visual e navegação",
    nome: "Árvore dos termos na aba Termos, no lugar dos três cards Termos aplicados, Serviços e VCG",
    porque:
      "o usuário pediu (06/10/2026) uma árvore dos termos igual à das implantações — TERMOS → Serviços e VCG → Faturado, Aguardando no prazo, Aguardando vencido, Sem Status, Cancelado e Isento, com o '+' por cidade — e, em 14/10/2026, que os cards virassem árvore e a aba Árvore saísse; ela só reúne as mesmas listas dos cards da aba Termos, então bate com eles",
    presente: () =>
      contem(
        dashboard,
        "<TermTreeView",
        'label="TERMOS APLICADOS"',
        "const termTreeFront = (",
        'indicator: "Árvore dos termos"',
      ) &&
      (() => {
        // A seção "Produção do período" da aba Termos não tem mais os três cards.
        const inicio = dashboard.indexOf('id="terms-production-title"');
        const fim = dashboard.indexOf("<Panel", inicio);
        return inicio > 0 && fim > inicio && !dashboard.slice(inicio, fim).includes("<KpiCard");
      })(),
  },
  {
    area: "Faturamento",
    nome: "A aba Árvore foi retirada: as árvores ficam nas abas (implantações em Vendas e Implantação, termos em Termos)",
    porque:
      "o usuário pediu (14/10/2026): 'pode retirar a aba árvore do painel pois não é mais necessária'. As árvores seguem, cada uma na aba do seu assunto, com os mesmos números dos cards",
    presente: () =>
      !dashboard.includes('value="arvore"') &&
      !dashboard.includes('title="Árvore das implantações"') &&
      contem(dashboard, "data-implantation-summary-tree", "<TermTreeView"),
  },
  {
    area: "Faturamento",
    nome: "Árvore das vendas no lugar dos quatro cards: Total → Comercial e Base Faturável → Faturadas, Social e Backlog (com as etapas), e Outros Canais à parte",
    porque:
      "o usuário pediu (14/10/2026): 'Transforme esses cartões em árvore'. É a árvore dos cards (Total de vendas, Venda comercial, Base Faturável, Venda Outros Canais), não a árvore dos faturáveis retirada em 05/10/2026 (aquela cruzava a venda com a implantação, e a venda do Comercial sai com matrícula provisória, que não cruza)",
    presente: () =>
      contem(
        dashboard,
        "<SalesTreeView",
        "lesteSalesTree(model.salesTree) : model.salesTree}",
        "buildSalesTree({",
        'indicator: "Árvore das vendas"',
      ),
  },
  {
    area: "Faturamento",
    nome: "Social da venda faturável é a mesma regra das Implantações",
    porque:
      "a venda e a implantação diziam coisas diferentes: 41 vendas que não faturaram já estavam como Social na árvore de implantação (a regra continua a das Implantações mesmo com a árvore das vendas retirada)",
    presente: () =>
      contem(
        dashboard,
        "function socialConnectionSet(",
        "const socialFaturableConnections = socialConnectionSet(",
        "Social (Consulta Cliente, O.S. ou Cadastro)",
        "if (\n    socialElsewhere ||",
      ) && !dashboard.includes("serviceAvulsoSocialConnectionSet"),
  },
  {
    area: "Faturamento",
    nome: "O Social do card Base Faturável abre em onde está (implantadas no período, ou fora), sem mudar número",
    porque:
      "o card dizia Social 37 e as Implantações da VCG só 26, e a conta 'não fechava': os dois medem universos diferentes (as 60 faturáveis, implantadas ou não, contra as implantações do período); o usuário escolheu só mostrar a divisão, não pôr o resto no Backlog (Social é cliente isento, não fila de cobrança)",
    presente: () =>
      contem(
        dashboard,
        "<SocialSplitNote",
        "function isSocialImplantation(",
        "socialInImplantationByConnection",
        '"Social: onde está"',
        "Base Faturável: divisão do Social",
      ),
  },
  {
    area: "Faturamento",
    nome: "Cada venda e cada tratativa cadastral cai numa caixinha: Faturadas, Social ou Backlog",
    porque:
      "o card dizia 45 vendas e 15 tratativas cadastrais sem dizer em qual caixinha estavam — o número ficava solto, e a conta das Faturadas (16) não dava para conferir contra o Serviço Avulso",
    presente: () =>
      contem(
        dashboard,
        "function faturableBox(",
        "function faturableKindBoxes(",
        "function FaturableKindLine(",
        "data-faturable-boxes",
        "Base Faturável: caixinhas por tipo",
        '"Cobrança — referência"',
        "Caixinha: {",
      ),
  },
  {
    area: "Faturamento",
    nome: "A repartição das matrículas faturáveis soma o total",
    porque:
      "a parcela do Forms era inclusiva ao lado de duas exclusivas: 18 + 11 + 5 dava 34 para um total de 29, e o Resumo do Excel dizia 18 no Forms enquanto a aba de detalhe trazia 13 com essa fonte",
    presente: () =>
      contem(
        dashboard,
        "const vcgFaturableFormsOnly = [...vcgFaturableFormKeys].filter(",
        "model.vcgFaturableFormsOnly",
        '{ Indicador: "Só no Forms", Valor: model.vcgFaturableFormsOnly },',
        "exclusivas entre si e somam o total",
      ),
  },
  {
    area: "Implantação",
    nome: "Cards de implantação abrem a contagem em Serviços e VCG",
    porque:
      "Faturadas, Social, Backlog e sem cadastro davam só o total; saber quanto era de cada frente exigia rolar até o painel de baixo, onde os números vêm junto com valor — que é outra pergunta",
    presente: () =>
      contem(
        dashboard,
        "function FrontSplit({",
        "services={model.realizedBillingServices.billed}",
        "services={model.realizedBillingServices.backlog}",
        "vcg={model.realizedBillingVcg.withoutRegistration}",
      ),
  },
  {
    area: "Faturamento",
    nome: "Total, futuros e liberados como três cards que fecham a conta",
    porque:
      "a seção mostrava 140 e 116 e deixava o terceiro número como nota de rodapé; quem lia tinha de subtrair de cabeça para saber o que ainda não pode ser cobrado",
    presente: () =>
      contem(
        dashboard,
        'label="Total faturáveis"',
        'label="Faturáveis futuros"',
        "termBillableWithinDeadlineForecast",
        "exportUpcomingTermsExcel",
        "Os três cards ao lado somam este total",
      ),
  },
  {
    area: "Faturamento",
    nome: "A matriz de ciclo usa a mesma precedência dos cards de situação",
    porque:
      "a matriz classificava o isento aguardando como AGUARDANDO e os cards como ISENTO; as duas telas discordavam sobre os mesmos termos, e o dado dá razão ao isento — 1 em 230 dos que faturaram em set/26 tinha marca de isenção",
    presente: () =>
      contem(
        dashboard,
        'if (record.nonBillable) return "exempt";\n  if (record.status === "Aguardando comparecimento") return "waiting";',
      ),
  },
  {
    area: "Faturamento",
    nome: "Cancelado e isento em colunas separadas na matriz de ciclo",
    porque:
      "os dois viviam somados numa coluna só, e o quadro não dizia quanto do total aplicado era ordem encerrada e quanto era termo que não fatura",
    presente: () =>
      contem(
        dashboard,
        'if (record.status === "Cancelado") return "cancelled";',
        'if (record.nonBillable) return "exempt";',
      ),
  },
  {
    area: "Faturamento",
    nome: "Liberados para faturar, separados de quem ainda tem prazo",
    porque:
      "a fila inteira conta quem ainda está nos 10 dias de comparecimento, e desse cliente não há o que cobrar; vencido e sem status chegam à lista por motivos diferentes e aparecem separados",
    presente: () =>
      contem(
        dashboard,
        'label="Liberados para faturar"',
        "termBillableReleased",
        "termBillableExpired",
        "termBillableNoStatus",
        "exportReleasedTermsExcel",
        '"Por que está liberado"',
      ),
  },
  {
    area: "Faturamento",
    nome: "Excel das matrículas únicas faturáveis, com a fonte de cada uma",
    porque:
      "o card dá o total e a repartição; a lista é o que permite ir atrás delas, e a fonte de cada matrícula é o que deixa conferir parcela por parcela",
    presente: () =>
      contem(
        dashboard,
        "exportFaturableMatriculasExcel",
        '"Matriculas_Faturaveis"',
        "vcgFaturableRecords",
        '"Nas duas fontes"',
      ),
  },
  {
    area: "Faturamento",
    nome: "Baixar Excel direto dos cards de Backlog e Clientes sem cadastro",
    porque:
      "o número sozinho não é acionável; a lista sai com o motivo da não conciliação, que é o que diz o que conferir em cada matrícula",
    presente: () =>
      contem(
        dashboard,
        "exportImplantationStatusExcel",
        '"Motivo da não conciliação": reconciliation?.reason',
      ) &&
      (dashboard.match(/void exportImplantationStatusExcel\(/g) ?? []).length ===
        2,
  },
  {
    area: "Faturamento",
    nome: "Card de termos mostrando mês de calendário e ciclo 21 a 20",
    porque:
      "o card contava 01 a 30/09 e a matriz ao lado contava 21/08 a 20/09; como a negociação se concentra na virada do ciclo, o mesmo faturamento aparecia com dois totais e parecia erro",
    presente: () =>
      contem(
        dashboard,
        "billingCycleRangeLabel",
        "termCycleBilledInPeriod",
        "No ciclo 21 a 20 ·",
        "mês de calendário, do dia 1 ao último",
      ),
  },
  {
    area: "Faturamento",
    nome: "Árvore de termos dizendo qual eixo fixa",
    porque:
      "a árvore do faturamento ocorrido fixa o mês de faturamento e varia a aplicação; a legenda diz isso para a leitura não se confundir com a aplicação",
    // A árvore verde (fixava a aplicação) saiu em 14/10/2026; a azul (fixa o faturamento) ficou, com
    // a legenda "de que mês veio a aplicação".
    presente: () =>
      contem(dashboard, "de que mês veio a aplicação") &&
      !dashboard.includes("em que mês saiu o faturamento"),
  },
  {
    area: "Faturamento",
    nome: "Contador de termos nomeado pelo que calcula",
    porque:
      "a conta é de desigualdade (“outro mês”), não de mês posterior; o nome antigo prometia uma ordem que ela não garante",
    presente: () =>
      contem(dashboard, "termAppliedBilledOtherMonth") &&
      !dashboard.includes("const termAppliedBilledLaterMonth"),
  },

  {
    area: "Layout dos cards",
    nome: "Grade de cinco nunca passa por quatro colunas",
    porque:
      "4+1 deixa um card sozinho na segunda linha, o arranjo mais feio possível; vai de 3+2 direto para cinco",
    presente: () =>
      /@media \(min-width: 960px\)[\s\S]*?\.dashboard-kpi-grid\[data-cards="5"\][\s\S]*?repeat\(3,/.test(
        css,
      ) &&
      /@media \(min-width: 1280px\)[\s\S]*?\.dashboard-kpi-grid\[data-cards="5"\][\s\S]*?repeat\(5,/.test(
        css,
      ),
  },
  {
    area: "Layout dos cards",
    nome: "Cards de faturamento de termos empilhados em largura total",
    porque:
      "lado a lado, o card azul espremia a nota do ciclo 21 a 20 em seis linhas",
    presente: () =>
      !dashboard.includes('<div className="grid gap-3 lg:grid-cols-2">'),
  },

  {
    area: "Faturamento",
    nome: "Snapshot do Serviço Avulso escolhido numa função só",
    porque:
      "somar dois snapshots da mesma referência dobraria o faturamento sem nenhum aviso na tela; com a regra extraída, uma rubrica nova do mesmo arquivo passa por ela em vez de reescrevê-la",
    // Uma chamada hoje, a da água — a aba de esgoto foi retirada para
    // reconfiguração. A definição usa "= (" e não entra nesta contagem.
    presente: () =>
      contem(dashboard, "const latestServiceAvulsoSnapshot = (") &&
      (dashboard.match(/latestServiceAvulsoSnapshot\(/g) ?? []).length === 1,
  },

  // --- Layout dos cards --------------------------------------------------
  {
    area: "Layout dos cards",
    nome: "Cards em colunas de 1fr, sem flex-grow",
    porque:
      "com flex-grow o card órfão da última linha esticava — 992px ao lado de 239px em 1024px de tela",
    presente: () =>
      /\.dashboard-kpi-grid \{[^}]*repeat\(1, minmax\(0, 1fr\)\)/.test(css) &&
      !/\.dashboard-kpi-grid \{[^}]*flex/.test(css),
  },
  {
    area: "Layout dos cards",
    nome: "data-cards limitando as colunas à quantidade de cards",
    presente: () =>
      contem(css, '[data-cards="2"]', '[data-cards="3"]', '[data-cards="5"]'),
  },
  {
    area: "Layout dos cards",
    nome: "Implantação com a grade de quatro colunas (a aba Vendas virou árvore e o card do faturamento saiu da grade, em 14/10/2026)",
    presente: () =>
      (dashboard.match(/dashboard-kpi-grid-quad grid gap-3/g) ?? []).length === 1,
  },
  {
    area: "Layout dos cards",
    nome: "Resumo com três indicadores em cima e dois valores embaixo",
    // Na Leste sem venda no período o Total de vendas some e a faixa de cima fica com dois (07/12/2026).
    presente: () => contem(dashboard, 'data-cards={showSales ? "3" : "2"}', 'data-cards="2"'),
  },
  {
    area: "Layout dos cards",
    nome: "Indicadores de cada frente em duas colunas",
    presente: () =>
      /\.front-status-metrics \{[^}]*repeat\(2, minmax\(0, 1fr\)\)/.test(css),
  },
  {
    area: "Layout dos cards",
    nome: "Ranking por cidade como penúltimo painel da aba",
    presente: () =>
      dashboard.indexOf('title="Ranking de implantações por cidade"') >
        dashboard.indexOf('title="Situação das implantações finalizadas"') &&
      dashboard.indexOf('title="Ranking de implantações por cidade"') <
        dashboard.indexOf('title="Implantações Social por cidade"'),
  },
  {
    area: "Layout dos cards",
    nome: "Card de faturamento sem o detalhamento que desalinhava a faixa",
    presente: () =>
      !/detail=\{[\s\S]{0,200}Implantações de outros meses/.test(dashboard),
  },
];

test("todas as melhorias entregues continuam no painel", () => {
  const ausentes = MELHORIAS.filter((item) => !item.presente()).map((item) =>
    [item.area, item.nome, item.porque && `— ${item.porque}`]
      .filter(Boolean)
      .join(" · "),
  );

  assert.deepEqual(
    ausentes,
    [],
    `Melhoria(s) que sumiram do painel:\n  ${ausentes.join("\n  ")}\n\n` +
      "Se a remoção foi de propósito, tire a linha correspondente de " +
      "tests/melhorias-entregues.test.mjs no mesmo commit.",
  );
});

test("o inventário cobre as cinco áreas e não tem nome repetido", () => {
  const nomes = MELHORIAS.map((item) => item.nome);
  assert.equal(new Set(nomes).size, nomes.length, "há melhoria repetida");

  const areas = [...new Set(MELHORIAS.map((item) => item.area))];
  // A ordem é a de primeira aparição na lista. "Implantação" nasceu quando os
  // cards da seção passaram a abrir a contagem por frente: agrupá-la em
  // "Faturamento" diria que é sobre cobrança, e é sobre quantas foram feitas.
  assert.deepEqual(areas, [
    "Produção",
    "Visual e navegação",
    "Faturamento",
    "Implantação",
    "Layout dos cards",
  ]);
});
