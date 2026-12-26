import { apiRequest } from '@/auth/api'
import type { Point } from '@/features/operations/geometry'
import { shiftLabels } from './labels'
import { amountKeys } from './missionTypes'
import type {
  Boundary,
  CustomerField,
  FieldBody,
  MissionBody,
  Parameters,
  ServerFieldAction,
  TicketFile,
  TicketRecord,
  TicketSnapshot,
  TicketSummary,
} from './ticketApi'
import { RuleError, type Actor } from './ticketRules'
import type { FieldAction, FieldTicketInput, MissionTerms, RequestsData, Shift } from './types'

export interface TicketClient {
  token: string
  /** Tên người đang đăng nhập, như màn hình đang hiện. */
  me: string
  snapshot: TicketSnapshot
  data: RequestsData
}

/**
 * Một thao tác trên phiếu. `demo` là luật nghiệp vụ chạy trên trình duyệt; khi nối máy chủ thì luật này
 * chạy thử trước để báo lỗi ngay, rồi `send` mới gửi đi.
 */
export interface TicketCommand<T> {
  demo: (draft: RequestsData, actor: Actor) => T
  send: (client: TicketClient) => Promise<T>
}

export const write = <T = unknown>(client: TicketClient, url: string, body: unknown, method = 'POST') =>
  apiRequest<T>(url, client.token, { method, body: JSON.stringify(body) })

export function recordOf(client: TicketClient, code: string): TicketRecord {
  const record = client.snapshot.records.find((item) => item.summary.code === code)
  if (!record) throw new RuleError('Không tìm thấy phiếu này. Hãy tải lại trang.')
  return record
}

export function serverField(client: TicketClient, id: string): CustomerField {
  const found = client.snapshot.fields.find((item) => item.field.id === id)
  if (!found) throw new RuleError('Không tìm thấy cánh đồng này. Hãy tải lại trang.')
  return found
}

/** Gửi một thao tác lên phiếu, kèm phiên bản đang thấy để không ghi đè việc người khác vừa làm. */
export async function ticketAction(client: TicketClient, code: string, action: string, body: object = {}) {
  const { summary } = recordOf(client, code)
  await write(client, `/tickets/${summary.id}/actions`, { version: summary.version, action, ...body })
}

export async function ticketComment(client: TicketClient, code: string, content: string, internal = false) {
  await write(client, `/tickets/${recordOf(client, code).summary.id}/comments`, { content: content.trim(), internal })
}

const slots: Record<Shift, [string, string]> = { MORNING: ['06:00', '11:00'], AFTERNOON: ['13:00', '18:00'] }
const instant = (date: string, time: string) => new Date(`${date}T${time}:00+07:00`).toISOString()
export const numberOf = (value: string) => Number(value.replace(',', '.'))

/** `base` là các thông số phiếu đang có, để đề xuất thay đổi không làm rơi phần FE không hiện. */
export function missionBody(terms: MissionTerms, fieldArea: number, base: Parameters = {}): MissionBody {
  const [start, end] = terms.shift ? slots[terms.shift] : ['00:00', '']
  const text = (value: string) => value.trim() || undefined
  const amount = (value: string) => (numberOf(value) > 0 ? numberOf(value) : undefined)
  const extras = Object.fromEntries(
    (terms.extraKeys ?? []).map((key) => {
      const value = terms.extras?.[key] ?? ''
      return [key, amountKeys.includes(key) ? amount(value) : text(value)]
    }),
  )
  const area = terms.areaHa ? numberOf(terms.areaHa) : fieldArea
  const parameters = {
    ...base,
    cropType: text(terms.crop),
    purpose: text(terms.purpose),
    expectedOutput: text(terms.output),
    sprayVolumeL: amount(terms.sprayVolumeL),
    fertilizerMassKg: amount(terms.fertilizerMassKg),
    targetArea: area ? `${area} ha` : undefined,
    areaHa: terms.areaHa ? area : undefined,
    timeWindow: terms.shift ? shiftLabels[terms.shift] : undefined,
    note: text(terms.summary),
    ...extras,
  }
  return {
    fieldId: terms.fieldId,
    missionTypeId: terms.typeId ?? null,
    objective: terms.summary.trim() || null,
    requestedStartAt: terms.date ? instant(terms.date, start) : null,
    requestedEndAt: terms.date && end ? instant(terms.date, end) : null,
    parameters,
  }
}

