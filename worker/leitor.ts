// Leitura das planilhas fora da tela (31/12/2026). Roda a MESMA parseSelectedFile do painel, em outra linha de execução: a tela
// não trava, mais de um arquivo é lido ao mesmo tempo e a memória da leitura some quando o leitor é encerrado. Nenhum dado
// sai do navegador: o arquivo vem da página e as linhas voltam para ela.
import { PARSER_VERSION, parseSelectedFile } from "../app/dashboard-client";
import type { ReaderReply, ReaderRequest } from "@/lib/leitores";

type ReaderScope = {
  XLSX?: NonNullable<Window["XLSX"]>;
  onmessage: ((event: MessageEvent<ReaderRequest>) => void) | null;
  postMessage: (reply: ReaderReply<unknown>) => void;
};
const scope = self as unknown as ReaderScope;

let library: Promise<NonNullable<Window["XLSX"]>> | null = null;
async function loadLibrary(url: string) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`SheetJS: ${response.status}`);
  // O arquivo é o mesmo que a página carrega (vendor/xlsx.full.min.js, do próprio site).
  new Function("self", "window", "module", "exports", "require", "define", `${await response.text()}\n;self.XLSX = XLSX;`)(
    scope,
    scope,
  );
  if (!scope.XLSX) throw new Error("SheetJS não carregou");
  return scope.XLSX;
}

// Avisa que abriu e com qual versão da leitura (um leitor antigo guardado pelo navegador não serve): sem este aviso a página lê os arquivos ela mesma, em vez de esperar.
scope.postMessage({ id: 0, version: PARSER_VERSION });
scope.onmessage = async ({ data }) => {
  try {
    library ??= loadLibrary(data.library);
    const parsed = await parseSelectedFile({ file: data.file, path: data.path }, await library);
    scope.postMessage({ id: data.id, parsed });
  } catch (error) {
    scope.postMessage({ id: data.id, error: error instanceof Error ? error.message : String(error) });
  }
};
