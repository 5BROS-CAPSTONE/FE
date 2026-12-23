import { Blob, File } from 'node:buffer'
import { deflateRawSync } from 'node:zlib'
import { describe, expect, it, vi } from 'vitest'
import { readSohFile } from './sohFile'

// jsdom chưa đọc được nội dung File và Blob, dùng bản có sẵn của Node.
vi.stubGlobal('Blob', Blob)
const fileOf = (parts: (string | Uint8Array<ArrayBuffer>)[], name: string) =>
  new File(parts, name) as unknown as globalThis.File
const csv = (text: string, name = 'soh.csv') => fileOf([text], name)

/** Dựng file zip tối thiểu như Excel lưu ra. */
function xlsx(files: Record<string, string>) {
  const local: Buffer[] = []
  const central: Buffer[] = []
  let offset = 0
  for (const [name, text] of Object.entries(files)) {
    const data = deflateRawSync(Buffer.from(text))
    const title = Buffer.from(name)
    const head = Buffer.alloc(30)
    head.writeUInt32LE(0x04034b50, 0)
    head.writeUInt16LE(8, 8)
    head.writeUInt16LE(title.length, 26)
    const entry = Buffer.alloc(46)
    entry.writeUInt32LE(0x02014b50, 0)
    entry.writeUInt16LE(8, 10)
    entry.writeUInt32LE(data.length, 20)
    entry.writeUInt16LE(title.length, 28)
    entry.writeUInt32LE(offset, 42)
    local.push(head, title, data)
    central.push(entry, title)
    offset += 30 + title.length + data.length
  }
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(Object.keys(files).length, 10)
  end.writeUInt32LE(offset, 16)
  return fileOf([new Uint8Array(Buffer.concat([...local, ...central, end]))], 'soh.xlsx')
}

describe('đọc file SoH', () => {
  it('đọc CSV dấu phẩy, dấu chấm phẩy, cột đổi chỗ, ngày kiểu Việt Nam và bỏ dòng trống', async () => {
    expect(
      await readSohFile(csv('\uFEFFserial,SoH %,ngày đo\r\nPIN-1,95.5,2026-12-01\r\n\r\nPIN-2,90%,5/12/2026\r\n')),
    ).toEqual([
      { line: 2, serial: 'PIN-1', value: 95.5, date: '2026-12-01' },
      { line: 4, serial: 'PIN-2', value: 90, date: '2026-12-05' },
    ])
    expect(await readSohFile(csv('Ngày đo;Serial;SoH\n01-12-2026;"PIN;3";95,5'))).toEqual([
      { line: 2, serial: 'PIN;3', value: 95.5, date: '2026-12-01' },
    ])
  })

  it('đọc file Excel, kể cả ngày lưu dạng số và ô bị bỏ trống', async () => {
    const file = xlsx({
      'xl/sharedStrings.xml':
        '<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><si><t>serial</t></si><si><t>SoH %</t></si><si><r><t>ngày </t></r><r><t>đo</t></r></si><si><t>PIN-1</t></si></sst>',
      'xl/worksheets/sheet1.xml':
        '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="s"><v>2</v></c></row><row r="3"><c r="A3" t="s"><v>3</v></c><c r="B3"><v>94</v></c><c r="C3"><v>46357</v></c></row><row r="4"><c r="A4" t="inlineStr"><is><t>PIN-2</t></is></c><c r="C4"><v>46357</v></c></row></sheetData></worksheet>',
    })
    expect(await readSohFile(file)).toEqual([
      { line: 3, serial: 'PIN-1', value: 94, date: '2026-12-01' },
      { line: 4, serial: 'PIN-2', value: NaN, date: '2026-12-01' },
    ])
  })

  it('nói rõ khi sai loại file, thiếu cột, rỗng hoặc file hỏng', async () => {
    await expect(readSohFile(csv('x', 'soh.pdf'))).rejects.toThrow('.xlsx hoặc .csv')
    await expect(readSohFile(csv('serial,SoH\nPIN-1,90'))).rejects.toThrow('3 cột')
    await expect(readSohFile(csv('serial,SoH,ngày đo\n'))).rejects.toThrow('không có dòng')
    await expect(readSohFile(csv('không phải zip, chỉ là chữ thường', 'soh.xlsx'))).rejects.toThrow('hỏng')
  })
})
