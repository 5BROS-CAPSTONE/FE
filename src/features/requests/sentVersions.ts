import { termRows } from './termRows'
import type { FieldRecord, FieldTicket, MissionTicket } from './types'

/** `key` dùng để so sánh khi chữ hiện ra chưa đủ phân biệt, như ranh giới vẽ lại cùng số điểm. */
export interface SentRow {
  label: string
  value: string
  key?: string
}

export interface SentVersion {
  at: string
  rows: SentRow[]
}

export const missionVersions = (ticket: MissionTicket, fields: FieldRecord[]): SentVersion[] =>
  (ticket.sent ?? []).map(({ at, title, terms }) => ({
    at,
    rows: [['Tên phiếu', title], ...termRows(terms, fields)].map(([label, value]) => ({ label, value })),
  }))

export const fieldVersions = (ticket: FieldTicket): SentVersion[] =>
  (ticket.sent ?? []).map((sent) => ({
    at: sent.at,
    rows: [
      { label: 'Tên phiếu', value: sent.title },
      ...(ticket.action === 'DEACTIVATE_FIELD'
        ? [{ label: 'Lý do ngưng', value: sent.reason }]
        : [
            { label: 'Tên cánh đồng', value: sent.name },
            { label: 'Địa chỉ', value: sent.address },
            { label: 'Diện tích', value: sent.areaHa ? `${sent.areaHa.toFixed(2)} ha` : '' },
            {
              label: 'Ranh giới',
              value: sent.polygon.length ? `Đã vẽ ${sent.polygon.length} điểm` : 'Chưa vẽ',
              key: JSON.stringify(sent.polygon),
            },
          ]),
    ],
  }))

/** Các ô khác với lần gửi trước; ô chỉ có ở một bản (do đổi loại nhiệm vụ) cũng tính là đổi. */
export function changedRows(before: SentRow[], after: SentRow[]) {
  const labels = [...new Set([...before, ...after].map((row) => row.label))]
  return labels.flatMap((label) => {
    const [old, now] = [before, after].map((rows) => rows.find((row) => row.label === label))
    if ((old?.key ?? old?.value ?? '') === (now?.key ?? now?.value ?? '')) return []
    const same = old?.value === now?.value
    return [{ label, before: old?.value || '—', after: same ? `${now?.value} (đã vẽ lại)` : now?.value || '—' }]
  })
}
