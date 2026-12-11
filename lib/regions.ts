// Interior Lagos × Interior Leste (pedido do usuário, 03/12/2026): o mesmo painel serve às duas regiões, com um
// botão no cabeçalho. O usuário conecta UMA pasta ("Dashboard Executivo Interior"); os arquivos que estão dentro de
// uma pasta chamada "Leste" (em qualquer nível, ex.: "Interior/Leste") são só da Leste, e todo o resto continua
// sendo da Lagos, como sempre foi. Cada região guarda a sua cópia dos dados no navegador e mostra só as suas cidades.

export type RegionId = "lagos" | "leste";

export const REGION_IDS: RegionId[] = ["lagos", "leste"];

export const REGION_LABELS: Record<RegionId, string> = {
  lagos: "Interior",
  leste: "Interior Leste",
};

// O texto dos botões do cabeçalho (pedido do usuário, 03/12/2026: "Coloque nos botões somente LAGOS e LESTE").
// O nome inteiro (REGION_LABELS) segue no rodapé, no título da Leste e no PDF.
export const REGION_BUTTON_LABELS: Record<RegionId, string> = {
  lagos: "INTERIOR",
  leste: "LESTE",
};

// As cores de cada painel (pedido do usuário, 03/12/2026: "Temos que diferenciar as cores de um painel para o outro. O
// interior pode deixar como está"). Desde 07/12/2026 as duas seguem o padrão de cores dos painéis dos outros setores da
// empresa (pedido do usuário, com a tabela de cores): a Lagos é o Interior (azul-marinho #102840 e azul #176B9C) e a
// Leste é ciano (#0E7482 e #16A5B8). Os gráficos e as cores das frentes (azul Serviços/Comercial, verde VCG) não mudam: a cor é a da
// "moldura" do painel (cabeçalho, abas, botões, títulos e fundo). O resto das cores de marca da Leste fica em
// app/globals.css, em [data-region-theme="leste"].
export type RegionTheme = {
  header: string;
  iconBox: string;
  icon: string;
  switchOn: string;
  switchOff: string;
  page: string;
  tabActive: string;
};
export const REGION_THEMES: Record<RegionId, RegionTheme> = {
  // Interior (padrão da empresa, 07/12/2026): faixa do topo em degradê 135° #0B2447 → #14375E → #1B4A76 e o
  // azul-marinho #102840 nas abas, botões e títulos, com o azul #176B9C.
  lagos: {
    header: "bg-[linear-gradient(135deg,#0B2447_0%,#14375E_50%,#1B4A76_100%)]",
    iconBox: "border-white/25 bg-white/10",
    icon: "text-white",
    switchOn: "bg-white text-[#102840]",
    switchOff: "text-white/80 hover:bg-white/10",
    page: "bg-[#F3F6F9]",
    tabActive:
      "data-[state=active]:border-[#102840]/10 data-[state=active]:from-[#102840] data-[state=active]:to-[#176B9C]",
  },
  // Leste (padrão da empresa, 07/12/2026): faixa do topo em degradê 135° #0E7482 → #16A5B8 e o ciano escuro
  // #0E7482 nas abas, botões e títulos.
  leste: {
    header: "bg-[linear-gradient(135deg,#0E7482_0%,#16A5B8_100%)]",
    iconBox: "border-white/25 bg-white/10",
    icon: "text-white",
    switchOn: "bg-white text-[#0E7482]",
    switchOff: "text-white/80 hover:bg-white/10",
    page: "bg-[#F3F6F9]",
    tabActive:
      "data-[state=active]:border-[#0E7482]/10 data-[state=active]:from-[#0E7482] data-[state=active]:to-[#16A5B8]",
  },
};

export type CityZone = { city: string; zone: string; aliases?: string[] };

