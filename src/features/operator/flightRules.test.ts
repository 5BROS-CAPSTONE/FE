import { describe, expect, it } from 'vitest'
import { managerMissionStep } from '@/features/manager/managerSteps'
import { resolveMission } from '@/features/manager/missionRules'
import { changeOperator, decideConditional } from '@/features/manager/planning'
import { staffNotifications } from '@/features/requests/ticketRules'
import type { RequestsData } from '@/features/requests/types'
import { seedRequests } from '@/mocks/requests'
import { operators } from '@/mocks/staff'
import {
  canTakeOff,
  confirmLanding,
  finishFlight,
  handOverResult,
  holdFlight,
  ownFlights,
  reportIncident,
  requestConditional,
  returnFlight,
  savePreflight,
  takeOff,
  toInputTime,
  type CheckInput,
  type ResultInput,
} from './flightRules'
import { flightStep } from './operatorItems'

const now = new Date('2026-12-23T02:20:00.000Z')
const later = (minutes: number) => new Date(+now + minutes * 60_000)
const me = operators[0]
const other = operators[1]
const manager = 'Trần Minh Quân'
const as = (name: string, at = now) => ({ customerId: '', name, now: at.toISOString() })
const code = 'S8-027'
const drone = {
  name: 'T20P(2)',
  model: 'T20P',
  batteries: ['PIN-T20P-02'],
  maxFlightTimeMin: 14.5,
  maxWindMs: 6,
  minTempC: 0,
  maxTempC: 45,
}

const seed = () => seedRequests('KH-0381', 'Nguyễn Văn An', now, manager, me)
const find = (data: RequestsData, ticketCode = code) => {
  const ticket = data.missionTickets.find((item) => item.code === ticketCode)!
  return { ticket, log: ticket.logs[0] }
}
const input = (patch: Partial<CheckInput> = {}, at = now): CheckInput => ({
  batteries: ['100'],
  batteryAt: toInputTime(at),
  wind: '2',
  rain: 'no',
  temperature: '30',
  rainfall: '',
  weatherAt: toInputTime(at),
  source: 'Tự đo tại ruộng',
  droneConfirmed: true,
  ready: true,
  correction: '',
  ...patch,
})
const check = (data: RequestsData, patch: Partial<CheckInput> = {}, at = now) =>
  savePreflight(data, as(me, at), code, 1, drone, input(patch, at))
const result = (patch: Partial<ResultInput> = {}): ResultInput => ({
  outcome: 'complete',
  landedAt: toInputTime(later(20)),
  landing: 'west',
  areaHa: '1',
  material: '',
  summary: 'Đã quét hết ruộng',
  stopReason: '',
  areaNote: '',
  evidence: '',
  batteries: [''],
  batteryAt: '',
  ...patch,
})
const flying = () => {
  const data = seed()
  check(data)
  takeOff(data, as(me), code, 1)
  return data
}

describe('chuyến của ai người đó làm', () => {
  it('danh sách chỉ có chuyến của mình, thao tác trên chuyến người khác bị từ chối', () => {
    const data = seed()
    expect(ownFlights(data, me).length).toBeGreaterThan(0)
    expect(ownFlights(data, me).every(({ log }) => log.operator === me)).toBe(true)
    const intruder = as(other)
    const attempts = [
      () => savePreflight(data, intruder, code, 1, drone, input()),
      () => takeOff(data, intruder, code, 1),
      () => returnFlight(data, intruder, code, 1, 'x'),
      () => confirmLanding(data, intruder, code, 1),
      () => finishFlight(data, intruder, code, 1, drone, result()),
      () => handOverResult(data, intruder, code, 1),
    ]
    for (const attempt of attempts) expect(attempt).toThrow('Không tìm thấy')
  })

  it('đổi Operator thì người cũ mất quyền, người mới được báo và phải tự kiểm tra lại', () => {
    const data = seed()
    check(data)
    changeOperator(data, as(manager), code, 1, other, 'Đổi ca')
    const { ticket, log } = find(data)
    expect(ownFlights(data, me).some(({ ticket }) => ticket.code === code)).toBe(false)
    expect(canTakeOff(ticket, log, now)).toBe(false)
    expect(staffNotifications(data, other).some((item) => item.code === code)).toBe(true)
  })
})

