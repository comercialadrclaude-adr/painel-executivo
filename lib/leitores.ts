// Os leitores de planilha em segundo plano (worker/leitor.ts, gerado em public/leitor.worker.js por scripts/build-reader.mjs): quantos são, a fila e o que fazer quando um falha.

export type ReaderRequest = { id: number; file: File; path: string; library: string };
export type ReaderReply<T> = { id: number; version?: number; parsed?: T; error?: string };
type ReaderWorker = Pick<Worker, "postMessage" | "terminate" | "onmessage" | "onerror" | "onmessageerror">;

// Cada leitor usa um processador e memória própria: metade dos processadores, no máximo 3, e nunca mais que os arquivos.
export function readerCount(files: number, processors: number) {
  return Math.max(1, Math.min(files, 3, Math.floor(processors / 2) || 1));
}

/**
 * Lê os arquivos em paralelo e chama `done` a cada um. O leitor que não abre ou cai é trocado por `fallback` (a leitura na própria
 * página, como era antes), então nenhum arquivo deixa de ser lido por causa dele. Os maiores vão primeiro, para o fim não
 * ficar esperando um arquivo grande sozinho. `cancelled` é conferido entre um arquivo e outro e a cada 250 ms.
 */
export async function readInParallel<I extends { file: File; path: string }, T>({
  inputs,
  processors,
  library,
  version,
  createWorker,
  fallback,
  started,
  done,
  cancelled,
}: {
  inputs: I[];
  processors: number;
  library: string;
  version: number;
  createWorker: () => ReaderWorker;
  fallback: (input: I) => Promise<T>;
  started: (input: I) => void;
  done: (input: I, parsed: T) => Promise<void> | void;
  cancelled: () => boolean;
}) {
  const queue = [...inputs].sort((a, b) => b.file.size - a.file.size);
  let id = 0;
  // Só um arquivo por vez na página: a leitura ali trava a tela e usa a memória dela.
  let page: Promise<unknown> = Promise.resolve();
  const onPage = (input: I) => {
    const reading = page.then(() => fallback(input));
    page = reading.catch(() => undefined);
    return reading;
  };
  // O leitor avisa quando abre (id 0). Sem o aviso em 15 s, com erro ao abrir ou em outra versão da leitura, ele não serve.
  const opened = (worker: ReaderWorker) =>
    new Promise<boolean>((resolve) => {
      const timer = setTimeout(() => resolve(false), 15_000);
      const finish = (value: boolean) => {
        clearTimeout(timer);
        resolve(value);
      };
      worker.onmessage = ({ data }: MessageEvent<ReaderReply<T>>) => finish(data.version === version);
      worker.onmessageerror = () => finish(false);
      worker.onerror = (event) => {
        event.preventDefault?.();
        finish(false);
      };
    });
  const lane = async () => {
    let worker: ReaderWorker | null = null;
    try {
      worker = createWorker();
      if (!(await opened(worker))) {
        worker.terminate();
        worker = null;
      }
    } catch {
      worker = null;
    }
    try {
      for (let input = queue.shift(); input && !cancelled(); input = queue.shift()) {
        const current = input;
        started(current);
        let parsed: T | null = null;
        if (worker) {
          const reader: ReaderWorker = worker;
          const reply = await new Promise<ReaderReply<T> | null>((resolve) => {
            const request = (id += 1);
            const watch = setInterval(() => cancelled() && finish(null), 250);
            const finish = (value: ReaderReply<T> | null) => {
              clearInterval(watch);
              resolve(value);
            };
            reader.onmessage = ({ data }: MessageEvent<ReaderReply<T>>) => data.id === request && finish(data);
            reader.onerror = (event) => {
              event.preventDefault?.();
              finish(null);
            };
            reader.onmessageerror = () => finish(null);
            reader.postMessage({ id: request, file: current.file, path: current.path, library } satisfies ReaderRequest);
          });
          if (cancelled()) return;
          parsed = reply?.parsed ?? null;
          if (!parsed) {
            worker.terminate();
            worker = null;
          }
        }
        parsed ??= await onPage(current);
        if (cancelled()) return;
        await done(current, parsed);
      }
    } finally {
      worker?.terminate();
    }
  };
  await Promise.all(Array.from({ length: readerCount(inputs.length, processors) }, lane));
}
