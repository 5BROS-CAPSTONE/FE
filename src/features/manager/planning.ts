import type { Point } from '@/features/operations/geometry'
import { formatDay, vnDate } from '@/features/requests/dates'
import { shiftLabels } from '@/features/requests/labels'
import type { Actor } from '@/features/requests/ticketRules'
import { notifyStaff, requireText, RuleError } from '@/features/requests/ticketRules'
import type {
  FlightLog,
  FlightPlan,
  MissionTicket,
  MissionType,
  PlanDraft,
  RequestsData,
  Shift,
} from '@/features/requests/types'
import { operators } from '@/mocks/staff'
import { isMine, notifyCustomer, record, requireTicket } from './common'
import { managerMissionActions, proposeMission } from './missionRules'

/** Drone lấy từ đội drone (S1), rút gọn còn phần lập kế hoạch cần. */
export interface DroneResource {
  id: string
  name: string
  serial?: string
  model: string
  /** Rỗng nghĩa là sẵn sàng. */
  problem: string
  maxFlightTimeMin: number
}

export const fieldPoints: Record<string, string> = {
  west: 'Bờ tây cánh đồng',
  south: 'Bờ nam cánh đồng',
  gate: 'Lối vào cánh đồng',
}
/** Mọi chuyến bay đều xuất phát tại cánh đồng. */
export const startPlace = 'Tại cánh đồng'
export const planSteps = ['Điểm cất, hạ cánh', 'Khung giờ', 'Drone và Operator', 'Rà soát'] as const

// Số mẫu của prototype C2, dùng tới khi có DSS thật.
const minutesPerHa: Record<MissionType, number> = { SURVEY: 7, SPRAY: 11, FERTILIZE: 13 }
const bufferMinutes = 6
const shiftHours: Record<Shift, [string, string]> = { MORNING: ['06:00', '11:00'], AFTERNOON: ['13:00', '18:00'] }
const sampleStarts: Record<Shift, string[]> = {
  MORNING: ['06:00', '07:10', '09:20'],
  AFTERNOON: ['13:00', '15:10', '17:10'],
}
const searchDays = 7

const minutes = (clock: string) => {
  const [hour, minute] = clock.split(':').map(Number)
  return hour * 60 + minute
}
const clock = (total: number) =>
  `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`

export const missionArea = (data: RequestsData, ticket: MissionTicket) =>
  Number(ticket.terms.areaHa || data.fields.find((field) => field.id === ticket.terms.fieldId)?.areaHa || 0)

export const takeoffLabel = (plan: FlightPlan) => fieldPoints[plan.takeoff] ?? ''
export const landingLabel = (plan: FlightPlan) => fieldPoints[plan.landing] ?? ''

export function flightEstimate(data: RequestsData, ticket: MissionTicket) {
  const task = Math.ceil(missionArea(data, ticket) * minutesPerHa[ticket.terms.type ?? 'SPRAY'])
  const duration = Math.ceil((task + bufferMinutes) / 5) * 5
  return {
    task,
    duration,
    /** Chuẩn bị và phần làm tròn lên 5 phút. */
    buffer: duration - task,
    perHa: minutesPerHa[ticket.terms.type ?? 'SPRAY'],
  }
}

export function startProblem(data: RequestsData, ticket: MissionTicket, plan: FlightPlan) {
  if (data.fields.find((field) => field.id === ticket.terms.fieldId)?.active === false)
    return 'Cánh đồng này đã ngưng sử dụng nên không lập kế hoạch được'
  if (!fieldPoints[plan.takeoff]) return 'Vui lòng chọn điểm cất cánh'
  if (!fieldPoints[plan.landing]) return 'Vui lòng chọn điểm hạ cánh'
  if (missionArea(data, ticket) <= 0) return 'Cánh đồng chưa có diện tích nên chưa tính được thời gian bay'
  return ''
}

export interface TimeOption {
  date: string
  shift: Shift
  start: string
  end: string
}

export function timeOptions(
  data: RequestsData,
  ticket: MissionTicket,
  plan: FlightPlan,
  now: Date,
  date = ticket.terms.date,
  shift = ticket.terms.shift ?? 'MORNING',
): TimeOption[] {
  const today = vnDate(now)
  if (!date || date < today || startProblem(data, ticket, plan)) return []
  const { duration } = flightEstimate(data, ticket)
  const nowClock = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(now)
  return sampleStarts[shift]
    .filter((start) => minutes(start) + duration <= minutes(shiftHours[shift][1]))
    .filter((start) => date > today || start > nowClock)
    .map((start) => ({ date, shift, start, end: clock(minutes(start) + duration) }))
}

