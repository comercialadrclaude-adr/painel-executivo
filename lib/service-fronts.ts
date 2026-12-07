// Frente de serviço de cada equipe. A mesma tabela do projeto Pós-Corte
// (aba "Frente de Serviço", planilha de amostra de 29/09/2026): a
// Nomenclatura é o PREFIXO do campo Recurso da atividade e a Frente é o nome
// exibido. A comparação ignora caixa e, havendo mais de um prefixo que casa,
// vale o mais longo. Sem correspondência a equipe fica em "Não mapeada" — o
// painel não inventa frente; para classificar uma equipe nova, acrescente o
// prefixo aqui.
//
// Nomenclaturas novas (pedido do usuário, 21/10/2026, com o "Arquivo Logins Equipes -
// Interior"): algumas equipes mudaram de nome e a tabela ganhou os prefixos novos. Os
// ANTIGOS ficam, porque os arquivos de meses anteriores ainda trazem os nomes de antes:
//   RIOCERIN (Corte e Religa)             → RIOCRSIN  (Corte - Religa)
//   RIOPCRIN (Pós Corte)                  → RIOPCDIN  (Pós Corte; as equipes "CRIAR" também)
//   RIOPCRNT (Recuperação de Cortados)    → RIORCDIN e RIORCSIN (Recuperação de Cortados; veja abaixo)
// A frente de cada prefixo novo é o "Tipo de serviço executado" do arquivo: CORTE E RELIGA
// (Corte - Religa) e PÓS CORTE (Pós Corte). O que não mudou no arquivo não foi mexido.
// RIORCDIN e RIORCSIN ficaram em Fiscalização de 21/10/2026 até 04/12/2026, pela coluna
// FISCALIZAÇÃO do arquivo; em 04/12/2026 o usuário mandou a lista "Equipes Recuperação de
// cortados" (RIORCDIN-001 a 005, RIORCSIN-017 e 018): "Inclua essas equipes que são de
// Recuperação de Cortados entre as frentes no Interior Lagos". Agora são Recuperação de Cortados.
//
// Equipes da Interior Leste (pedido do usuário, 03/12/2026, com o "Grupo de equipe x Projetos"):
// os 11 grupos de equipe da Leste (sufixo LT/NT) entram com a frente do próprio arquivo (coluna
// "Projeto Frente Descrição"). Nenhum deles existia na tabela nem casa com um prefixo da Interior
// Lagos, então os números da Lagos não mudam; ficam prontos para o botão Lagos × Leste. O "Arquivo
// Logins Equipes - Interior" que veio junto não trouxe prefixo novo (RIOCRSIN, RIOPCDIN, RIORCDIN e
// RIORCSIN já estavam aqui, com a frente certa), então nada dele foi mexido.

export const NOT_MAPPED_FRONT = "Não mapeada";

