import type { NextStep } from '@/features/requests/nextStep'
import { closedStatuses } from '@/features/requests/ticketRules'
import type { FieldTicket, MissionTicket } from '@/features/requests/types'
import { canReview, isMine } from './common'
import { managerFieldActions } from './fieldRules'
import { isFlying, managerMissionActions } from './missionRules'
import { staffPaths } from './paths'
import { isStale, returnedLog, slotText, staleReason } from './planning'

const waitingCustomer: Record<string, string> = {
  supplement: 'Khách cần bổ sung thông tin.',
  change: 'Khách cần trả lời đề xuất thay đổi.',
  pre: 'Khách cần bổ sung thông tin.',
  post: 'Khách cần xác nhận thay đổi.',
}

const idle = (title: string, detail: string, to: string): NextStep => ({ needsYou: false, title, detail, to })

function sharedStep(ticket: MissionTicket | FieldTicket, me: string, to: string): NextStep | null {
  if (closedStatuses.includes(ticket.status))
    return idle('Phiếu đã kết thúc', ticket.status === 'CLOSED' ? 'Khách đã đồng ý kết quả.' : '', to)
  if (canReview(ticket, me))
    return {
      needsYou: true,
      title: 'Phiếu mới, chưa có người xem',
      detail: 'Mở xem xét để nhận xử lý phiếu này.',
      cta: 'Xem xét',
      to,
    }
  if (ticket.status === 'RESOLVED')
    return idle('Đang chờ khách xác nhận kết quả', 'Khách đồng ý thì phiếu đóng, chưa đồng ý thì phiếu mở lại.', to)
  if (ticket.assignee === 'manager' && !isMine(ticket, me))
    return idle(`${ticket.handler ?? 'Người khác'} đang xử lý`, 'Bạn có thể xem phiếu và gửi trao đổi.', to)
  if (ticket.status === 'UNDER_REVIEW')
    return {
      needsYou: true,
      title: 'Kiểm tra và tiếp nhận',
      detail: 'Đủ thông tin thì tiếp nhận, còn thiếu thì yêu cầu khách bổ sung.',
      cta: 'Xử lý',
      to,
    }
  return null
}