export interface ScheduledLog {
  ticket: MissionTicket
  log: FlightLog
}

export const allLogs = (data: RequestsData): ScheduledLog[] =>
  data.missionTickets.flatMap((ticket) => ticket.logs.map((log) => ({ ticket, log })))

function busyLogs(data: RequestsData, slot: TimeOption, skip: { code: string; number: number | null }) {
  return allLogs(data)
    .filter(({ ticket, log }) => !(ticket.code === skip.code && log.number === skip.number))
    .map(({ log }) => log)
    .filter(
      (log) =>
        (log.status === 'PLANNED' || log.status === 'IN_FLIGHT') &&
        log.date === slot.date &&
        minutes(log.start) < minutes(slot.end) &&
        minutes(slot.start) < minutes(log.end),
    )
}

/** Số lượt pin ước tính theo thời gian bay tối đa trong UAV Profile. */
export const batteryRounds = (task: number, drone: DroneResource) =>
  `Khoảng ${Math.ceil(task / drone.maxFlightTimeMin)} lượt pin, mỗi lượt tối đa ${drone.maxFlightTimeMin} phút`

export interface ResourceOption {
  id: string
  name: string
  detail: string
  problem: string
}

export function droneOptions(
  data: RequestsData,
  ticket: MissionTicket,
  slot: TimeOption,
  drones: DroneResource[],
  editing: number | null,
): ResourceOption[] {
  const busy = busyLogs(data, slot, { code: ticket.code, number: editing })
  const { task } = flightEstimate(data, ticket)
  return drones.map((drone) => ({
    id: drone.id,
    name: drone.name,
    detail: `${drone.model} · cần khoảng ${Math.ceil(task / drone.maxFlightTimeMin)} lượt pin`,
    problem: drone.problem || (busy.some((log) => log.droneId === drone.id && !log.released) ? 'Trùng lịch' : ''),
  }))
}

export function operatorOptions(
  data: RequestsData,
  ticket: MissionTicket,
  slot: TimeOption,
  editing: number | null,
): ResourceOption[] {
  const busy = busyLogs(data, slot, { code: ticket.code, number: editing })
  return operators.map((name) => ({
    id: name,
    name,
    detail: '',
    problem: busy.some((log) => log.operator === name) ? 'Trùng lịch' : '',
  }))
}

export const chosenSlot = (data: RequestsData, ticket: MissionTicket, draft: FlightPlan, now: Date) =>
  timeOptions(data, ticket, draft, now).find((option) => option.start === draft.start && option.date === draft.date)

export interface Alternative extends TimeOption {
  /** Khác ngày hoặc khác ca khách đã chốt nên phải hỏi khách. */
  needsCustomer: boolean
  drones: number
  operators: number
}

/** Tối đa 3 phương án còn đủ drone và Operator: cùng ca trước, rồi ngày hoặc ca gần nhất. */
export function alternatives(
  data: RequestsData,
  ticket: MissionTicket,
  draft: PlanDraft,
  drones: DroneResource[],
  now: Date,
): Alternative[] {
  const { terms } = ticket
  const today = vnDate(now)
  const from = terms.date > today ? terms.date : today
  const start = new Date(`${from}T12:00:00+07:00`)
  const days = [...new Set([terms.date, ...Array.from({ length: searchDays }, (_, index) => vnDate(start, index))])]
  const found = days.flatMap((date) =>
    (Object.keys(shiftHours) as Shift[]).flatMap((shift) => {
      const needsCustomer = date !== terms.date || shift !== terms.shift
      return timeOptions(data, ticket, draft, now, date, shift)
        .filter((slot) => !(slot.date === draft.date && slot.start === draft.start))
        .map((slot) => ({
          ...slot,
          needsCustomer,
          drones: droneOptions(data, ticket, slot, drones, draft.editing).filter((item) => !item.problem).length,
          operators: operatorOptions(data, ticket, slot, draft.editing).filter((item) => !item.problem).length,
        }))
        .filter((slot) => slot.drones && slot.operators)
    }),
  )
  const same = found.filter((slot) => !slot.needsCustomer)
  const other = found.filter(
    (slot, index) =>
      slot.needsCustomer && found.findIndex((item) => item.date === slot.date && item.shift === slot.shift) === index,
  )
  return [...same.slice(0, other.length ? 2 : 3), ...other].slice(0, 3)
}

/* ---- Thao tác ---- */

