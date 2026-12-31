// Planilha enxuta: tira do arquivo, ANTES de o SheetJS abrir, as colunas que a leitura joga fora (31/12/2026, "otimizar o máximo
// possível o carregamento dos arquivos"). O export de Atividades tem ~179 colunas e o painel guarda umas 60; o SheetJS montava
// uma célula em memória para cada uma, e isso era a maior parte do tempo.
//
// Nenhum valor é interpretado aqui: a célula que fica vai para o SheetJS byte a byte como veio, então datas, números e textos
// saem iguais. As 31 primeiras linhas ficam inteiras (é nelas que parseSelectedFile procura o cabeçalho) e a linha que só tem
// valor em coluna descartada também (ela conta no total da Auditoria). Qualquer formato inesperado devolve null e o arquivo
// segue inteiro pelo SheetJS, como sempre foi.

export const INTACT_ROWS = 31;
type ColumnTest = (header: string) => boolean;
type Bytes = Uint8Array<ArrayBuffer>;

const LT = 60, GT = 62, SLASH = 47, QUOTE = 34, SPACE = 32;
const latin = (text: string) => Uint8Array.from(text, (char) => char.charCodeAt(0));

class ByteWriter {
  private data: Bytes;
  length = 0;
  constructor(size: number) {
    this.data = new Uint8Array(Math.max(size, 1024));
  }
  add(source: Uint8Array, start: number, end: number) {
    const next = this.length + end - start;
    if (next > this.data.length) {
      const bigger = new Uint8Array(Math.max(next, this.data.length * 2));
      bigger.set(this.data.subarray(0, this.length));
      this.data = bigger;
    }
    this.data.set(source.subarray(start, end), this.length);
    this.length = next;
  }
  done() {
    return this.data.subarray(0, this.length);
  }
}

function find(data: Uint8Array, pattern: Uint8Array, from: number, end = data.length) {
  const first = pattern[0];
  for (let at = data.indexOf(first, from); at >= 0 && at + pattern.length <= end; at = data.indexOf(first, at + 1)) {
    let index = 1;
    while (index < pattern.length && data[at + index] === pattern[index]) index += 1;
    if (index === pattern.length) return at;
  }
  return -1;
}

// ---------------------------------------------------------------- .xlsx
type ZipEntry = { name: string; method: number; start: number; size: number; crc: number };

function zipEntries(bytes: Uint8Array): ZipEntry[] | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = bytes.length - 22;
  const limit = Math.max(0, end - 65535);
  while (end >= limit && view.getUint32(end, true) !== 0x06054b50) end -= 1;
  if (end < limit) return null;
  const count = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);
  if (count === 0xffff || at === 0xffffffff) return null; // zip64
  const entries: ZipEntry[] = [];
  const decoder = new TextDecoder();
  for (let index = 0; index < count; index += 1) {
    if (view.getUint32(at, true) !== 0x02014b50) return null;
    const flags = view.getUint16(at + 8, true);
    const method = view.getUint16(at + 10, true);
    const size = view.getUint32(at + 20, true);
    const nameLength = view.getUint16(at + 28, true);
    const local = view.getUint32(at + 42, true);
    if (flags & 1 || (method !== 0 && method !== 8) || size === 0xffffffff || local === 0xffffffff) return null;
    entries.push({
      name: decoder.decode(bytes.subarray(at + 46, at + 46 + nameLength)),
      method,
      start: local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true),
      size,
      crc: view.getUint32(at + 16, true),
    });
    at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
  }
  return entries;
}

