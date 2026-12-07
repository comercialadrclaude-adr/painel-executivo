// Interior Lagos × Interior Leste (pedido do usuário, 03/12/2026): o mesmo painel serve às duas regiões, com um
// botão no cabeçalho. O usuário conecta UMA pasta ("Dashboard Executivo Interior"); os arquivos que estão dentro de
// uma pasta chamada "Leste" (em qualquer nível, ex.: "Interior/Leste") são só da Leste, e todo o resto continua
// sendo da Lagos, como sempre foi. Cada região guarda a sua cópia dos dados no navegador e mostra só as suas cidades.

export type RegionId = "lagos" | "leste";

export const REGION_IDS: RegionId[] = ["lagos", "leste"];

export const REGION_LABELS: Record<RegionId, string> = {
  lagos: "Interior Lagos",
  leste: "Interior Leste",
};

// aliases: outros nomes com que a cidade vem nas planilhas (a Paquetá vem como "RIO DE JANEIRO - A"). zone vazia:
// a cidade não tem zona própria (a 001 é do Rio de Janeiro inteiro, não só de Paquetá).
// O texto dos botões do cabeçalho (pedido do usuário, 03/12/2026: "Coloque nos botões somente LAGOS e LESTE").
// O nome inteiro (REGION_LABELS) segue no rodapé, no título da Leste e no PDF.
export const REGION_BUTTON_LABELS: Record<RegionId, string> = {
  lagos: "LAGOS",
  leste: "LESTE",
};

// As cores de cada painel (pedido do usuário, 03/12/2026: "Temos que diferenciar as cores de um painel para o outro. O
// interior pode deixar como está"). A Lagos fica com o azul-marinho e o verde-água de sempre; a Leste é ameixa (roxo
// escuro) com lilás. Os gráficos e as cores das frentes (azul Serviços/Comercial, verde VCG) não mudam: a cor é a da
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
  lagos: {
    header: "from-[#071F38] via-[#0B3B66] to-[#0D4B73]",
    iconBox: "border-[#17C7B5]/40 bg-[#17C7B5]/15",
    icon: "text-[#52E0D1]",
    switchOn: "bg-[#52E0D1] text-[#071F38]",
    switchOff: "text-[#52E0D1] hover:bg-white/10",
    page: "bg-[#F4F7FA]",
    tabActive:
      "data-[state=active]:border-[#0B3B66]/10 data-[state=active]:from-[#0B3B66] data-[state=active]:to-[#146B88]",
  },
  leste: {
    header: "from-[#24102F] via-[#4A1D6B] to-[#5E2A7E]",
    iconBox: "border-[#D58BE3]/40 bg-[#D58BE3]/15",
    icon: "text-[#F0B8F5]",
    switchOn: "bg-[#F0B8F5] text-[#24102F]",
    switchOff: "text-[#F0B8F5] hover:bg-white/10",
    page: "bg-[#F8F5FB]",
    tabActive:
      "data-[state=active]:border-[#4A1D6B]/10 data-[state=active]:from-[#4A1D6B] data-[state=active]:to-[#7A3A93]",
  },
};

export type CityZone = { city: string; zone: string; aliases?: string[] };

// As cidades da Leste, lidas das atividades de 01 e 02/12/2026 ("Atividades-INT-LESTE"): a coluna Cidade traz
// São Gonçalo, Maricá, Itaboraí, Saquarema e Tanguá, e o "Código Localidade" começa com o número da zona, na mesma
// numeração da Lagos (Rio Bonito é 014 nos dois arquivos). As poucas linhas de outras cidades (Rio de Janeiro,
// Rio Bonito, São João de Meriti…) ficam fora, como na Lagos. A sexta cidade, Paquetá, veio do usuário (03/12/2026:
// "São Gonçalo, Itaboraí, Paquetá, que deve ser esse Rio A, Maricá, Saquarema e Tanguá"): nas planilhas ela é a
// "RIO DE JANEIRO - A". O "RIO DE JANEIRO" sem o "- A" não é Paquetá e fica fora.
export const LESTE_CITY_ZONES: CityZone[] = [
  { city: "Itaboraí", zone: "9" },
  { city: "Maricá", zone: "12" },
  { city: "Paquetá", zone: "", aliases: ["Rio de Janeiro - A"] },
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

// Os arquivos que o painel de cada região lê: os da região e, na Leste, também os das pastas compartilhadas (faturamento
// das implantações, Status Termos e Faturamento Termos). Quando a pasta compartilhada de um tipo de termos tem arquivo, a
// pasta de mesmo tipo de dentro da Leste (a cópia anual que entreguei em 03/12/2026) deixa de ser lida, para os termos da
// Leste virem de um lugar só, o mesmo do interior.
export function filesForRegion<T extends { path: string }>(
  files: T[],
  region: RegionId,
  rootName = "",
) {
  if (region !== "leste")
    return files.filter((file) => regionOfPath(file.path, rootName) === region);
  const sharedTermKinds = new Set(
    files
      .filter((file) => isSharedTermPath(file.path, rootName))
      .map((file) => termFolderKind(file.path)),
  );
  return files.filter((file) => {
    if (regionOfPath(file.path, rootName) === "leste") {
      const kind = termFolderKind(file.path);
      return kind === null || !sharedTermKinds.has(kind);
    }
    return isSharedBillingPath(file.path, rootName) || isSharedTermPath(file.path, rootName);
  });
}

// A região escolhida fica guardada no navegador: quem abriu na Leste volta na Leste.
export const REGION_STORAGE_KEY = "painel-executivo:regiao";

export function parseRegion(value: unknown): RegionId {
  return value === "leste" ? "leste" : "lagos";
}
