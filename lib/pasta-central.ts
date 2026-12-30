// Tipos do módulo comum dos painéis (pasta-do-painel.js, o mesmo arquivo em todos os repositórios): usa a pasta conectada
// na Central de links, acha a subpasta deste painel pelo nome e dá a data do arquivo mais recente.
import "./pasta-do-painel.js";

export interface PastaRaiz {
  kind: "directory";
  name: string;
}
export interface DataArquivo {
  quando: number;
  nome: string;
}
interface Modulo {
  CENTRAL: string;
  TEXTOS: { semPasta: string; semNavegador: string; sumiu(nome: string): string; achou(caminho: string): string; naoAchou(nome: string): string };
  suporta(): boolean;
  sumiu(erro: unknown): boolean;
  raizDaCentral(): Promise<PastaRaiz | null>;
  acha<H extends PastaRaiz>(raiz: H, painel: string): Promise<{ pasta: H; caminho: string } | null>;
  maisRecente(arquivos: Array<{ nome: string; modificado: number }>): DataArquivo | null;
  textoData(quando: number): string;
}

export const PastaDoPainel = (globalThis as unknown as { PastaDoPainel: Modulo }).PastaDoPainel;
