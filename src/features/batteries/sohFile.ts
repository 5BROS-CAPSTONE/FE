import type { SohRow } from '@/features/fleet/fleetRules'
import { RuleError } from '@/features/requests/ticketRules'

export const sohTemplate = '\uFEFFserial,SoH %,ngày đo\r\nPIN-T20P-01,95,2026-01-31\r\n'

const maxBytes = 2_000_000
const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .trim()

/* ---- CSV ---- */

function csvTable(text: string): string[][] {
  const separator = text.split('\n', 1)[0].includes(';') ? ';' : ','
  const table: string[][] = [[]]
  let cell = ''
  let quoted = false
  const endCell = () => {
    table[table.length - 1].push(cell)
    cell = ''
  }
  for (let index = 0; index < text.length; index++) {
    const char = text[index]
    if (quoted) {
      if (char !== '"') cell += char
      else if (text[index + 1] === '"') {
        cell += '"'
        index++
      } else quoted = false
    } else if (char === '"') quoted = true
    else if (char === separator) endCell()
    else if (char === '\n') {
      endCell()
      table.push([])
    } else if (char !== '\r') cell += char
  }
  endCell()
  return table
}

/* ---- Excel: file .xlsx là tệp zip chứa XML, trình duyệt tự giải nén được ---- */

async function unzip(buffer: ArrayBuffer, wanted: (name: string) => boolean) {
  const view = new DataView(buffer)
  let end = buffer.byteLength - 22
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--
  if (end < 0) throw new RuleError('File Excel bị hỏng hoặc không đúng định dạng .xlsx')
  const files = new Map<string, string>()
  let at = view.getUint32(end + 16, true)
  for (let count = view.getUint16(end + 10, true); count > 0; count--) {
    const method = view.getUint16(at + 10, true)
    const size = view.getUint32(at + 20, true)
    const nameLength = view.getUint16(at + 28, true)
    const local = view.getUint32(at + 42, true)
    const name = new TextDecoder().decode(new Uint8Array(buffer, at + 46, nameLength))
    if (wanted(name)) {
      const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true)
      const bytes = new Blob([new Uint8Array(buffer, start, size)])
      files.set(
        name,
        await (
          method ? new Response(bytes.stream().pipeThrough(new DecompressionStream('deflate-raw'))) : bytes
        ).text(),
      )
    }
    at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true)
  }
  return files
}

const nodes = (parent: Document | Element, name: string) => [...parent.getElementsByTagNameNS('*', name)]
const textOf = (element: Element) =>
  nodes(element, 't')
    .map((item) => item.textContent)
    .join('')

const columnOf = (reference: string) =>
  [...reference.replace(/\d/g, '')].reduce((sum, letter) => sum * 26 + letter.charCodeAt(0) - 64, 0) - 1

async function xlsxTable(buffer: ArrayBuffer): Promise<string[][]> {
  const files = await unzip(
    buffer,
    (name) => name === 'xl/sharedStrings.xml' || /^xl\/worksheets\/[^/]+\.xml$/.test(name),
  )
  const parse = (xml: string) => new DOMParser().parseFromString(xml, 'application/xml')
  const sheet = [...files.keys()].filter((name) => name.includes('worksheets')).toSorted()[0]
  if (!sheet) throw new RuleError('File Excel không có trang tính nào')
  const strings = nodes(parse(files.get('xl/sharedStrings.xml') ?? '<sst/>'), 'si').map(textOf)
  const table: string[][] = []
  for (const row of nodes(parse(files.get(sheet)!), 'row')) {
    const cells: string[] = []
    for (const cell of nodes(row, 'c')) {
      const value = nodes(cell, 'v')[0]?.textContent ?? ''
      const type = cell.getAttribute('t')
      cells[columnOf(cell.getAttribute('r') ?? 'A')] =
        type === 's' ? strings[Number(value)] : type === 'inlineStr' ? textOf(cell) : value
    }
    table[Number(row.getAttribute('r')) - 1] = cells
  }
  return Array.from(table, (cells) => Array.from(cells ?? [], (cell) => cell ?? ''))
}

/* ---- Đọc bảng thành bản đo ---- */

/** Nhận 2026-01-31, 31/01/2026 và số ngày của Excel; không hiểu thì trả nguyên văn để báo lỗi. */
function dateOf(text: string) {
  const value = text.trim()
  const parts = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(value)
  if (parts) return `${parts[3]}-${parts[2].padStart(2, '0')}-${parts[1].padStart(2, '0')}`
  if (/^\d{5}(\.\d+)?$/.test(value))
    return new Date(Date.UTC(1899, 11, 30 + Math.floor(Number(value)))).toISOString().slice(0, 10)
  return value.slice(0, 10)
}

const valueOf = (text: string) => (text.trim() ? Number(text.replace('%', '').replace(',', '.')) : NaN)

export async function readSohFile(file: File): Promise<SohRow[]> {
  if (file.size > maxBytes) throw new RuleError('File quá lớn, tối đa 2 MB')
  const excel = /\.xlsx$/i.test(file.name)
  if (!excel && !/\.csv$/i.test(file.name)) throw new RuleError('Chỉ nhận file .xlsx hoặc .csv')
  const table = excel ? await xlsxTable(await file.arrayBuffer()) : csvTable((await file.text()).replace('\uFEFF', ''))
  const head = (table[0] ?? []).map(plain)
  const find = (...names: string[]) => head.findIndex((title) => names.some((name) => title.startsWith(name)))
  const serial = find('serial', 'ma pin')
  const soh = find('soh')
  const date = find('ngay do', 'date')
  if (serial < 0 || soh < 0 || date < 0) throw new RuleError('Dòng đầu của file phải có 3 cột: serial, SoH %, ngày đo')
  const rows = table.slice(1).flatMap((cells, index) =>
    cells.some((cell) => cell.trim())
      ? [
          {
            line: index + 2,
            serial: (cells[serial] ?? '').trim(),
            value: valueOf(cells[soh] ?? ''),
            date: dateOf(cells[date] ?? ''),
          },
        ]
      : [],
  )
  if (!rows.length) throw new RuleError('File không có dòng dữ liệu nào')
  return rows
}
