import type { MaintenanceTicket } from '@/types'

const dayMs = 86_400_000
const dayOf = (date: string) => Date.parse(date) / dayMs
/** Tháng đếm liền từ năm 0, để cộng trừ không phải lo sang năm. */
const monthOf = (date: string) => Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7)) - 1
const firstDay = (month: number) => Date.UTC(Math.floor(month / 12), month % 12, 1) / dayMs
const [minMonths, maxMonths] = [4, 6]
/** Chỗ dành cho tên phiếu cạnh thanh, tính theo % bề ngang lịch. */
const labelRoom = 30

export const daysBetween = (from: string, to: string) => dayOf(to) - dayOf(from)

export interface RepairBar {
  ticket: MaintenanceTicket
  left: number
  width: number
  /** Các lần gần nhau thì xếp xuống dòng dưới cho tên khỏi đè lên nhau. */
  lane: number
  /** Tên nằm sau thanh, trước thanh khi thanh ở gần mép phải, hoặc trong thanh khi đủ dài. */
  label: 'after' | 'before' | 'in'
}

/** Khoảng tháng đang xem: đủ thấy mọi phiếu nhưng không quá 6 tháng, và luôn có phiếu đang chọn. */
export function calendarRange(tickets: MaintenanceTicket[], today: string, current?: MaintenanceTicket, last?: number) {
  const now = monthOf(today)
  const earliest = Math.min(now, ...tickets.map((ticket) => monthOf(ticket.startDate)))
  const count = Math.min(maxMonths, Math.max(minMonths, now - earliest + 1))
  const shown = current ? Math.min(now, monthOf(current.startDate) + count - 1) : now
  const end = last ?? shown
  const start = end - count + 1
  return {
    end,
    months: Array.from({ length: count }, (_, index) => {
      const month = start + index
      return `Tháng ${(month % 12) + 1}/${Math.floor(month / 12)}`
    }),
    earlier: earliest < start ? Math.max(earliest + count - 1, end - count) : null,
    later: end < now ? Math.min(now, end + count) : null,
    at: (date: string) => ((dayOf(date) - firstDay(start)) / (firstDay(end + 1) - firstDay(start))) * 100,
  }
}

export function repairBars(tickets: MaintenanceTicket[], today: string, at: (date: string) => number): RepairBar[] {
  const lanes: number[] = []
  return tickets
    .toSorted((a, b) => a.startDate.localeCompare(b.startDate))
    .flatMap((ticket) => {
      const left = Math.max(0, at(ticket.startDate))
      const right = Math.min(100, at(ticket.endDate ?? today) + at('1970-01-02') - at('1970-01-01'))
      if (right <= 0 || left >= 100) return []
      const width = right - left
      const label = width >= labelRoom ? 'in' : left + width + labelRoom > 100 ? 'before' : 'after'
      const from = label === 'before' ? left - labelRoom : left
      const to = label === 'after' ? right + labelRoom : right
      const free = lanes.findIndex((end) => end <= from)
      const lane = free < 0 ? lanes.length : free
      lanes[lane] = to
      return [{ ticket, left, width, lane, label }] satisfies RepairBar[]
    })
}