// As cidades da Leste, lidas das atividades de 01 e 02/12/2026 ("Atividades-INT-LESTE"): a coluna Cidade traz
// São Gonçalo, Maricá, Itaboraí, Saquarema e Tanguá, e o "Código Localidade" começa com o número da zona, na mesma
// numeração da Lagos (Rio Bonito é 014 nos dois arquivos). As poucas linhas de outras cidades (Rio de Janeiro,
// Rio Bonito, São João de Meriti…) ficam fora, como na Lagos. A sexta cidade, Paquetá, veio do usuário (03/12/2026:
// "São Gonçalo, Itaboraí, Paquetá, que deve ser esse Rio A, Maricá, Saquarema e Tanguá"). Nas planilhas ela não tem cidade
// própria: vem com a localidade "RIO DE JANEIRO - A" e o BAIRRO "PAQUETA". A "RIO DE JANEIRO - A" é um pedaço grande do Rio
// (88 bairros no Serviço Avulso de dez/26: Penha, Irajá, Centro, Tijuca…), então desde 08/12/2026 Paquetá é reconhecida pelo
// bairro (pedido do usuário: "Pode corrigir a regra pelo bairro"): a leitura troca a cidade da linha do bairro PAQUETA por
// "PAQUETA" (PAQUETA_BAIRRO_KEYS em app/dashboard-client.tsx), e o resto do Rio-A fica fora. zone vazia: sem zona própria (a
// 001 é do Rio de Janeiro inteiro). aliases: outros nomes com que a cidade vem nas planilhas (hoje nenhuma cidade tem).
export const LESTE_CITY_ZONES: CityZone[] = [
  { city: "Itaboraí", zone: "9" },
  { city: "Maricá", zone: "12" },
  { city: "Paquetá", zone: "" },
  // Zona 1 - RIO DE JANEIRO (pedido do usuário, 11/12/2026: "Insira essa zona no painel da leste para trazer os dados dele
  // também!"): a localidade "RIO DE JANEIRO - A" e a zona 1 do Rio entram na Leste como "Rio de Janeiro". A linha do bairro
  // PAQUETA continua sendo Paquetá (a leitura troca a cidade antes), então Paquetá não se conta duas vezes.
  { city: "Rio de Janeiro", zone: "1", aliases: ["Rio de Janeiro - A"] },
  { city: "São Gonçalo", zone: "16" },
  { city: "Saquarema", zone: "18" },
  { city: "Tanguá", zone: "19" },
];

function plainWords(value: string) {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9]+/g, " ")
    .trim()
    .toUpperCase();
}

// Uma pasta é da Leste quando o nome dela tem a palavra "Leste" ("Leste", "Interior Leste", "LESTE 2026"…). Só as
// PASTAS contam (o último pedaço do caminho é o nome do arquivo); "Nordeste" ou "Celeste" não valem.
export function isLesteFolderName(name: string) {
  return plainWords(name).split(" ").includes("LESTE");
}

// O caminho do arquivo dentro da pasta conectada ("Interior/Leste/Atividades.xlsx"). rootName é o nome da própria
// pasta conectada: se o usuário conectar direto a pasta "Leste", todos os arquivos dela são da Leste.
export function regionOfPath(path: string, rootName = ""): RegionId {
  const folders = [rootName, ...String(path ?? "").split(/[\\/]/).slice(0, -1)];
  return folders.some((folder) => folder && isLesteFolderName(folder))
    ? "leste"
    : "lagos";
}

// A pasta de faturamento das implantações é uma só para as duas regiões (decisão do usuário, 03/12/2026: "para o
// faturamento, pode usar a mesma pasta do faturamento que o interior Lagos usa"; a pasta se chama "Faturamento"): o
// Serviço Avulso e o Faturamento Implantação trazem todas as cidades, e cada painel conta só as dele (o filtro por cidade
// das contas). Vale a pasta, fora da Leste, cujo nome tem a palavra "Faturamento" e NÃO tem "Termo(s)": a "Faturamento
// Termos" segue só da Lagos (a Leste tem o faturamento de termos próprio, na pasta dela; resposta do usuário: "Não, só
// implantação").
export function isSharedBillingPath(path: string, rootName = "") {
  if (regionOfPath(path, rootName) !== "lagos") return false;
  const folders = String(path ?? "").split(/[\\/]/).slice(0, -1);
  return folders.some((folder) => {
    const words = plainWords(folder).split(" ");
    return (
      words.includes("FATURAMENTO") &&
      !words.includes("TERMO") &&
      !words.includes("TERMOS")
    );
  });
}

// As pastas dos termos ("Status Termos" e "Faturamento Termos"): o nome tem "Termo(s)" e "Status" ou "Faturamento".
export type TermFolderKind = "status" | "billing";
export function termFolderKind(path: string): TermFolderKind | null {
  const folders = String(path ?? "").split(/[\\/]/).slice(0, -1);
  for (const folder of folders) {
    const words = plainWords(folder).split(" ");
    if (!words.includes("TERMO") && !words.includes("TERMOS")) continue;
    if (words.includes("STATUS")) return "status";
    if (words.includes("FATURAMENTO")) return "billing";
  }
  return null;
}