const find = (data: RequestsData, code: string) => requireTicket(data.missionTickets, code)

function plannable(data: RequestsData, actor: Actor, code: string) {
  const ticket = find(data, code)
  if (!managerMissionActions(ticket, actor.name).plan)
    throw new RuleError('Chỉ lập kế hoạch khi phiếu đang xử lý và do bạn phụ trách.')
  return ticket
}

export const returnedLog = (ticket: MissionTicket) =>
  ticket.logs.find((log) => log.status === 'PLANNED' && log.returned)

export const isStale = (ticket: MissionTicket, log: FlightLog) =>
  log.status === 'PLANNED' && (log.requirement !== ticket.version || !!log.review)

/** Vì sao kế hoạch phải cập nhật, để màn hình nói rõ thay vì chỉ báo "đã cũ". */
export const staleReason = (ticket: MissionTicket, log: FlightLog) =>
  log.requirement !== ticket.version ? 'Khách đã đồng ý nội dung mới của phiếu.' : (log.review ?? '')

/** Đánh dấu các chuyến chưa bay bị ảnh hưởng và báo cho Manager phụ trách. */
export function markForReview(data: RequestsData, actor: Actor, affected: ScheduledLog[], reason: string) {
  for (const { ticket, log } of affected) {
    if (log.status !== 'PLANNED') continue
    log.review = reason
    record(ticket, actor, `Chuyến ${log.number} cần xem lại: ${reason}`)
    const text = `Chuyến ${log.number} cần xem lại. ${reason}`
    notifyStaff(data, ticket, actor, text, ticket.manager, log.number)
    notifyStaff(data, ticket, actor, text, log.operator, log.number)
  }
}

/** Nháp để mở màn lập kế hoạch: đang có thì dùng tiếp, yêu cầu của khách đổi thì làm lại từ khung giờ. */
export function draftFor(ticket: MissionTicket, editing: number | null = null): PlanDraft {
  const saved = ticket.planDraft
  if (saved && (editing === null || saved.editing === editing))
    return saved.requirement === ticket.version
      ? saved
      : {
          ...saved,
          requirement: ticket.version,
          date: ticket.terms.date,
          start: '',
          droneId: '',
          operator: '',
          step: 1,
        }
  const log = ticket.logs.find((item) => item.number === editing && item.status === 'PLANNED' && !item.returned)
  const base: FlightPlan = log ?? {
    date: ticket.terms.date,
    takeoff: 'west',
    landing: 'south',
    start: '',
    droneId: '',
    operator: '',
  }
  const stale = !!log && isStale(ticket, log)
  return {
    date: ticket.terms.date,
    takeoff: base.takeoff,
    landing: base.landing,
    start: stale ? '' : base.start,
    droneId: stale ? '' : base.droneId,
    operator: stale ? '' : base.operator,
    step: 1,
    editing: log?.number ?? null,
    reason: '',
    requirement: ticket.version,
    waiting: '',
  }
}

/** Đổi điểm xuất phát thì khung giờ tính lại; đổi khung giờ thì chọn lại drone và Operator. */
export function changeDraft(draft: PlanDraft, patch: Partial<PlanDraft>): PlanDraft {
  const next = { ...draft, ...patch }
  if ('takeoff' in patch || 'landing' in patch) return { ...next, start: '', droneId: '', operator: '' }
  if ('start' in patch) return { ...next, droneId: '', operator: '' }
  return next
}

export function savePlanDraft(data: RequestsData, actor: Actor, code: string, draft: PlanDraft) {
  plannable(data, actor, code).planDraft = structuredClone(draft)
}

export function planProblem(
  data: RequestsData,
  ticket: MissionTicket,
  draft: PlanDraft,
  drones: DroneResource[],
  now: Date,
) {
  const start = startProblem(data, ticket, draft)
  if (start) return start
  const slot = chosenSlot(data, ticket, draft, now)
  if (!slot) return 'Vui lòng chọn khung giờ còn hiệu lực'
  const drone = droneOptions(data, ticket, slot, drones, draft.editing).find((item) => item.id === draft.droneId)
  if (!drone) return 'Vui lòng chọn drone'
  if (drone.problem) return `${drone.name}: ${drone.problem.toLowerCase()}`
  const operator = operatorOptions(data, ticket, slot, draft.editing).find((item) => item.id === draft.operator)
  if (!operator) return 'Vui lòng chọn Operator'
  if (operator.problem) return `${operator.name}: ${operator.problem.toLowerCase()}`
  return ''
}

