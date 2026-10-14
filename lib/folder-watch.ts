// Atualização automática do painel (pedido do usuário, 14/10/2026, "Pode fazer a opção A"): o painel
// confere a pasta do OneDrive de tempos em tempos e recarrega sozinho quando um arquivo entra, muda
// ou sai. Nada disto envia dado de planilha para fora do computador: é só a leitura local da pasta,
// que o navegador já fazia ao clicar em "Atualizar dashboard".
//
// O navegador (Chrome e Edge) não avisa quando um arquivo da pasta muda, então o painel compara uma
// "assinatura" da pasta: o caminho, o tamanho e a data de modificação de cada planilha. É a mesma
// regra que o cache já usa para decidir se um arquivo precisa ser lido de novo (tamanho e data iguais
// = reaproveita), então assinatura igual quer dizer que não há nada novo para ler.

// Planilhas e textos que o painel lê; o resto da pasta (e os temporários do Excel, "~$...") não conta.
export const isDataFileName = (name: string) =>
  /\.(xlsx|xls|xlsm|csv|txt)$/i.test(name) && !name.startsWith("~$");

type FileLike = { path: string; file: { name: string; size: number; lastModified: number } };

// A assinatura não depende da ordem em que o navegador lista os arquivos.
export function folderSignature(files: FileLike[]) {
  return files
    .filter(({ file }) => isDataFileName(file.name))
    .map(({ path, file }) => `${path}|${file.size}|${file.lastModified}`)
    .sort()
    .join("\n");
}

export type FolderScan<T> = { signature: string; files: T };

export type StableFolderChange<T> =
  | { status: "unchanged" }
  // A pasta mudou, mas ainda estava mudando (o OneDrive terminando de gravar um arquivo) ou parecia
  // vazia (pasta indisponível): não recarrega agora, tenta de novo na próxima conferência.
  | { status: "unstable" }
  | { status: "changed"; scan: FolderScan<T> };

// Só dá a mudança por boa depois que a pasta ficou igual em duas leituras seguidas, para não ler
// uma planilha pela metade enquanto o OneDrive ainda a grava. Duas leituras só acontecem quando a
// primeira já difere da carregada; sem mudança, é uma leitura só.
export async function detectStableFolderChange<T>({
  loadedSignature,
  scan,
  wait,
  settleMs,
}: {
  loadedSignature: string;
  scan: () => Promise<FolderScan<T>>;
  wait: (ms: number) => Promise<void>;
  settleMs: number;
}): Promise<StableFolderChange<T>> {
  const first = await scan();
  if (first.signature === loadedSignature) return { status: "unchanged" };
  await wait(settleMs);
  const second = await scan();
  if (second.signature === loadedSignature) return { status: "unchanged" };
  if (second.signature !== first.signature) return { status: "unstable" };
  // Pasta que tinha arquivos e de repente não tem nenhum: quase sempre é a pasta indisponível
  // (rede, OneDrive pausado), não alguém ter apagado tudo. Mantém os dados salvos.
  if (!second.signature && loadedSignature) return { status: "unstable" };
  return { status: "changed", scan: second };
}