export function managerMissionStep(ticket: MissionTicket, me: string): NextStep {
  const to = staffPaths.missionTicket(ticket.code)
  if (managerMissionActions(ticket, me).decideCancel)
    return {
      needsYou: true,
      badge: 'Khách xin hủy',
      title: 'Khách xin hủy phiếu',
      detail: ticket.cancelRequest!.reason,
      cta: 'Duyệt',
      to,
    }
  const shared = sharedStep(ticket, me, to)
  if (shared) return shared
  if (ticket.status === 'NEEDS_INFO') return idle('Đang chờ khách', waitingCustomer[ticket.pending ?? 'supplement'], to)
  if (ticket.status === 'RE_OPEN')
    return {
      needsYou: true,
      title: 'Khách yêu cầu xử lý lại',
      detail: ticket.messages.findLast((message) => !message.internal)?.text ?? 'Mở phiếu để xem lý do.',
      cta: 'Xử lý lại',
      to,
    }
  if (ticket.remote)
    return {
      needsYou: true,
      title: 'Phiếu đang chờ bạn xử lý',
      detail: 'Phần lập lịch bay chưa nối với máy chủ. Bạn vẫn giao phiếu, đề xuất thay đổi và gửi kết quả được.',
      cta: 'Xử lý',
      to,
    }
  const logPath = (number: number) => staffPaths.log(ticket.code, number)
  const returned = returnedLog(ticket)
  if (returned)
    return {
      needsYou: true,
      badge: 'Không cất cánh',
      title: `Operator báo không cất cánh chuyến ${returned.number}`,
      detail: returned.returned!.reason,
      cta: 'Lập lại',
      to: staffPaths.plan(ticket.code),
    }
  const stale = ticket.logs.find((log) => isStale(ticket, log))
  if (stale)
    return {
      needsYou: true,
      badge: 'Cần cập nhật',
      title: `Kế hoạch chuyến ${stale.number} cần cập nhật`,
      detail: staleReason(ticket, stale),
      cta: 'Cập nhật',
      to: staffPaths.plan(ticket.code, stale.number),
    }
  const conditional = ticket.logs.find((log) => log.status === 'PLANNED' && log.conditional?.status === 'PENDING')
  if (conditional)
    return {
      needsYou: true,
      badge: 'Chờ duyệt bay',
      title: 'Operator xin bay có điều kiện',
      detail: conditional.conditional!.reason,
      cta: 'Xem và duyệt',
      to: logPath(conditional.number),
    }
  if (isFlying(ticket)) return idle('Đang bay', 'Chờ Operator báo kết quả chuyến bay.', to)
  if (ticket.logs.some((log) => log.handover?.at === null))
    return idle('Đã hạ cánh', 'Chờ Operator giao kết quả chuyến bay.', to)
  const planned = ticket.logs.find((log) => log.status === 'PLANNED')
  if (planned) return idle('Đã lên lịch bay', `${slotText(planned)}, Operator ${planned.operator}.`, to)
  // Phiếu mở lại thì chuyến bay cũ đã nằm trong kết quả trước, chưa chắc còn đáp ứng.
  const lastResult = ticket.results.at(-1)
  const done = ticket.logs.some(
    (log) =>
      log.status === 'COMPLETED' && (!lastResult || Date.parse(log.landed?.at ?? '') > Date.parse(lastResult.at)),
  )
  if (done)
    return {
      needsYou: true,
      title: 'Đã bay xong, chờ gửi kết quả',
      detail: 'Kiểm tra chuyến bay rồi gửi kết quả cho khách.',
      cta: 'Gửi kết quả',
      to,
    }
  const aborted = ticket.logs.at(-1)
  if (aborted?.status === 'ABORTED')
    return {
      needsYou: true,
      title: `Chuyến ${aborted.number} dừng giữa chừng`,
      detail: `${aborted.execution?.stopReason || 'Operator đã báo kết quả'}. Xem kết quả rồi lập kế hoạch cho phần còn lại.`,
      cta: 'Lập kế hoạch',
      to: staffPaths.plan(ticket.code),
    }
  return {
    needsYou: true,
    title: 'Chưa có lịch bay',
    detail: ticket.planDraft?.waiting ? `Đang chờ: ${ticket.planDraft.waiting}` : 'Chọn khung giờ, drone và Operator.',
    cta: 'Lập kế hoạch',
    to: staffPaths.plan(ticket.code),
  }
}

export function managerFieldStep(ticket: FieldTicket, me: string): NextStep {
  const to = staffPaths.fieldTicket(ticket.code)
  if (ticket.status === 'DRAFT')
    return {
      needsYou: false,
      title: 'Bản nháp chưa gửi',
      detail: 'Hoàn tất và gửi thay khách.',
      cta: 'Viết tiếp',
      to: managerFieldActions(ticket, me).edit ? staffPaths.editFieldTicket(ticket.code) : to,
    }
  const shared = sharedStep(ticket, me, to)
  if (shared) return shared
  if (ticket.status === 'NEEDS_INFO') return idle('Đang chờ khách', waitingCustomer[ticket.needPhase ?? 'pre'], to)
  if (ticket.status === 'RE_OPEN')
    return {
      needsYou: true,
      title: 'Khách yêu cầu xử lý lại',
      detail: ticket.reopenReason || 'Mở phiếu để xem lý do.',
      cta: 'Xử lý lại',
      to,
    }
  if (ticket.action === 'ADD_FIELD' && !ticket.fieldId)
    return {
      needsYou: true,
      title: 'Kiểm tra đề xuất thêm cánh đồng',
      detail: 'Gửi kết quả ngay nếu thông tin đã đúng hoặc chỉnh đề xuất trước khi gửi khách duyệt.',
      cta: 'Gửi kết quả',
      to,
    }
  return ticket.done
    ? {
        needsYou: true,
        title: 'Đã cập nhật cánh đồng, chờ gửi kết quả',
        detail: `${ticket.done}.`,
        cta: 'Gửi kết quả',
        to,
      }
    : {
        needsYou: true,
        title: 'Cập nhật cánh đồng theo phiếu',
        detail: 'Kiểm tra đề xuất của khách rồi thực hiện trên hệ thống.',
        cta: 'Thực hiện',
        to,
      }
}
