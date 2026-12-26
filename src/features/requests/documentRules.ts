import { readDemoSettings } from '@/settings/demoSettings'
import { RuleError } from './ticketRules'

/** Cùng giới hạn với TicketAttachments của BE. */
export const documentCountMax = 10
export const imageMaxMb = 10
const bytesPerMb = 1_000_000

/** Admin đổi được ở Cấu hình hệ thống. Máy chủ chưa cho khách đọc số này, nên khi nối máy chủ thì để máy chủ kiểm tra. */
const pdfMaxMb = () => readDemoSettings().pdfMaxMb

const kinds = [
  { type: 'application/pdf', signature: [0x25, 0x50, 0x44, 0x46, 0x2d] },
  { type: 'image/jpeg', signature: [0xff, 0xd8, 0xff] },
  { type: 'image/png', signature: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] },
]
export const documentAccept = '.pdf,.jpg,.jpeg,.png'
export const documentHint = (remote = false) =>
  `PDF${remote ? '' : ` dưới ${pdfMaxMb()} MB`}, JPG hoặc PNG tối đa ${imageMaxMb} MB. Nhiều nhất ${documentCountMax} file.`

/** Câu lỗi khi không nhận file, null khi nhận được. `names` là các file phiếu đã có. */
export async function documentProblem(file: File, names: string[], remote = false): Promise<string | null> {
  if (names.length >= documentCountMax) return `Mỗi phiếu đính kèm tối đa ${documentCountMax} file.`
  if (names.includes(file.name)) return `${file.name}: đã có file trùng tên.`
  if (file.name.length > 255) return `${file.name.slice(0, 40)}…: tên file quá dài.`
  const kind = kinds.find((item) => item.type === file.type)
  if (!kind) return `${file.name}: chỉ nhận PDF, JPG hoặc PNG.`
  const pdf = file.type === 'application/pdf'
  const limit = !pdf ? imageMaxMb : remote ? Infinity : pdfMaxMb()
  if (pdf ? file.size >= limit * bytesPerMb : file.size > limit * bytesPerMb)
    return `${file.name}: file ${pdf ? `PDF phải dưới ${limit}` : `ảnh tối đa ${limit}`} MB.`
  const head = new Uint8Array(await file.slice(0, kind.signature.length).arrayBuffer())
  // Đổi đuôi file khác thành .pdf thì vẫn bị phát hiện.
  if (!kind.signature.every((byte, index) => head[index] === byte))
    return `${file.name}: nội dung không đúng loại file, hãy chọn file khác.`
  return null
}

/** File vừa chọn thêm vào các file đang giữ; chọn lại file cùng tên thì lấy bản mới. */
export const mergeFiles = (kept: File[], added: File[]) => [
  ...kept.filter((file) => !added.some((item) => item.name === file.name)),
  ...added,
]

/** File gửi thêm nối vào danh sách cũ; file đã gửi không bỏ được. */
export function addDocuments(ticket: { attachments?: string[] }, files: string[]) {
  if (!files.length) return
  const all = [...(ticket.attachments ?? []), ...files]
  if (all.length > documentCountMax) throw new RuleError(`Mỗi phiếu đính kèm tối đa ${documentCountMax} file.`)
  ticket.attachments = all
}
