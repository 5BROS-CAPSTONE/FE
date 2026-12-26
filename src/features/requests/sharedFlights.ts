import type { FlightLog, MissionTicket } from './types'

/** Khách chỉ thấy kết quả chuyến bay sau khi Manager gửi kết quả phiếu; chuyến bay lại sau đó phải chờ lần gửi mới. */
export function sharedExecution(ticket: MissionTicket, log: FlightLog) {
  const sent = ticket.results.at(-1)
  if (!sent || !log.execution || !log.landed || log.handover?.at === null) return null
  return Date.parse(log.landed.at) <= Date.parse(sent.at) ? log.execution : null
}

/** Chuyến đã lên lịch nhưng Manager phải xếp lại, nên giờ cũ không còn là lịch hẹn với khách. */
export const rescheduling = (ticket: MissionTicket, log: FlightLog) =>
  log.status === 'PLANNED' && (!!log.returned || !!log.review || !!log.released || log.requirement !== ticket.version)
