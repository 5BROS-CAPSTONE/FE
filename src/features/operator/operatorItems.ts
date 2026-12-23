import type { ScheduledLog } from '@/features/manager/planning'
import { formatDay, formatMoment, vnDate } from '@/features/requests/dates'
import type { NextStep } from '@/features/requests/nextStep'
import { missionIcons } from '@/features/requests/ticketItems'
import type { FlightLog, MissionTicket, RequestsData } from '@/features/requests/types'
import { awaitsHandover, canTakeOff, flightHold, ownFlights } from './flightRules'
import { operatorPaths } from './paths'
import { currentCheck, latestCheck } from './preflight'

export const flightStages = ['Kiểm tra', 'Cất cánh', 'Đang bay', 'Kết quả', 'Giao Manager'] as const

/** Bước đang đứng, đếm từ 0; bằng số bước nghĩa là đã xong hết. */
export function stageOf(ticket: MissionTicket, log: FlightLog, now: Date) {
  if (log.status === 'PLANNED') return canTakeOff(ticket, log, now) ? 1 : 0
  if (log.status === 'IN_FLIGHT') return log.safeAt ? 3 : 2
  return awaitsHandover(log) ? 4 : flightStages.length
}

export function flightStep(ticket: MissionTicket, log: FlightLog, now: Date): NextStep {
  const to = operatorPaths.flight(ticket.code, log.number)
  const idle = (title: string, detail: string): NextStep => ({ needsYou: false, title, detail, to })
  const act = (title: string, detail: string, cta: string): NextStep => ({ needsYou: true, title, detail, cta, to })

  if (log.status === 'CANCELLED') return idle('Chuyến đã hủy', log.cancelReason)
  if (log.status === 'IN_FLIGHT')
    return log.safeAt
      ? act('Đã hạ cánh, chờ nhập kết quả', 'Ghi diện tích đã làm, nơi hạ cánh và phần việc.', 'Nhập kết quả')
      : act('Đang bay', 'Báo sự cố nếu có, xác nhận khi drone đã hạ cánh an toàn.', 'Theo dõi')
  if (log.status !== 'PLANNED')
    return awaitsHandover(log)
      ? act('Đã lưu kết quả, chưa giao', 'Giao lại để Manager rà soát và gửi khách.', 'Giao Manager')
      : idle(
          'Đã xong',
          log.handover?.at
            ? `Đã giao kết quả cho ${ticket.manager ?? 'Manager'} lúc ${formatMoment(log.handover.at)}.`
            : 'Kết quả đã giao cho Manager.',
        )

  const hold = flightHold(ticket, log)
  if (hold) return idle(log.returned ? 'Đã báo không cất cánh' : 'Đang tạm dừng', hold)
  const check = currentCheck(ticket, log, now)
  if (canTakeOff(ticket, log, now))
    return act('Sẵn sàng cất cánh', `Số đo còn hiệu lực đến ${formatMoment(check!.validUntil!)}.`, 'Cất cánh')
  if (!check)
    return log.date > vnDate(now)
      ? idle('Đã lên lịch', `Kiểm tra trước bay vào ngày ${formatDay(log.date)}.`)
      : latestCheck(ticket, log)
        ? act('Số đo đã hết hạn', 'Đo lại pin và thời tiết trước khi bay.', 'Đo lại')
        : act('Kiểm tra trước bay', 'Nhập mức pin, thời tiết và xác nhận tình trạng drone.', 'Kiểm tra')
  if (check.result === 'NO_FLY')
    return act(
      'Chưa bay được',
      'Vi phạm luật an toàn nên không xin duyệt được. Xử lý các điểm bên dưới rồi đo lại, hoặc báo không cất cánh.',
      'Xem và xử lý',
    )
  if (log.conditional?.status === 'PENDING')
    return idle('Chờ Manager duyệt bay có điều kiện', 'Bạn sẽ nhận thông báo khi có kết quả.')
  return log.conditional
    ? act('Manager từ chối bay có điều kiện', log.conditional.response, 'Xử lý')
    : act('Cần xin bay có điều kiện', 'Chọn cách bay an toàn hơn rồi gửi Manager duyệt.', 'Gửi Manager')
}

export type FlightGroup = 'action' | 'waiting' | 'done'
export const flightGroupLabels: Record<FlightGroup, string> = {
  action: 'Cần tôi làm',
  waiting: 'Sắp bay và đang chờ',
  done: 'Đã kết thúc',
}

export interface FlightItem extends ScheduledLog {
  key: string
  code: string
  title: string
  icon: string
  group: FlightGroup
  step: NextStep
}

const order: FlightGroup[] = ['action', 'waiting', 'done']

/** Chuyến của tôi: đang bay trước, rồi việc cần làm và lịch gần nhất; chuyến đã xong thì mới nhất trước. */
export function flightItems(data: RequestsData, me: string, now: Date): FlightItem[] {
  return ownFlights(data, me)
    .map(({ ticket, log }): FlightItem => {
      const step = flightStep(ticket, log, now)
      return {
        ticket,
        log,
        key: `${ticket.code}-${log.number}`,
        code: `${ticket.code} · Chuyến ${log.number}`,
        title: ticket.title,
        icon: ticket.terms.type ? missionIcons[ticket.terms.type] : 'flight_takeoff',
        group: step.needsYou ? 'action' : log.status === 'PLANNED' ? 'waiting' : 'done',
        step,
      }
    })
    .toSorted((a, b) => {
      const time = `${a.log.date} ${a.log.start}`.localeCompare(`${b.log.date} ${b.log.start}`)
      return (
        order.indexOf(a.group) - order.indexOf(b.group) ||
        Number(b.log.status === 'IN_FLIGHT') - Number(a.log.status === 'IN_FLIGHT') ||
        (a.group === 'done' ? -time : time)
      )
    })
}
