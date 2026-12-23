import { activeActions } from '@/features/expert/policyRules'
import { record, requireTicket } from '@/features/manager/common'
import { allLogs, fieldPoints, isStale, missionArea, staleReason } from '@/features/manager/planning'
import type { Actor } from '@/features/requests/ticketRules'
import { notifyStaff, requireText, RuleError } from '@/features/requests/ticketRules'
import type { FlightLog, MissionTicket, RequestsData } from '@/features/requests/types'
import { currentCheck, evaluate, readingMinutes, type FlightDrone } from './preflight'

/** Operator chỉ thấy chuyến được giao cho mình; chuyến của người khác coi như không tồn tại. */
export const ownFlights = (data: RequestsData, me: string) => allLogs(data).filter(({ log }) => log.operator === me)

function requireFlight(data: RequestsData, actor: Actor, code: string, number: number) {
  const ticket = requireTicket(data.missionTickets, code)
  const log = ticket.logs.find((item) => item.number === number && item.operator === actor.name)
  if (!log) throw new RuleError('Không tìm thấy chuyến bay này trong danh sách của bạn.')
  return { ticket, log }
}

/** Vì sao chuyến đã lên lịch chưa kiểm tra và cất cánh được; rỗng là không vướng. */
export function flightHold(ticket: MissionTicket, log: FlightLog) {
  if (log.returned)
    return `Bạn đã báo không cất cánh vì “${log.returned.reason}”. Manager sẽ hủy chuyến này và xếp lại lịch.`
  if (ticket.cancelRequest?.status === 'PENDING') return 'Khách đang xin hủy phiếu, chờ Manager duyệt.'
  if (ticket.status !== 'IN_PROGRESS') return 'Phiếu đang chờ khách trả lời hoặc đã đổi trạng thái.'
  if (isStale(ticket, log)) return `${staleReason(ticket, log)} Chờ Manager cập nhật kế hoạch.`
  return ''
}

/* ---- Thời gian: ô nhập dùng giờ Việt Nam, chính xác tới phút ---- */

const zone = '+07:00'
export const toInputTime = (moment: string | Date) =>
  new Date(new Date(moment).getTime() + 7 * 3_600_000).toISOString().slice(0, 16)

const minuteOf = (moment: string) => Math.floor(Date.parse(moment) / 60_000)

function readTime(value: string, label: string, now: string) {
  const moment = `${value}:00${zone}`
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(value) || Number.isNaN(Date.parse(moment)))
    throw new RuleError(`Vui lòng nhập ${label}`)
  if (minuteOf(moment) > minuteOf(now)) throw new RuleError(`Không thể chọn ${label} trong tương lai`)
  return moment
}

function readNumber(value: string, label: string, max = Infinity, min = 0) {
  const number = Number(value.replace(',', '.'))
  if (!value.trim() || !Number.isFinite(number)) throw new RuleError(`Vui lòng nhập ${label}`)
  if (number < min || number > max)
    throw new RuleError(
      max === Infinity ? `Giá trị ${label} không hợp lệ` : `Giá trị ${label} phải từ ${min} đến ${max}`,
    )
  return number
}

const text = (value: number) => value.toLocaleString('vi-VN', { maximumFractionDigits: 2 })
const startOf = (log: FlightLog) => log.takeoffAt ?? `${log.date}T${log.start}:00${zone}`

/* ---- Trước bay ---- */

export interface CheckInput {
  batteries: string[]
  batteryAt: string
  wind: string
  rain: 'yes' | 'no' | null
  temperature: string
  /** Chỉ hỏi khi có mưa. */
  rainfall: string
  weatherAt: string
  /** Thời tiết điền sẵn hay tự đo. */
  source: string
  droneConfirmed: boolean
  ready: boolean
  correction: string
}