const SERVICE_FRONT_TABLE: [string, string][] = [
  ["RIOCOBIN", "Cobrança"],
  ["RIOCERIN", "Corte - Religa"],
  ["RIOCERLG", "Corte - Religa"],
  ["RIOCRSIN", "Corte - Religa"],
  ["RIOCERB1", "Corte - Religa B1"],
  ["RIOEGCIN", "Esgoto"],
  ["RIOEGCTIN", "Esgoto"],
  ["RIOEGCTL", "Esgoto"],
  ["RIOEGCTLG", "Esgoto"],
  ["RIOCSSIN", "Fiscalização"],
  ["RIOFSCIN", "Fiscalização"],
  ["RIOFSCLG", "Fiscalização"],
  ["RIOFSCB1", "Fiscalização B1"],
  ["RIORCDIN", "Recuperação de Cortados"],
  ["RIORCSIN", "Recuperação de Cortados"],
  ["RIOLTRIN", "Leitura"],
  ["RIOLTRLG", "Leitura"],
  ["RIOLTRLIN", "Leitura"],
  ["RIOLTRLL", "Leitura"],
  ["RIOLTRLLG", "Leitura"],
  ["RIOLTRLLIN", "Leitura"],
  ["RIOMLTIN", "Manutenção"],
  ["RIOMLTLG", "Manutenção"],
  ["RIOMLTTIN", "Manutenção"],
  ["RIOMLTTL", "Manutenção"],
  ["RIOMLTTLG", "Manutenção"],
  ["RIOMNTIN", "Manutenção"],
  ["RIOMNTLG", "Manutenção"],
  ["RIOCPATL", "Operação"],
  ["RIOOPEIN", "Operação"],
  ["RIOOPELG", "Operação"],
  ["RIOOVAIN", "Operação"],
  ["RIOPAVIN", "Pavimentação"],
  ["RIOPAVLG", "Pavimentação"],
  ["RIOPAVTIN", "Pavimentação"],
  ["RIOPAVTL", "Pavimentação"],
  ["RIOPAVTLG", "Pavimentação"],
  ["RIOPCRIN", "Pós Corte"],
  ["RIOPCRTIN", "Pós Corte"],
  ["RIOPCDIN", "Pós Corte"],
  ["RIORECIN", "Recadastro"],
  ["RIORECLG", "Recadastro"],
  ["RIOPCRNT", "Recuperação de Cortados"],
  ["RIOCOMIN", "Serviços - Comerciais"],
  ["RIOCPAIN", "Serviços"],
  ["RIOCPATIN", "Serviços"],
  ["RIOPROIN", "Serviços"],
  ["RIOCSSLG", "Setorizada"],
  ["RIOSETIN", "Setorizada"],
  ["RIOSETLG", "Setorizada"],
  ["RIOSETLT", "Setorizada"],
  ["RIOSETNT", "Setorizada"],
  ["RIOSETB2", "Setorizada B2"],
  ["RIOVCGEXTIN", "VCG Rio Bonito"],
  ["RIOVCGVARTIN", "VCG Rio Bonito"],
  ["RIOVENIN", "Venda"],
  // Interior Leste (03/12/2026): frente = "Projeto Frente Descrição" do "Grupo de equipe x Projetos". Em 04/12/2026 o
  // usuário juntou frentes: "RIOCERLT = CORTE E RELIGA faça a união de Corte e Religação para Corte e Religa" e "RIOHIDTLT =
  // HIDROMETRIA faça a união de Hd deslocamento para Hidrometria".
  ["RIOCERLT", "Corte e Religa"],
  ["RIOCRSLT", "Corte e Religa"],
  ["RIOCRDLT", "Corte e Religa"],
  ["RIOCMSLT", "Corte e Religa"],
  ["RIOCMDLT", "Corte e Religa"],
  ["RIOHIDTLT", "Hidrometria"],
  ["RIOHIDTCS", "Hidrometria"],
  ["RIOHDDLT", "Hidrometria"],
  ["RIOHIDLT", "Hidrometria"],
  ["RIOFSCLT", "Fiscalização de Ativos"],
  ["RIOPCRLT", "Pós Corte"],
  ["RIOPCDLT", "Pós Corte"],
  ["RIORCDNT", "Recuperação de Cortados"],
  ["RIORCSNT", "Recuperação de Cortados"],
  // Nos arquivos de atividades da Leste (01 e 02/12/2026) a Recuperação de Cortados vem como RIORCDLT e RIORCSLT
  // (o "Grupo de equipe x Projetos" diz RIORCDNT e RIORCSNT); ficam os dois. As equipes VCG da Leste são a frente
  // "VCG Leste" (o termo delas conta em VCG, como o da VCG Rio Bonito na Lagos).
  ["RIORCDLT", "Recuperação de Cortados"],
  ["RIORCSLT", "Recuperação de Cortados"],
  ["RIOVCGEXTLT", "VCG Leste"],
  ["RIOVCGVENLT", "VCG Leste"],
  ["RIOVCGCALTLT", "VCG Leste"],
  // Também implantam pelo VCG na Leste (decisão do usuário, 03/12/2026).
  ["RIOVCGVARTLT", "VCG Leste"],
  ["RIOVCGIAGLT", "VCG Leste"],
  // Frentes que o usuário deu em 04/12/2026: "RIOTDLT, STDLT e STSLT = SETORIZADA" (nos arquivos: RIOSTDLT e RIOSTSLT) e
  // "RIOGCLT = GRANDES CLIENTES" (nos arquivos: RIOGCLLT e RIOGCLLNT).
  ["RIOTDLT", "Setorizada"],
  ["RIOSTDLT", "Setorizada"],
  ["RIOSTSLT", "Setorizada"],
  ["RIOGCLT", "Grandes Clientes"],
  ["RIOGCLLT", "Grandes Clientes"],
  ["RIOGCLLNT", "Grandes Clientes"],
  // As que estavam em "Não mapeada", pelo que as O.S. delas executam nas atividades da Leste de jan a nov/26 (pedido do
  // usuário, 04/12/2026: "encontre um padrão nas ordens de serviços executadas e aloque se der em alguma frente"). Onde já
  // havia uma frente para o mesmo serviço, vale ela; três frentes são novas: Combate a Perdas (geofonamento), Corregedoria e
  // Triagem. Ficaram sem frente as que não mostram padrão (RIOCADCS, RIOLAB, RIOOFC, RIOESF…) ou têm 1 ou 2 O.S.
  // Repavimentação de calçada e de asfalto e reaterro de vala:
  ["RIOCALTLT", "Pavimentação"],
  ["RIOCALTIN", "Pavimentação"],
  ["RIOCALTB1", "Pavimentação"],
  ["RIOCALTB2", "Pavimentação"],
  ["RIOAFQTLT", "Pavimentação"],
  ["RIOAFQTB1", "Pavimentação"],
  ["RIOAFQTNT", "Pavimentação"],
  ["RIOAFQTIN", "Pavimentação"],
  ["RIOAFQLT", "Pavimentação"],
  ["RIOPAVEXTTLT", "Pavimentação"],
  ["RIOPAVEXTTB2", "Pavimentação"],
  ["RIOCABLT", "Pavimentação"],
  // Verificação cadastral, religação e vistoria de imóvel (como a RIOCOMIN da Lagos):
  ["RIOCOMLT", "Serviços - Comerciais"],
  // Vendas factíveis (113001/213001):
  ["RIOCMMCM", "Venda"],
  // Reparo de cavalete, ramal, rede e adutora, solda, sondagem, vazamento geofonado:
  ["RIOMNTLT", "Manutenção"],
  ["RIOMNTB1", "Manutenção"],
  ["RIOMNTB2", "Manutenção"],
  ["RIOMLTLT", "Manutenção"],
  ["RIOMLHLT", "Manutenção"],
  ["RIOMLHCS", "Manutenção"],
  ["RIOMTP", "Manutenção"],
  ["RIORVGTLT", "Manutenção"],
  ["RIORVGTB1", "Manutenção"],
  ["RIORVGTB2", "Manutenção"],
  ["RIORVGTNT", "Manutenção"],
  ["RIORVGTCS", "Manutenção"],
  ["RIORVGB2", "Manutenção"],
  // Entrega de comunicado e de contas, leitura:
  ["RIOLTRLT", "Leitura"],
  // Caminhão pipa e verificação de falta de água e de pressão baixa (como a RIOCPATLT da Leste):
  ["RIOCPALT", "Operação"],
  ["RIOCPATCS", "Operação"],
  ["RIOSALLT", "Operação"],
  ["RIOMNBLT", "Operação"],
  ["RIOMNBLLT", "Operação"],
  ["RIOOPENT", "Operação"],
  // Manutenção de esgoto e verificação de rede de esgoto:
  ["RIOESGLT", "Esgoto"],
  ["RIOESGTNT", "Esgoto"],
  ["RIOESGTCS", "Esgoto"],
  // Vistoria de recadastro:
  ["RIORECTLT", "Recadastro"],
  // Cobrança (negociação e visita) e corte por débito:
  ["RIOCOBLT", "Cobrança"],
  // Verificação cadastral e corte (como a RIOPROIN da Lagos) e implantação de ligação de água fora do VCG:
  ["RIOPROGLT", "Serviços"],
  ["RIOPROGNT", "Serviços"],
  ["RIOIACLT", "Serviços"],
  ["RIOIAGTLT", "Serviços"],
  // Extensão de rede de água:
  ["RIOEXTTLT", "Extensão de Rede"],
  // Frentes novas: análise para combate a perdas (geofonamento e varredura), corregedoria e triagem de serviços.
  ["RIOAPGLT", "Combate a Perdas"],
  ["RIOAPGNT", "Combate a Perdas"],
  ["RIOAPGB1", "Combate a Perdas"],
  ["RIOAPGB2", "Combate a Perdas"],
  ["RIOAPGCS", "Combate a Perdas"],
  ["RIOVOPLT", "Combate a Perdas"],
  ["RIOVOPIN", "Combate a Perdas"],
  ["RIOVOPB1", "Combate a Perdas"],
  ["RIOVOPB2", "Combate a Perdas"],
  ["RIOVOPCS", "Combate a Perdas"],
  ["RIOVOPNT", "Combate a Perdas"],
  ["RIOGEONT", "Combate a Perdas"],
  ["RIOCCOLT", "Corregedoria"],
  ["RIOCORLT", "Corregedoria"],
  ["RIOCORNT", "Corregedoria"],
  ["RIOCORCS", "Corregedoria"],
  ["RIOCORB1", "Corregedoria"],
  ["RIOCORB2", "Corregedoria"],
  ["RIOTRVLT", "Triagem"],
  ["RIOTRVTLT", "Triagem"],
  // Equipes de fora do Interior que vieram fazer serviços na Lagos (pedido do usuário, 07/12/2026: "RIOCOBB1-040, RIOCOBB1-057,
  // RIOGCLNT-005, RIOGCLNT-006, RIOGCLNT-008. Vamos mapear essas equipes no painel da lagos também. Não são daqui mas vieram
  // fazer serviços aqui. Pode atrelar a suas frentes"): a frente é a do nome, como as equipes parecidas da tabela (RIOCOBIN e
  // RIOCOBLT são Cobrança; RIOGCLLT e RIOGCLLNT, Grandes Clientes). Nenhuma é VCG: o termo delas conta em Serviços.
  ["RIOCOBB1", "Cobrança"],
  ["RIOGCLNT", "Grandes Clientes"],
];