const describe = (log: FlightPlan) => `${formatDay(log.date)} lúc ${log.start}, ${log.operator}`

/** Đưa kế hoạch lên lịch: tạo chuyến mới, hoặc cập nhật chuyến đang sửa và tăng phiên bản. */
export function publishPlan(
  data: RequestsData,
  actor: Actor,
  code: string,
  draft: PlanDraft,
  drones: DroneResource[],
): number {
  const ticket = plannable(data, actor, code)
  if (returnedLog(ticket)) throw new RuleError('Hãy xác nhận hủy chuyến Operator đã trả trước khi lên lịch mới.')
  if (draft.requirement !== ticket.version) throw new RuleError('Yêu cầu của khách đã thay đổi. Hãy lập lại kế hoạch.')
  const now = new Date(actor.now)
  const problem = planProblem(data, ticket, draft, drones, now)
  if (problem) throw new RuleError(problem)
  const slot = chosenSlot(data, ticket, draft, now)!
  const plan: FlightPlan & { end: string } = {
    date: slot.date,
    takeoff: draft.takeoff,
    landing: draft.landing,
    start: slot.start,
    end: slot.end,
    droneId: draft.droneId,
    operator: draft.operator,
  }
  ticket.planDraft = null
  if (draft.editing === null) {
    const number = Math.max(0, ...ticket.logs.map((log) => log.number)) + 1
    ticket.logs.push({
      ...plan,
      number,
      status: 'PLANNED',
      version: 1,
      requirement: ticket.version,
      history: [],
      conditional: null,
      returned: null,
      cancelReason: '',
      landed: null,
    })
    record(ticket, actor, `Lên lịch chuyến ${number}: ${describe(plan)}`)
    notifyStaff(data, ticket, actor, `Bạn được giao chuyến ${number}, ${slotText(plan)}.`, plan.operator, number)
    notifyCustomer(data, ticket, actor.now, `Lịch bay đã xác nhận: ${slotText(plan)}.`)
    return number
  }
  const log = ticket.logs.find((item) => item.number === draft.editing)
  if (log?.status !== 'PLANNED') throw new RuleError('Chuyến bay này không còn sửa được.')
  const reason = requireText(draft.reason, 'Vui lòng nhập lý do đổi kế hoạch')
  log.history.unshift({ version: log.version, at: actor.now, text: describe(log), reason })
  if (log.operator !== plan.operator)
    notifyStaff(data, ticket, actor, `Chuyến ${log.number} đã giao cho người khác.`, log.operator)
  if (slotText(log) !== slotText(plan)) notifyCustomer(data, ticket, actor.now, `Lịch bay đã đổi: ${slotText(plan)}.`)
  notifyStaff(data, ticket, actor, `Kế hoạch chuyến ${log.number}: ${slotText(plan)}.`, plan.operator, log.number)
  // Kế hoạch đổi thì xác nhận bay có điều kiện của bản cũ không còn giá trị.
  Object.assign(log, plan, {
    version: log.version + 1,
    requirement: ticket.version,
    conditional: null,
    review: '',
    released: false,
  })
  record(ticket, actor, `Đổi kế hoạch chuyến ${log.number}: ${describe(plan)}`)
  return log.number
}

export function proposeAlternative(
  data: RequestsData,
  actor: Actor,
  code: string,
  option: Alternative,
  draft: PlanDraft,
  reason: string,
) {
  const ticket = plannable(data, actor, code)
  proposeMission(data, actor, code, {
    date: option.date,
    shift: option.shift,
    summary: '',
    areaHa: '',
    reason,
  })
  ticket.planDraft = structuredClone(draft)
}

export function recordWaiting(data: RequestsData, actor: Actor, code: string, draft: PlanDraft, reason: string) {
  const ticket = plannable(data, actor, code)
  const waiting = requireText(reason, 'Vui lòng nhập điều đang chờ')
  ticket.planDraft = structuredClone({ ...draft, waiting })
  record(ticket, actor, `Tạm chờ lập kế hoạch: ${waiting}`)
}

export function confirmReturned(data: RequestsData, actor: Actor, code: string, reason: string) {
  const ticket = plannable(data, actor, code)
  const log = returnedLog(ticket)
  if (!log) throw new RuleError('Không có chuyến nào Operator đang trả lại.')
  log.cancelReason = requireText(reason, 'Vui lòng nhập lý do hủy chuyến')
  log.status = 'CANCELLED'
  record(ticket, actor, `Hủy chuyến ${log.number} do không cất cánh`)
  notifyStaff(data, ticket, actor, `Manager đã hủy chuyến ${log.number}.`, log.operator, log.number)
}