export function savePreflight(
  data: RequestsData,
  actor: Actor,
  code: string,
  number: number,
  drone: FlightDrone,
  input: CheckInput,
) {
  const { ticket, log } = requireFlight(data, actor, code, number)
  const hold = log.status === 'PLANNED' ? flightHold(ticket, log) : 'Chuyến bay này đã cất cánh hoặc đã kết thúc.'
  if (hold) throw new RuleError(hold)
  if (!drone.batteries.length) throw new RuleError('Drone chưa gắn pin nên chưa kiểm tra trước bay được.')
  const batteries = drone.batteries.map((name, index) =>
    readNumber(input.batteries[index] ?? '', `mức pin ${name}`, 100),
  )
  const batteryAt = readTime(input.batteryAt, 'thời điểm đo pin', actor.now)
  const wind = readNumber(input.wind, 'tốc độ gió', 60)
  if (!input.rain) throw new RuleError('Vui lòng chọn tình trạng mưa')
  const temperature = input.temperature.trim() ? readNumber(input.temperature, 'nhiệt độ', 60, -20) : null
  const rainfall = input.rain === 'yes' && input.rainfall.trim() ? readNumber(input.rainfall, 'lượng mưa', 500) : null
  const weatherAt = readTime(input.weatherAt, 'thời điểm đo thời tiết', actor.now)
  const oldest = Math.min(Date.parse(batteryAt), Date.parse(weatherAt))
  const validUntil = new Date(oldest + readingMinutes * 60_000)
  if (+validUntil < Date.parse(actor.now))
    throw new RuleError(`Số đo đã quá ${readingMinutes} phút. Hãy đo lại rồi nhập số mới.`)
  if (!input.droneConfirmed || !input.ready) throw new RuleError('Vui lòng xác nhận đủ hai mục kiểm tra drone')
  const replaced = currentCheck(ticket, log, new Date(actor.now))
  const correction = replaced ? requireText(input.correction, 'Vui lòng nhập lý do đo lại') : ''

  const readings = { batteries, wind, rain: input.rain === 'yes', temperature }
  ;(log.checks ??= []).unshift({
    at: actor.now,
    ...evaluate(data, ticket, log, drone, readings),
    inputs: [
      ...drone.batteries.map((name, index): [string, string] => [name, `${text(batteries[index])}%`]),
      ['Gió', `${text(wind)} m/s`],
      ['Mưa', readings.rain ? (rainfall === null ? 'Có' : `Có, ${text(rainfall)} mm`) : 'Không'],
      ['Nhiệt độ', temperature === null ? 'Chưa đo' : `${text(temperature)} °C`],
      ['Nguồn thời tiết', input.source],
    ],
    actions: [],
    planVersion: log.version,
    operator: actor.name,
    validUntil: validUntil.toISOString(),
    correction,
    entered: {
      batteries: input.batteries,
      batteryAt: input.batteryAt,
      wind: input.wind,
      rain: input.rain,
      rainfall: input.rainfall,
      source: input.source,
      temperature: input.temperature,
      weatherAt: input.weatherAt,
    },
  })
  // Số đo mới thì yêu cầu và phê duyệt theo số đo cũ không còn giá trị.
  if (log.conditional) record(ticket, actor, `Đo lại chuyến ${number}, yêu cầu bay có điều kiện trước đó hết hiệu lực`)
  log.conditional = null
  if (log.checks![0].result !== 'NO_FLY') log.hold = null
  record(ticket, actor, `Kiểm tra trước bay chuyến ${number}`)
}

export const canRequestConditional = (ticket: MissionTicket, log: FlightLog, now: Date) =>
  log.status === 'PLANNED' &&
  !flightHold(ticket, log) &&
  currentCheck(ticket, log, now)?.result === 'DEGRADED' &&
  (!log.conditional || log.conditional.status === 'REJECTED')

export function requestConditional(
  data: RequestsData,
  actor: Actor,
  code: string,
  number: number,
  actions: string[],
  note: string,
) {
  const { ticket, log } = requireFlight(data, actor, code, number)
  if (!canRequestConditional(ticket, log, new Date(actor.now)))
    throw new RuleError('Chỉ xin bay có điều kiện khi số đo còn hiệu lực và kết quả là bay có điều kiện.')
  if (!actions.length) throw new RuleError('Vui lòng chọn ít nhất một cách bay an toàn hơn')
  const allowed = activeActions(data.policy).map((action) => action.name)
  if (!actions.every((action) => allowed.includes(action)))
    throw new RuleError('Danh mục hành động vừa thay đổi. Vui lòng chọn lại.')
  log.checks![0].actions = actions
  log.conditional = {
    reason: note.trim() || `Đề nghị cho bay với điều kiện: ${actions.join(', ').toLocaleLowerCase('vi')}.`,
    at: actor.now,
    status: 'PENDING',
    response: '',
  }
  record(ticket, actor, `Xin bay có điều kiện chuyến ${number}`)
  notifyStaff(data, ticket, actor, `Operator xin bay có điều kiện chuyến ${number}.`, ticket.manager, number)
}

export function canTakeOff(ticket: MissionTicket, log: FlightLog, now: Date) {
  if (log.status !== 'PLANNED' || flightHold(ticket, log)) return false
  const check = currentCheck(ticket, log, now)
  return check?.result === 'FLY' || (check?.result === 'DEGRADED' && log.conditional?.status === 'APPROVED')
}