const serverActions: Record<FieldAction, ServerFieldAction> = {
  ADD_FIELD: 'ADD',
  EDIT_FIELD: 'UPDATE',
  DEACTIVATE_FIELD: 'DEACTIVATE',
}

export const boundaryOf = (polygon: Point[]): Boundary | null =>
  polygon.length >= 3 ? { type: 'Polygon', coordinates: [[...polygon, polygon[0]]] } : null

/** `current` là cánh đồng đang sửa: diện tích khách không đổi thì gửi đúng số gốc, tránh lệch do làm tròn. */
export function fieldBody(
  { action, fieldId, proposal }: FieldTicketInput,
  current?: CustomerField['field'],
): FieldBody {
  if (!action) throw new RuleError('Vui lòng chọn Hành động')
  if (action !== 'ADD_FIELD' && !fieldId) throw new RuleError('Vui lòng chọn Cánh đồng')
  const stopping = action === 'DEACTIVATE_FIELD'
  const text = (value: string) => (stopping ? null : value.trim() || null)
  const area = proposal.areaMode === 'AREA' ? numberOf(proposal.areaHa) : 0
  const areaM2 = area === current?.areaHa ? current.areaM2 : Number((area * 10_000).toFixed(6))
  return {
    action: serverActions[action],
    targetFieldId: action === 'ADD_FIELD' ? null : fieldId,
    name: text(proposal.name),
    address: text(proposal.address),
    boundary: stopping || proposal.areaMode === 'AREA' ? null : boundaryOf(proposal.polygon),
    deactivationReason: stopping ? proposal.reason.trim() || null : null,
    declaredAreaM2: !stopping && area > 0 ? areaM2 : null,
  }
}

/** File đã lên máy chủ rồi thì lần gửi lại sau lỗi không tải lên lần nữa. */
const uploaded = new WeakMap<File, string>()
const uploadTimeoutMs = 120_000

/**
 * Đưa file trên phiếu về đúng danh sách `names`: tải lên file mới chọn, bỏ file khách đã gỡ.
 * `remove` chỉ dùng cho bản nháp, vì file đã gửi không bỏ được nữa.
 */
export async function syncFiles(
  client: TicketClient,
  ticket: TicketSummary,
  sent: TicketFile[],
  names: string[],
  files: File[],
  remove: boolean,
) {
  const root = `/tickets/${ticket.id}/attachments`
  const chosen = files.filter((file) => names.includes(file.name))
  const pending = chosen.filter((file) => !sent.some((item) => item.id === uploaded.get(file)))
  const replaced = (item: TicketFile) => pending.some((file) => file.name === item.fileName)
  if (remove)
    for (const item of sent.filter((file) => !names.includes(file.fileName) || replaced(file)))
      await write(client, `${root}/${item.id}/remove?version=${ticket.version}`, {})
  for (const file of pending) {
    const query = new URLSearchParams({ version: String(ticket.version), fileName: file.name })
    const saved = await apiRequest<TicketFile>(`${root}?${query}`, client.token, {
      method: 'POST',
      body: file,
      headers: { 'Content-Type': file.type },
      timeoutMs: uploadTimeoutMs,
    })
    uploaded.set(file, saved.id)
  }
}

export const downloadFile = (token: string, ticketId: string, fileId: string) =>
  apiRequest<Blob>(`/tickets/${ticketId}/attachments/${fileId}`, token, { as: 'blob', timeoutMs: uploadTimeoutMs })