// Do prefixo mais longo para o mais curto: o primeiro que casa vence.
const SERVICE_FRONT_PREFIXES = [...SERVICE_FRONT_TABLE].sort(
  (a, b) => b[0].length - a[0].length || (a[0] < b[0] ? -1 : 1),
);

export function serviceFrontForTeam(team: string) {
  const resource = String(team ?? "").trim().toUpperCase();
  if (resource)
    for (const [prefix, front] of SERVICE_FRONT_PREFIXES)
      if (resource.startsWith(prefix)) return front;
  return NOT_MAPPED_FRONT;
}

// A frente do termo em duas colunas — Serviços ou VCG — também é decidida pela
// equipe que o aplicou, pela MESMA tabela acima (e não pelo código do serviço
// aplicado). Assim o card VCG e a linha "VCG Rio Bonito" da tabela por frente
// de serviço são sempre o mesmo número. Equipe sem prefixo cadastrado conta em
// Serviços e aparece como "Não mapeada" na tabela.
// A Recuperação de Cortados como frente própria dos Termos, separada de Serviços (pedido do usuário, 04/12/2026: "No
// painel da lagos, Separe do time de serviços o que for de Recuperação de cortados e abra essa nova frente na árvore e no
// resumo da tela inicial"). O termo dela continua sendo de Serviços em termFrontForTeam (Serviços × VCG); a separação é
// só na árvore dos termos e nas linhas de Termos do Resumo.
export const RECOVERY_FRONT = "Recuperação de Cortados";
export function isRecoveryTeam(team: string) {
  return serviceFrontForTeam(team) === RECOVERY_FRONT;
}