export function takeOff(data: RequestsData, actor: Actor, code: string, number: number) {
  const { ticket, log } = requireFlight(data, actor, code, number)
  if (!canTakeOff(ticket, log, new Date(actor.now)))
    throw new RuleError('Cần số đo còn hiệu lực và kết quả cho phép bay trước khi cất cánh.')
  log.status = 'IN_FLIGHT'
  log.takeoffAt = actor.now
  log.hold = null
  record(ticket, actor, `Cất cánh chuyến ${number}`)
  notifyStaff(data, ticket, actor, `Chuyến ${number} đã cất cánh.`, ticket.manager, number)
}

export const canReturn = (ticket: MissionTicket, log: FlightLog) =>
  log.status === 'PLANNED' && !log.returned && ticket.status === 'IN_PROGRESS'

export function returnFlight(data: RequestsData, actor: Actor, code: string, number: number, reason: string) {
  const { ticket, log } = requireFlight(data, actor, code, number)
  if (!canReturn(ticket, log)) throw new RuleError('Chuyến bay này không còn báo không cất cánh được.')
  const why = requireText(reason, 'Vui lòng nhập lý do không cất cánh')
  log.returned = { reason: why, at: actor.now }
  log.hold = null
  log.conditional = null
  ticket.messages.push({ at: actor.now, actor: actor.name, text: why, internal: true })
  record(ticket, actor, `Operator báo không cất cánh chuyến ${number}`)
  notifyStaff(data, ticket, actor, `Operator báo chuyến ${number} không cất cánh.`, ticket.manager, number)
}

/** Tạm chờ tại ruộng: báo Manager biết nhưng chuyến vẫn giữ lịch. */
export function holdFlight(data: RequestsData, actor: Actor, code: string, number: number, reason: string) {
  const { ticket, log } = requireFlight(data, actor, code, number)
  if (!canReturn(ticket, log)) throw new RuleError('Chuyến bay này không còn chờ cất cánh.')
  const why = requireText(reason, 'Vui lòng nhập lý do tạm chờ')
  log.hold = { reason: why, at: actor.now }
  ticket.messages.push({ at: actor.now, actor: actor.name, text: `Chuyến ${number} tạm chờ: ${why}`, internal: true })
  record(ticket, actor, `Operator báo tạm chờ chuyến ${number}`)
  notifyStaff(data, ticket, actor, `Operator báo chuyến ${number} đang tạm chờ.`, ticket.manager, number)
}

/* ---- Đang bay ---- */

export const incidentTypes = ['Thiết bị', 'Thời tiết', 'Tác nghiệp', 'Khác']

export interface IncidentInput {
  type: string
  severity: 'light' | 'severe' | null
  at: string
  details: string
  action: string
  actedAt: string
  result: string
  evidence: string
}

export function reportIncident(data: RequestsData, actor: Actor, code: string, number: number, input: IncidentInput) {
  const { ticket, log } = requireFlight(data, actor, code, number)
  if (log.status !== 'IN_FLIGHT' || log.safeAt) throw new RuleError('Chỉ báo sự cố khi chuyến bay đang diễn ra.')
  if (!incidentTypes.includes(input.type)) throw new RuleError('Vui lòng chọn loại sự cố')
  if (!input.severity) throw new RuleError('Vui lòng chọn mức độ sự cố')
  const at = readTime(input.at, 'thời điểm xảy ra', actor.now)
  if (minuteOf(at) < minuteOf(startOf(log))) throw new RuleError('Thời điểm xảy ra phải từ lúc cất cánh')
  const action = input.action.trim()
  const actedAt = action ? readTime(input.actedAt, 'thời điểm xử lý', actor.now) : undefined
  if (actedAt && minuteOf(actedAt) < minuteOf(at)) throw new RuleError('Thời điểm xử lý phải từ lúc xảy ra sự cố')
  const severe = input.severity === 'severe'
  ;(log.incidents ??= []).push({
    type: input.type,
    severe,
    at,
    details: requireText(input.details, 'Vui lòng nhập diễn biến sự cố'),
    action,
    actedAt,
    result: input.result.trim(),
    evidence: input.evidence.trim(),
  })
  record(ticket, actor, `Ghi sự cố chuyến ${number}`)
  const level = severe ? 'nghiêm trọng' : 'nhẹ'
  notifyStaff(data, ticket, actor, `Chuyến ${number} có sự cố ${level}.`, ticket.manager, number)
}

export function confirmLanding(data: RequestsData, actor: Actor, code: string, number: number) {
  const { ticket, log } = requireFlight(data, actor, code, number)
  if (log.status !== 'IN_FLIGHT' || log.safeAt) throw new RuleError('Chuyến bay này không chờ xác nhận hạ cánh.')
  log.safeAt = actor.now
  record(ticket, actor, `Chuyến ${number} đã hạ cánh an toàn`)
}

