import { shiftEnd, shiftStart } from '@/features/requests/dates'
import type { MissionTicket, TicketStatus } from '@/features/requests/types'
import { isStale, returnedLog } from './planning'

export type Deadline = 'near' | 'overdue'

const dayMs = 86_400_000
/** Phiếu làm lại không tính vì ngày khách đặt đã qua từ lần trước. */
const waiting: TicketStatus[] = ['SUBMITTED', 'UNDER_REVIEW', 'NEEDS_INFO', 'IN_PROGRESS']

/**
 * Phiếu nhiệm vụ gần tới hoặc đã quá ca khách đặt, theo giờ Việt Nam.
 * Gần đến hạn tính từ 13:00 ngày liền trước, quá hạn tính từ lúc hết ca.
 */
export function missionDeadline(ticket: MissionTicket, now = new Date()): Deadline | null {
  const { date, shift } = ticket.terms
  if (!date || !shift || !waiting.includes(ticket.status)) return null
  const resultAt = Date.parse(ticket.results.at(-1)?.at ?? ticket.resolvedAt ?? '')
  // Đã có kết quả cho ca này rồi, phiếu đang được xử lý lại.
  if (resultAt >= shiftStart(date, shift)) return null
  const flown = ticket.logs.some(
    (log) =>
      log.status === 'IN_FLIGHT' || (log.status === 'COMPLETED' && !(Date.parse(log.landed?.at ?? '') <= resultAt)),
  )
  if (flown) return null
  if (now.getTime() >= shiftEnd(date, shift)) return 'overdue'
  // Chưa có quy định một phiếu cần mấy chuyến, nên có chuyến đã lên lịch và không chuyến nào phải lập lại là đủ.
  const scheduled =
    ticket.logs.some((log) => log.status === 'PLANNED') &&
    !returnedLog(ticket) &&
    !ticket.logs.some((log) => isStale(ticket, log))
  if (scheduled) return null
  return now.getTime() >= Date.parse(`${date}T13:00:00+07:00`) - dayMs ? 'near' : null
}