export function termFrontForTeam(team: string): "Serviços" | "VCG" {
  return serviceFrontForTeam(team).startsWith("VCG") ? "VCG" : "Serviços";
}

export type TermsByServiceFront = {
  name: string;
  count: number;
};

// Conta uma equipe por termo aplicado. As linhas somam exatamente a
// quantidade de termos recebida: nenhuma equipe sai da conta, as sem frente
// ficam juntas em "Não mapeada" (sempre por último) e vêm listadas à parte
// para quem precisar acrescentar o prefixo.
export function groupTermsByServiceFront(teams: string[]) {
  const counts = new Map<string, number>();
  const unmappedTeams = new Set<string>();
  teams.forEach((team) => {
    const front = serviceFrontForTeam(team);
    counts.set(front, (counts.get(front) ?? 0) + 1);
    if (front === NOT_MAPPED_FRONT)
      unmappedTeams.add(String(team ?? "").trim() || "sem equipe");
  });
  const fronts: TermsByServiceFront[] = [...counts]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => {
      if ((a.name === NOT_MAPPED_FRONT) !== (b.name === NOT_MAPPED_FRONT))
        return a.name === NOT_MAPPED_FRONT ? 1 : -1;
      return b.count - a.count || a.name.localeCompare(b.name, "pt-BR");
    });
  return { fronts, unmappedTeams: [...unmappedTeams].sort() };
}