describe('kiểm tra trước bay', () => {
  it.each([
    [{ batteries: [''] }, 'mức pin'],
    [{ batteries: ['120'] }, 'từ 0 đến 100'],
    [{ wind: '' }, 'tốc độ gió'],
    [{ rain: null }, 'mưa'],
    [{ ready: false }, 'xác nhận'],
    [{ weatherAt: toInputTime(later(5)) }, 'tương lai'],
    [{ batteryAt: toInputTime(later(-31)) }, '30 phút'],
  ] as [Partial<CheckInput>, string][])('chặn số đo không hợp lệ %o', (patch, message) => {
    const data = seed()
    expect(() => check(data, patch)).toThrow(message)
    expect(find(data).log.checks ?? []).toHaveLength(0)
  })

  it('gió chạm giới hạn, mưa hoặc pin yếu thì không được cất cánh', () => {
    for (const patch of [{ wind: '6' }, { rain: 'yes' as const }, { batteries: ['20'] }]) {
      const data = seed()
      check(data, patch)
      const { log } = find(data)
      expect(log.checks![0].result).toBe('NO_FLY')
      expect(() => takeOff(data, as(me), code, 1)).toThrow()
      expect(() => requestConditional(data, as(me), code, 1, ['Quay về sớm'], '')).toThrow()
    }
  })

  it('số đo quá 30 phút thì khóa cất cánh', () => {
    const data = seed()
    check(data)
    const { ticket, log } = find(data)
    expect(canTakeOff(ticket, log, later(30))).toBe(true)
    expect(canTakeOff(ticket, log, later(31))).toBe(false)
    expect(flightStep(ticket, log, later(31)).title).toBe('Số đo đã hết hạn')
    expect(() => takeOff(data, as(me, later(31)), code, 1)).toThrow()
  })

  it('đo lại khi số cũ còn hiệu lực thì phải có lý do, số cũ vẫn giữ lại', () => {
    const data = seed()
    check(data)
    expect(() => check(data, {}, later(2))).toThrow('lý do đo lại')
    check(data, { correction: 'Đổi pin' }, later(2))
    expect(find(data).log.checks).toHaveLength(2)
  })
})

describe('bay có điều kiện', () => {
  const windy = { wind: '5' }

  it('chỉ cất cánh được khi Manager đồng ý, đo lại thì phê duyệt cũ mất hiệu lực', () => {
    const data = seed()
    check(data, windy)
    const { ticket, log } = find(data)
    expect(log.checks![0].result).toBe('DEGRADED')
    expect(() => takeOff(data, as(me), code, 1)).toThrow()
    expect(() => requestConditional(data, as(me), code, 1, [], '')).toThrow('ít nhất một')
    expect(() => requestConditional(data, as(me), code, 1, ['Bay kèm quan sát viên'], '')).toThrow('Danh mục')
    requestConditional(data, as(me), code, 1, ['Quay về sớm hơn khi pin giảm'], '')
    expect(() => takeOff(data, as(me), code, 1)).toThrow()
    decideConditional(data, as(manager), code, 1, true, '')
    expect(canTakeOff(ticket, log, now)).toBe(true)
    check(data, { ...windy, correction: 'Đo lại gió' }, later(3))
    expect(canTakeOff(ticket, log, later(3))).toBe(false)
  })

  it('Manager từ chối thì Operator thấy lý do và gửi lại được', () => {
    const data = seed()
    check(data, windy)
    requestConditional(data, as(me), code, 1, ['Quay về sớm hơn khi pin giảm'], '')
    decideConditional(data, as(manager), code, 1, false, 'Gió còn tăng')
    const { ticket, log } = find(data)
    expect(flightStep(ticket, log, now).detail).toBe('Gió còn tăng')
    requestConditional(data, as(me), code, 1, ['Giới hạn tốc độ bay'], '')
    expect(log.conditional!.status).toBe('PENDING')
  })
})