/* ---- Sau bay ---- */

/** Nơi hạ cánh thực tế có thể khác kế hoạch, nên cho chọn mọi điểm tại ruộng và trạm đang hoạt động. */
export const landingChoices = (data: RequestsData) => [
  ...Object.entries(fieldPoints).map(([value, label]) => ({ value, label })),
  ...data.stations
    .filter((station) => station.active && station.points.some((point) => point.active && point.use !== 'TAKEOFF'))
    .map((station) => ({ value: `station:${station.id}`, label: station.name })),
]

export interface ResultInput {
  outcome: 'complete' | 'abort' | null
  landedAt: string
  landing: string
  areaHa: string
  material: string
  summary: string
  stopReason: string
  areaNote: string
  evidence: string
  /** Để trống khi chưa đo. */
  batteries: string[]
  batteryAt: string
}

export function finishFlight(
  data: RequestsData,
  actor: Actor,
  code: string,
  number: number,
  drone: FlightDrone,
  input: ResultInput,
) {
  const { ticket, log } = requireFlight(data, actor, code, number)
  if (log.status !== 'IN_FLIGHT' || !log.safeAt)
    throw new RuleError('Hãy xác nhận drone đã hạ cánh an toàn trước khi ghi kết quả.')
  if (!input.outcome) throw new RuleError('Vui lòng chọn kết quả chuyến bay')
  const landedAt = readTime(input.landedAt, 'thời điểm hạ cánh', actor.now)
  if (minuteOf(landedAt) < minuteOf(startOf(log))) throw new RuleError('Thời điểm hạ cánh phải từ lúc cất cánh')
  const place = landingChoices(data).find((option) => option.value === input.landing)
  if (!place) throw new RuleError('Vui lòng chọn nơi hạ cánh thực tế')
  const aborted = input.outcome === 'abort'
  const areaHa = readNumber(input.areaHa, 'diện tích đã làm (ha)', missionArea(data, ticket))
  if (!aborted && areaHa === 0) throw new RuleError('Chuyến hoàn thành phải có diện tích đã làm lớn hơn 0')
  const { type } = ticket.terms
  const material =
    type !== 'SURVEY' && input.material.trim() ? text(readNumber(input.material, 'lượng vật tư đã dùng')) : ''
  const measured = drone.batteries.flatMap((name, index) =>
    input.batteries[index]?.trim()
      ? [`${name}: ${text(readNumber(input.batteries[index], `mức pin ${name}`, 100))}%`]
      : [],
  )
  const batteryAt = measured.length ? readTime(input.batteryAt, 'thời điểm đo pin sau bay', actor.now) : undefined
  if (batteryAt && minuteOf(batteryAt) < minuteOf(landedAt))
    throw new RuleError('Thời điểm đo pin phải sau khi hạ cánh')
  log.execution = {
    areaHa,
    minutes: minuteOf(landedAt) - minuteOf(startOf(log)),
    summary: requireText(input.summary, 'Vui lòng nhập phần việc đã làm'),
    stopReason: aborted ? requireText(input.stopReason, 'Vui lòng nhập lý do dừng giữa chừng') : '',
    battery: measured.join(', '),
    material: material && `${material} ${type === 'SPRAY' ? 'L dung dịch' : 'kg phân'}`,
    evidence: input.evidence.trim(),
    areaNote: input.areaNote.trim(),
    batteryAt,
  }
  log.landed = {
    stationId: input.landing.startsWith('station:') ? input.landing.slice(8) : null,
    place: place.label,
    at: landedAt,
    receivedAt: null,
  }
  log.status = aborted ? 'ABORTED' : 'COMPLETED'
  log.handover = { at: null }
  record(ticket, actor, `Lưu kết quả chuyến ${number}`)
}

export const awaitsHandover = (log: FlightLog) => !!log.handover && !log.handover.at

export function handOverResult(data: RequestsData, actor: Actor, code: string, number: number) {
  const { ticket, log } = requireFlight(data, actor, code, number)
  if (!awaitsHandover(log)) throw new RuleError('Chuyến bay này không có kết quả nào chờ giao.')
  log.handover = { at: actor.now }
  record(ticket, actor, `Giao kết quả chuyến ${number} cho Manager`)
  const outcome = log.status === 'ABORTED' ? 'dừng giữa chừng' : 'đã bay xong'
  notifyStaff(data, ticket, actor, `Chuyến ${number} ${outcome}, Operator đã giao kết quả.`, ticket.manager, number)
}