async function inflate(bytes: Bytes, entry: ZipEntry): Promise<Bytes> {
  const packed = bytes.subarray(entry.start, entry.start + entry.size);
  if (entry.method === 0) return packed;
  const stream = new Blob([packed]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

let crcTable: Uint32Array | null = null;
function crc32(data: Uint8Array) {
  if (!crcTable) {
    crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n += 1) {
      let c = n;
      for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[n] = c >>> 0;
    }
  }
  let crc = 0xffffffff;
  for (let index = 0; index < data.length; index += 1) crc = crcTable[(crc ^ data[index]) & 255] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

// Zip sem compressão: o SheetJS só copia os bytes, sem o descompactador em JavaScript dele.
function storedZip(files: { name: string; data: Uint8Array }[]): Bytes {
  const encoder = new TextEncoder();
  const named = files.map((file) => ({ data: file.data, name: encoder.encode(file.name), crc: crc32(file.data) }));
  const size = named.reduce((sum, file) => sum + 76 + 2 * file.name.length + file.data.length, 22);
  const output = new Uint8Array(size);
  const view = new DataView(output.buffer);
  const offsets: number[] = [];
  let at = 0;
  const common = (from: number, file: (typeof named)[number]) => {
    view.setUint16(from, 20, true);
    view.setUint16(from + 2, 0x0800, true);
    view.setUint32(from + 10, file.crc, true);
    view.setUint32(from + 14, file.data.length, true);
    view.setUint32(from + 18, file.data.length, true);
    view.setUint16(from + 22, file.name.length, true);
  };
  for (const file of named) {
    offsets.push(at);
    view.setUint32(at, 0x04034b50, true);
    common(at + 4, file);
    output.set(file.name, at + 30);
    output.set(file.data, at + 30 + file.name.length);
    at += 30 + file.name.length + file.data.length;
  }
  const directory = at;
  named.forEach((file, index) => {
    view.setUint32(at, 0x02014b50, true);
    view.setUint16(at + 4, 20, true);
    common(at + 6, file);
    view.setUint32(at + 42, offsets[index], true);
    output.set(file.name, at + 46);
    at += 46 + file.name.length;
  });
  view.setUint32(at, 0x06054b50, true);
  view.setUint16(at + 8, named.length, true);
  view.setUint16(at + 10, named.length, true);
  view.setUint32(at + 12, at - directory, true);
  view.setUint32(at + 16, directory, true);
  return output;
}

function xmlText(data: Uint8Array) {
  const xml = new TextDecoder().decode(data);
  let content = "";
  for (const match of xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)) content += match[1];
  return content
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
}

const SI_ANY = latin("<si"), SI_CLOSE = latin("</si>"), ROW_CLOSE = latin("</row>"), CELL_CLOSE = latin("</c>");
const SHEET_DATA = latin("<sheetData"), SHEET_DATA_CLOSE = latin("</sheetData>");
const EMPTY_SI = latin("<si><t></t></si>"), VALUE = latin("<v>"), INLINE = latin("<is");

function sharedStringOffsets(data: Uint8Array): Uint32Array | null {
  let offsets = new Uint32Array(1 << 16);
  let count = 0;
  for (let at = find(data, SI_ANY, 0); at >= 0; ) {
    if (data[at + SI_ANY.length] !== GT) return null; // <si/> ou <si …>: o SheetJS conta diferente
    const close = find(data, SI_CLOSE, at);
    if (close < 0) return null;
    const end = close + SI_CLOSE.length;
    if (count * 2 + 2 > offsets.length) {
      const bigger = new Uint32Array(offsets.length * 2);
      bigger.set(offsets);
      offsets = bigger;
    }
    offsets[count * 2] = at;
    offsets[count * 2 + 1] = end;
    count += 1;
    at = find(data, SI_ANY, end);
  }
  return offsets.subarray(0, count * 2);
}

// `used`: textos que alguma célula mantida usa. `filled`: 0 = não visto, 1 = só espaços, 2 = tem conteúdo.
type Strings = { data: Uint8Array; offsets: Uint32Array; used: Uint8Array; filled: Uint8Array };
type Cell = { start: number; end: number; column: number; row: number; shared: boolean; hasValue: boolean };

// A próxima célula (<c …>…</c> ou <c …/>) a partir de `from`, antes de `end`. false = formato inesperado; null = acabou.
function nextCell(data: Uint8Array, from: number, end: number, cell: Cell): boolean | null {
  let at = from;
  for (;;) {
    at = data.indexOf(LT, at);
    if (at < 0 || at >= end) return null;
    if (data[at + 1] === 99 && data[at + 2] === SPACE) break;
    if (data[at + 1] === 99 && data[at + 2] === GT) return false; // célula sem endereço
    at += 1;
  }
  const tagEnd = data.indexOf(GT, at);
  let column = 0;
  let row = 0;
  cell.shared = false;
  for (let index = at + 2; index < tagEnd; index += 1) {
    if (data[index - 1] !== SPACE || data[index + 1] !== 61 || data[index + 2] !== QUOTE) continue;
    if (data[index] === 114) {
      let char = data[(index += 3)];
      while (char >= 65 && char <= 90) {
        column = column * 26 + char - 64;
        char = data[(index += 1)];
      }
      while (char >= 48 && char <= 57) {
        row = row * 10 + char - 48;
        char = data[(index += 1)];
      }
    } else if (data[index] === 116) cell.shared = data[index + 3] === 115 && data[index + 4] === QUOTE;
  }
  if (!column || !row) return false;
  cell.start = at;
  cell.column = column;
  cell.row = row;
  if (data[tagEnd - 1] === SLASH) {
    cell.end = tagEnd + 1;
    cell.hasValue = false;
  } else {
    const close = find(data, CELL_CLOSE, tagEnd);
    if (close < 0) return false;
    cell.end = close + CELL_CLOSE.length;
    cell.hasValue = close > tagEnd + 1;
  }
  return true;
}

function sharedIndex(data: Uint8Array, cell: Cell) {
  const value = find(data, VALUE, cell.start, cell.end);
  if (value < 0) return -1;
  let index = 0;
  for (let at = value + 3; data[at] >= 48 && data[at] <= 57; at += 1) index = index * 10 + data[at] - 48;
  return index;
}

// A célula tem conteúdo além de espaços? (A linha só com espaços nas colunas lidas não conta como preenchida.)
function hasContent(data: Uint8Array, cell: Cell, strings: Strings | null) {
  if (cell.shared && strings) {
    const index = sharedIndex(data, cell);
    if (index < 0 || index >= strings.filled.length) return false;
    if (!strings.filled[index])
      strings.filled[index] =
        xmlText(strings.data.subarray(strings.offsets[index * 2], strings.offsets[index * 2 + 1])).trim() ? 2 : 1;
    return strings.filled[index] === 2;
  }
  const value = find(data, VALUE, cell.start, cell.end);
  if (value < 0) return xmlText(data.subarray(cell.start, cell.end)).trim() !== "";
  for (let at = value + 3; data[at] !== LT; at += 1) if (data[at] > SPACE) return true;
  return false;
}

function slimSheet(
  data: Uint8Array,
  strings: Strings | null,
  isRead: ColumnTest,
): Uint8Array | null {
  const open = find(data, SHEET_DATA, 0);
  if (open < 0) return null;
  const from = data.indexOf(GT, open) + 1;
  if (data[from - 2] === SLASH) return data;
  const end = find(data, SHEET_DATA_CLOSE, from);
  if (end < 0) return null;
  const cell: Cell = { start: 0, end: 0, column: 0, row: 0, shared: false, hasValue: false };
  const read = new Set<number>();
  // 1ª passada: só as linhas intactas, para saber quais colunas são lidas.
  let intactEnd = from;
  for (let at = from; ; ) {
    const found = nextCell(data, at, end, cell);
    if (found === false) return null;
    if (found === null) {
      intactEnd = end;
      break;
    }
    if (cell.row > INTACT_ROWS) break;
    let header = "";
    if (cell.shared) {
      if (!strings) return null;
      const index = sharedIndex(data, cell);
      if (index >= 0) {
        if (index * 2 >= strings.offsets.length) return null;
        strings.used[index] = 1;
        header = xmlText(strings.data.subarray(strings.offsets[index * 2], strings.offsets[index * 2 + 1]));
      }
    } else if (find(data, INLINE, cell.start, cell.end) >= 0) header = xmlText(data.subarray(cell.start, cell.end));
    else if (cell.hasValue) {
      const value = new TextDecoder().decode(data.subarray(cell.start, cell.end));
      header = /<v(?:\s[^>]*)?>([\s\S]*?)<\/v>/.exec(value)?.[1] ?? "";
    }
    if (header && isRead(header)) read.add(cell.column);
    at = cell.end;
    intactEnd = at;
  }
  if (!read.size) return data; // aba que o painel não reconhece: fica como veio
  // O corte é sempre no começo de uma linha.
  if (intactEnd < end) {
    const close = find(data, ROW_CLOSE, intactEnd, end);
    if (close < 0) return null;
    intactEnd = close + ROW_CLOSE.length;
  }
  const output = new ByteWriter(Math.ceil(data.length / 3));
  output.add(data, 0, intactEnd);
  for (let at = intactEnd; at < end; ) {
    const close = find(data, ROW_CLOSE, at, end);
    if (close < 0) break; // só sobraram linhas vazias (<row …/>)
    const mark = output.length;
    let kept = false;
    let dropped = false;
    let first = true;
    for (let next = at; ; ) {
      const found = nextCell(data, next, close, cell);
      if (found === false) return null;
      if (found === null) break;
      if (first) {
        output.add(data, at, cell.start);
        first = false;
      }
      next = cell.end;
      if (!cell.hasValue) continue;
      if (!read.has(cell.column)) {
        dropped = true;
        continue;
      }
      output.add(data, cell.start, cell.end);
      kept ||= hasContent(data, cell, strings);
      if (cell.shared) {
        const index = sharedIndex(data, cell);
        if (index >= 0 && strings) strings.used[index] = 1;
      }
    }
    if (kept) output.add(data, close, close + ROW_CLOSE.length);
    else {
      output.length = mark;
      if (dropped) {
        // Só tem valor em coluna descartada: a linha fica inteira.
        output.add(data, at, close + ROW_CLOSE.length);
        for (let next = at; nextCell(data, next, close, cell); next = cell.end)
          if (cell.shared && strings) {
            const index = sharedIndex(data, cell);
            if (index >= 0) strings.used[index] = 1;
          }
      }
    }
    at = close + ROW_CLOSE.length;
  }
  output.add(data, end, data.length);
  return output.done();
}

/** O .xlsx só com as colunas lidas, ou null se ele deve seguir inteiro. */
export async function slimXlsx(bytes: Bytes, isRead: ColumnTest): Promise<Bytes | null> {
  try {
    if (typeof DecompressionStream === "undefined" || bytes[0] !== 0x50 || bytes[1] !== 0x4b) return null;
    const entries = zipEntries(bytes);
    const isSheet = (name: string) => /^xl\/worksheets\/[^/]+\.xml$/i.test(name);
    if (!entries?.some((entry) => isSheet(entry.name))) return null;
    const files = new Map<string, Uint8Array>();
    for (const entry of entries) {
      if (entry.name.endsWith("/")) continue;
      files.set(entry.name, await inflate(bytes, entry));
    }
    const stringsName = [...files.keys()].find((name) => /^xl\/sharedStrings\.xml$/i.test(name));
    let strings: Strings | null = null;
    if (stringsName) {
      const data = files.get(stringsName)!;
      const offsets = sharedStringOffsets(data);
      if (!offsets) return null;
      strings = { data, offsets, used: new Uint8Array(offsets.length / 2), filled: new Uint8Array(offsets.length / 2) };
    }
    let changed = false;
    for (const [name, data] of files) {
      if (!isSheet(name)) continue;
      const slim = slimSheet(data, strings, isRead);
      if (!slim) return null;
      if (slim !== data) changed = true;
      else strings?.used.fill(1); // aba mantida inteira: os textos dela também ficam
      files.set(name, slim);
    }
    if (!changed) return null;
    if (strings && stringsName) {
      // O texto que nenhuma célula usa vira vazio, no mesmo lugar: o número dos outros não muda.
      const { data, offsets, used } = strings;
      const output = new ByteWriter(Math.ceil(data.length / 2));
      let last = 0;
      for (let index = 0; index < used.length; index += 1) {
        if (used[index]) continue;
        output.add(data, last, offsets[index * 2]);
        output.add(EMPTY_SI, 0, EMPTY_SI.length);
        last = offsets[index * 2 + 1];
      }
      output.add(data, last, data.length);
      files.set(stringsName, output.done());
    }
    return storedZip([...files].map(([name, data]) => ({ name, data })));
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------- .csv
const HEAD_BYTES = 4096; // o SheetJS escolhe o separador pelo começo do arquivo, então esse pedaço não muda
/** O .csv só com o conteúdo das colunas lidas (os separadores ficam, então nenhuma coluna muda de lugar). */
export function slimCsv(bytes: Bytes, isRead: ColumnTest): Bytes | null {
  // Texto em UTF-16 ou com "sep=" segue pelo SheetJS sem mexer.
  if ((bytes[0] === 0xff && bytes[1] === 0xfe) || (bytes[0] === 0xfe && bytes[1] === 0xff)) return null;
  const bom = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf;
  const head = new TextDecoder(bom ? "utf-8" : "windows-1252").decode(bytes.subarray(0, HEAD_BYTES)).slice(0, 1024);
  if (/^sep=/i.test(head)) return null;
  // O separador que o SheetJS escolhe: o mais frequente, fora das aspas, nos primeiros 1024 caracteres.
  const candidates: Record<string, number> = { ";": 0, ",": 0, "\t": 0, "|": 0 };
  let quoted = false;
  for (const char of head) {
    if (char === '"') quoted = !quoted;
    else if (!quoted && char in candidates) candidates[char] += 1;
  }
  const ranked = Object.entries(candidates).sort((a, b) => b[1] - a[1]);
  if (!ranked[0][1] || ranked[0][1] === ranked[1][1]) return null;
  const separator = ranked[0][0].charCodeAt(0);
  const utf8 = new TextDecoder();
  const windows = new TextDecoder("windows-1252");
  const read = new Set<number>();
  const output = new ByteWriter(Math.ceil(bytes.length / 2));
  let row = 0;
  let reduced = false;
  for (let at = 0; at < bytes.length; ) {
    const start = at;
    const mark = output.length;
    const intact = row < INTACT_ROWS || start < HEAD_BYTES;
    if (!intact && !read.size) return null;
    let column = 0;
    let field = at;
    let kept = false;
    let dropped = false;
    quoted = false;
    for (; ; at += 1) {
      const char = at < bytes.length ? bytes[at] : 10;
      if (char === QUOTE && at < bytes.length) {
        // Como no SheetJS, a aspa só abre uma citação no campo que começa com ela.
        if (bytes[field] === QUOTE) quoted = !quoted;
        continue;
      }
      const finished = at >= bytes.length || (!quoted && (char === 10 || char === 13));
      if (!finished && (quoted || char !== separator)) continue;
      if (intact) {
        const content = bytes.subarray(field, at);
        const clean = (value: string) => value.replace(/^\uFEFF/, "").replace(/^"|"$/g, "").replace(/""/g, '"');
        if (isRead(clean(utf8.decode(content))) || isRead(clean(windows.decode(content)))) read.add(column);
      } else if (at > field) {
        if (read.has(column)) {
          output.add(bytes, field, at);
          for (let index = field; !kept && index < at; index += 1) kept = bytes[index] !== QUOTE && bytes[index] > SPACE;
        } else dropped = true;
      }
      if (finished) break;
      if (!intact) output.add(bytes, at, at + 1);
      column += 1;
      field = at + 1;
    }
    let next = Math.min(at + 1, bytes.length);
    if (bytes[at] === 13 && bytes[at + 1] === 10) next += 1;
    if (intact) output.add(bytes, start, next);
    else if (!kept && dropped) {
      output.length = mark;
      output.add(bytes, start, next);
    } else {
      output.add(bytes, at, next);
      reduced = true;
    }
    at = next;
    row += 1;
  }
  return reduced ? output.done().slice() : null;
}

// ---------------------------------------------------------------- aba já aberta pelo SheetJS
type SheetRange = { s: { r: number; c: number }; e: { r: number; c: number } };
/**
 * As colunas que o sheet_to_json pode pular (opção skipHidden), no formato "!cols": as que não têm cabeçalho lido nas primeiras
 * linhas. A linha sem nenhum valor lido mantém uma coluna à vista, para continuar contando no total. null = nada a pular.
 */
export function skippedColumns(sheet: unknown, range: SheetRange, isRead: ColumnTest): { hidden: true }[] | null {
  const read = new Set<number>();
  const visit = (each: (row: number, column: number, value: unknown) => void) => {
    for (const address in sheet as Record<string, unknown>) {
      let column = 0;
      let at = 0;
      let char = address.charCodeAt(0);
      if (char === 33) continue; // "!ref"
      for (; char >= 65 && char <= 90; char = address.charCodeAt((at += 1))) column = column * 26 + char - 64;
      each(Number(address.slice(at)) - 1, column - 1, (sheet as Record<string, { v?: unknown }>)[address]?.v);
    }
  };
  visit((row, column, value) => {
    if (row < INTACT_ROWS && value !== undefined && value !== null && !read.has(column) && isRead(String(value))) read.add(column);
  });
  if (!read.size) return null;
  const rows = range.e.r + 1;
  const filled = new Uint8Array(rows);
  const witness = new Int32Array(rows).fill(-1);
  visit((row, column, value) => {
    if (row >= rows || value === undefined || value === null || filled[row]) return;
    if (read.has(column)) {
      if (String(value).trim() !== "") filled[row] = 1;
    } else if (witness[row] < 0 && String(value).trim() !== "") witness[row] = column;
  });
  const shown = new Set(read);
  for (let row = 0; row < rows; row += 1) if (!filled[row] && witness[row] >= 0) shown.add(witness[row]);
  const columns: { hidden: true }[] = [];
  for (let column = range.s.c; column <= range.e.c; column += 1) if (!shown.has(column)) columns[column] = { hidden: true };
  return columns.length ? columns : null;
}