// O Status Termos e o Faturamento Termos também são um lugar só para as duas regiões (pedido do usuário, 07/12/2026:
// "Preciso que o painel da leste puxe o faturamento termos e o status termos do mesmo lugar que o interior. Mas, puxando
// cada um de suas zonas"): a Leste lê as pastas "Status Termos" e "Faturamento Termos" da Lagos, que trazem todas as zonas
// (coluna LOCALIDADE), e cada painel conta só as zonas dele (o filtro por cidade das contas, como no faturamento das
// implantações).
export function isSharedTermPath(path: string, rootName = "") {
  return regionOfPath(path, rootName) === "lagos" && termFolderKind(path) !== null;
}

// O Atendimento também é um lugar só (pedido do usuário, 10/12/2026: "Aqui está o caminho da pasta para que use na leste
// filtrando as cidades de lá. …\Dashboard Executivo Interior\Atendimento"): o "Analítico - acomp. de solicitação" traz os
// pedidos de todas as cidades, e cada painel conta só as dele (a Venda Outros Canais filtra pela LOCALIDADE). Vale a pasta,
// fora da Leste, cujo nome tem a palavra "Atendimento".
export function isSharedAttendancePath(path: string, rootName = "") {
  if (regionOfPath(path, rootName) !== "lagos") return false;
  const folders = String(path ?? "").split(/[\\/]/).slice(0, -1);
  return folders.some((folder) => plainWords(folder).split(" ").includes("ATENDIMENTO"));
}

// Os arquivos que o painel de cada região lê: os da região e, na Leste, também os das pastas compartilhadas (faturamento
// das implantações, Status Termos, Faturamento Termos e, desde 10/12/2026, Atendimento). As pastas de termos de dentro da Leste continuam lidas (desde
// 08/12/2026 elas trazem os termos de Paquetá, que a pasta compartilhada não tem: "Leste/Termos da Leste/Status Termos -
// Leste" e "… /Faturamento Termos - Leste"); quando a pasta compartilhada do mesmo tipo tem arquivo, só os termos de
// Paquetá delas entram na conta (lesteTermRows), para os termos das outras cidades virem de um lugar só, o mesmo do interior.
export function filesForRegion<T extends { path: string }>(
  files: T[],
  region: RegionId,
  rootName = "",
) {
  if (region !== "leste")
    return files.filter((file) => regionOfPath(file.path, rootName) === region);
  return files.filter(
    (file) =>
      regionOfPath(file.path, rootName) === "leste" ||
      isSharedBillingPath(file.path, rootName) ||
      isSharedTermPath(file.path, rootName) ||
      isSharedAttendancePath(file.path, rootName),
  );
}

// As linhas de termos (Status ou Faturamento) que a conta usa: a linha de uma pasta de termos da Leste só entra se for de
// Paquetá (a marca `paquetaFlag`, posta na leitura) ou se não houver pasta compartilhada daquele tipo (aí a pasta da Leste é
// a única fonte dos termos da Leste, como antes de 07/12/2026). Nada muda nas outras linhas.
export function lesteTermRows<T extends Record<string, unknown>>(rows: T[], paquetaFlag: string) {
  const pathOf = (row: T) => String(row.__PATH ?? "");
  const sharedKinds = new Set(
    rows.filter((row) => isSharedTermPath(pathOf(row))).map((row) => termFolderKind(pathOf(row))),
  );
  return rows.filter((row) => {
    const path = pathOf(row);
    if (regionOfPath(path) !== "leste") return true;
    const kind = termFolderKind(path);
    return kind === null || !sharedKinds.has(kind) || row[paquetaFlag] === true;
  });
}

// A região escolhida fica guardada no navegador: quem abriu na Leste volta na Leste.
export const REGION_STORAGE_KEY = "painel-executivo:regiao";

export function parseRegion(value: unknown): RegionId {
  return value === "leste" ? "leste" : "lagos";
}

// O ícone da aba de cada região (padrão de cores da empresa, 07/12/2026): favicon.svg no Interior (Lagos) e
// favicon-leste.svg na Leste. Troca só o nome do arquivo no endereço, mantendo o caminho do site.
export function regionFaviconHref(href: string, region: RegionId) {
  return href.replace(/favicon(-leste)?\.svg/, region === "leste" ? "favicon-leste.svg" : "favicon.svg");
}
