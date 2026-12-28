import { missionActions } from './missionTicketRules'
import { requestPaths } from './paths'
import { closedStatuses } from './ticketRules'
import type { FieldTicket, MissionTicket, TicketStatus } from './types'

export interface NextStep {
  /** Phiếu đang chờ chính khách làm, không phải đội vận hành. */
  needsYou: boolean
  title: string
  /** Nhãn ngắn thay cho trạng thái khi phiếu đang chờ khách. */
  badge?: string
  detail: string
  /** Chữ trên nút dẫn tới đúng chỗ cần làm. */
  cta?: string
  to: string
}

const ended: Partial<Record<TicketStatus, string>> = {
  CLOSED: 'Bạn đã đồng ý kết quả và đóng phiếu.',
  REJECTED: 'Đội vận hành không nhận phiếu này.',
  CANCELLED: 'Phiếu đã được hủy.',
}

const waiting: Partial<Record<TicketStatus, [string, string]>> = {
  SUBMITTED: ['Đang chờ tiếp nhận', 'Đội vận hành sẽ mở xem phiếu. Bạn chưa cần làm gì.'],
  UNDER_REVIEW: ['Đang được xem xét', 'Đội vận hành đang kiểm tra nội dung. Bạn chưa cần làm gì.'],
  IN_PROGRESS: ['Đang được xử lý', 'Bạn sẽ nhận thông báo khi cần làm gì hoặc khi có kết quả.'],
  RE_OPEN: ['Đang xử lý lại', 'Đội vận hành đã nhận yêu cầu của bạn và đang xử lý lại.'],
}

function idleStep(status: TicketStatus, to: string): NextStep {
  if (closedStatuses.includes(status))
    return { needsYou: false, title: 'Phiếu đã kết thúc', detail: ended[status] ?? '', to }
  const [title, detail] = waiting[status] ?? ['Đang chờ đội vận hành', 'Bạn chưa cần làm gì.']
  return { needsYou: false, title, detail, to }
}

export function missionStep(ticket: MissionTicket): NextStep {
  const to = requestPaths.missionTicket(ticket.code)
  const actions = missionActions(ticket)
  if (actions.edit)
    return {
      needsYou: false,
      title: 'Bản nháp chưa gửi',
      detail: 'Hoàn tất và gửi để đội vận hành tiếp nhận.',
      cta: 'Viết tiếp',
      to: requestPaths.editMissionTicket(ticket.code),
    }
  if (ticket.cancelRequest?.status === 'PENDING')
    return {
      needsYou: false,
      title: 'Đang chờ Manager duyệt yêu cầu hủy',
      detail: 'Phiếu giữ nguyên trạng thái cho tới khi có phản hồi.',
      to,
    }
  if (actions.supplement)
    return {
      needsYou: true,
      badge: 'Cần bổ sung',
      title: 'Cần bạn bổ sung thông tin',
      detail: ticket.requested,
      cta: 'Bổ sung',
      to: actions.revise ? requestPaths.editMissionTicket(ticket.code) : to,
    }
  if (actions.respondChange)
    return {
      needsYou: true,
      badge: 'Có đề xuất đổi',
      title: 'Manager đề xuất thay đổi',
      detail: ticket.changes.findLast((change) => change.status === 'PENDING')?.reason ?? '',
      cta: 'Xem và phản hồi',
      to: requestPaths.missionChange(ticket.code),
    }
  if (actions.decideResult)
    return {
      needsYou: true,
      badge: 'Chờ bạn xác nhận',
      title: 'Đã có kết quả, chờ bạn xác nhận',
      detail: 'Xem kết quả rồi đóng phiếu, hoặc yêu cầu xử lý lại nếu chưa đúng.',
      cta: 'Xem kết quả',
      to,
    }
  return idleStep(ticket.status, to)
}

export function fieldStep(ticket: FieldTicket): NextStep {
  const to = requestPaths.fieldTicket(ticket.code)
  if (ticket.status === 'DRAFT')
    return {
      needsYou: false,
      title: 'Bản nháp chưa gửi',
      detail: 'Hoàn tất và gửi để đội vận hành xác minh.',
      cta: 'Viết tiếp',
      to: requestPaths.editFieldTicket(ticket.code),
    }
  if (ticket.status === 'NEEDS_INFO')
    return ticket.needPhase === 'post'
      ? {
          needsYou: true,
          badge: 'Chờ bạn xác nhận',
          title: 'Cần bạn xác nhận thay đổi',
          detail: ticket.needs,
          cta: 'Xem và xác nhận',
          to,
        }
      : {
          needsYou: true,
          badge: 'Cần bổ sung',
          title: 'Cần bạn bổ sung thông tin',
          detail: ticket.needs,
          cta: 'Bổ sung',
          to,
        }
  if (ticket.status === 'RESOLVED')
    return {
      needsYou: true,
      badge: 'Chờ bạn xác nhận',
      title: 'Đã có kết quả, chờ bạn xác nhận',
      detail: 'Xem kết quả rồi đóng phiếu, hoặc yêu cầu xử lý lại nếu chưa đúng.',
      cta: 'Xem kết quả',
      to,
    }
  return idleStep(ticket.status, to)
}
