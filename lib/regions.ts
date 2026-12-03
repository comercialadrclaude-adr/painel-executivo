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

export function filesForRegion<T extends { path: string }>(
  files: T[],
  region: RegionId,
  rootName = "",
) {
  return files.filter((file) => regionOfPath(file.path, rootName) === region);
}

// A região escolhida fica guardada no navegador: quem abriu na Leste volta na Leste.
export const REGION_STORAGE_KEY = "painel-executivo:regiao";

export function parseRegion(value: unknown): RegionId {
  return value === "leste" ? "leste" : "lagos";
}