describe('từ không cất cánh đến giao kết quả', () => {
  it('tạm chờ thì báo Manager nhưng chuyến vẫn giữ lịch và đo lại được', () => {
    const data = seed()
    expect(() => holdFlight(data, as(other), code, 1, 'x')).toThrow('Không tìm thấy')
    expect(() => holdFlight(data, as(me), code, 1, '')).toThrow('lý do')
    holdFlight(data, as(me), code, 1, 'Chờ gió giảm')
    const { ticket, log } = find(data)
    expect(log).toMatchObject({ status: 'PLANNED', returned: null, hold: { reason: 'Chờ gió giảm' } })
    expect(staffNotifications(data, ticket.manager!)[0].text).toContain('tạm chờ')
    check(data)
    takeOff(data, as(me), code, 1)
    expect(log.hold).toBeNull()
  })

  it('không cất cánh thì cần lý do, báo Manager và khóa chuyến', () => {
    const data = seed()
    expect(() => returnFlight(data, as(me), code, 1, ' ')).toThrow('lý do')
    returnFlight(data, as(me), code, 1, 'Đường vào ngập')
    const { ticket, log } = find(data)
    expect(log.returned!.reason).toBe('Đường vào ngập')
    expect(ticket.messages.at(-1)!.internal).toBe(true)
    expect(staffNotifications(data, ticket.manager!)[0].text).toContain('không cất cánh')
    expect(() => check(data)).toThrow('không cất cánh')
  })

  it('sự cố phải xảy ra sau lúc cất cánh', () => {
    const data = flying()
    const incident = {
      type: 'Thiết bị',
      severity: 'severe' as const,
      at: toInputTime(later(-10)),
      details: 'Rung mạnh',
      action: '',
      actedAt: '',
      result: '',
      evidence: '',
    }
    expect(() => reportIncident(data, as(me, later(5)), code, 1, incident)).toThrow('cất cánh')
    reportIncident(data, as(me, later(5)), code, 1, { ...incident, at: toInputTime(later(4)) })
    expect(find(data).log.incidents).toHaveLength(1)
    const handled = { ...incident, at: toInputTime(later(4)), action: 'Giảm tốc' }
    const report = (actedAt: string) => reportIncident(data, as(me, later(5)), code, 1, { ...handled, actedAt })
    expect(() => report('')).toThrow('thời điểm xử lý')
    expect(() => report(toInputTime(later(3)))).toThrow('từ lúc xảy ra')
    report(toInputTime(later(5)))
    expect(find(data).log.incidents).toHaveLength(2)
  })

  it('phải hạ cánh an toàn, ghi đủ kết quả rồi giao thì Manager mới gửi khách được', () => {
    const data = flying()
    const at = as(me, later(25))
    const finish = (patch: Partial<ResultInput> = {}) => finishFlight(data, at, code, 1, drone, result(patch))
    expect(() => finish()).toThrow('hạ cánh an toàn')
    confirmLanding(data, as(me, later(20)), code, 1)
    expect(() => finish({ outcome: null })).toThrow('kết quả')
    expect(() => finish({ areaHa: '999' })).toThrow('diện tích')
    expect(() => finish({ summary: '' })).toThrow('phần việc')
    expect(() => finish({ outcome: 'abort' })).toThrow('lý do dừng')
    expect(() => finish({ landedAt: toInputTime(later(-5)) })).toThrow('cất cánh')
    finish()
    const { ticket, log } = find(data)
    expect(log).toMatchObject({ status: 'COMPLETED', execution: { minutes: 20, areaHa: 1 } })
    const boss = as(ticket.manager!)
    expect(managerMissionStep(ticket, boss.name).needsYou).toBe(false)
    expect(() => resolveMission(data, boss, code, 'Xong')).toThrow('chưa giao')
    handOverResult(data, at, code, 1)
    expect(() => handOverResult(data, at, code, 1)).toThrow()
    resolveMission(data, boss, code, 'Xong')
    expect(ticket.status).toBe('RESOLVED')
  })
})