function findLog(ticket: MissionTicket, number: number) {
  const log = ticket.logs.find((item) => item.number === number)
  if (!log) throw new RuleError('Không tìm thấy chuyến bay này.')
  return log
}

export const canChangeLog = (ticket: MissionTicket, log: FlightLog, me: string) =>
  managerMissionActions(ticket, me).plan && log.status === 'PLANNED' && !log.returned

export const slotOf = (log: FlightLog): TimeOption => ({
  date: log.date,
  shift: minutes(log.start) < 12 * 60 ? 'MORNING' : 'AFTERNOON',
  start: log.start,
  end: log.end,
})

export function changeOperator(
  data: RequestsData,
  actor: Actor,
  code: string,
  number: number,
  operator: string,
  note: string,
) {
  const ticket = find(data, code)
  const log = findLog(ticket, number)
  if (!canChangeLog(ticket, log, actor.name)) throw new RuleError('Chuyến bay này không còn đổi Operator được.')
  if (operator === log.operator) throw new RuleError('Vui lòng chọn Operator khác')
  const option = operatorOptions(data, ticket, slotOf(log), number).find((item) => item.id === operator)
  if (!option) throw new RuleError('Vui lòng chọn Operator')
  if (option.problem) throw new RuleError(`${option.name}: ${option.problem.toLowerCase()}`)
  log.history.unshift({
    version: log.version,
    at: actor.now,
    text: describe(log),
    reason: note.trim() || 'Đổi Operator',
  })
  record(ticket, actor, `Đổi Operator chuyến ${number}: ${log.operator} sang ${operator}`)
  notifyStaff(data, ticket, actor, `Chuyến ${number} đã giao cho người khác.`, log.operator)
  notifyStaff(data, ticket, actor, `Bạn được giao chuyến ${number}, ${slotText(log)}.`, operator, number)
  Object.assign(log, { operator, version: log.version + 1, conditional: null })
}

const oversees = (ticket: MissionTicket, me: string) => ticket.manager === me || isMine(ticket, me)

export const canDecideConditional = (ticket: MissionTicket, log: FlightLog, me: string) =>
  log.status === 'PLANNED' &&
  !log.returned &&
  !isStale(ticket, log) &&
  log.conditional?.status === 'PENDING' &&
  oversees(ticket, me)

export function decideConditional(
  data: RequestsData,
  actor: Actor,
  code: string,
  number: number,
  approve: boolean,
  response: string,
) {
  const ticket = find(data, code)
  const log = findLog(ticket, number)
  if (!canDecideConditional(ticket, log, actor.name))
    throw new RuleError('Không có yêu cầu bay có điều kiện nào đang chờ bạn.')
  log.conditional!.response = approve ? response.trim() : requireText(response, 'Vui lòng nhập lý do từ chối')
  log.conditional!.status = approve ? 'APPROVED' : 'REJECTED'
  record(ticket, actor, `${approve ? 'Đồng ý' : 'Từ chối'} bay có điều kiện chuyến ${number}`)
  notifyStaff(
    data,
    ticket,
    actor,
    `Manager ${approve ? 'đồng ý' : 'từ chối'} cho bay có điều kiện chuyến ${number}.`,
    log.operator,
    number,
  )
}

/** Vị trí minh họa của các điểm tại ruộng, suy từ ranh giới để vẽ lên bản đồ. */
export function pointPosition(data: RequestsData, ticket: MissionTicket, place: string): Point | null {
  const field = data.fields.find((item) => item.id === ticket.terms.fieldId)
  if (!fieldPoints[place] || !field?.polygon.length) return field?.pin ?? null
  const middle = (from: Point, to: Point): Point => [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2]
  const [first, second] = field.polygon.toSorted((a, b) => (place === 'west' ? a[0] - b[0] : a[1] - b[1]))
  return place === 'gate' ? field.polygon.toSorted((a, b) => b[0] - a[0])[0] : middle(first, second)
}

/** Kết luận mẫu cho tới khi có DSS thật (C3). */
export function sampleAssessment(log: FlightPlan & Partial<Pick<FlightLog, 'conditional'>>) {
  return log.conditional || log.start === '15:10' ? 'Bay có điều kiện' : 'Có thể bay'
}

export const slotText = (slot: { date: string; start: string; end: string }) =>
  `${formatDay(slot.date)}, ${slot.start}–${slot.end}`
export const shiftText = (shift: Shift) => shiftLabels[shift]
