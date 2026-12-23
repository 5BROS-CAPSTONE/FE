import { describe, expect, it } from 'vitest'
import { approveChange } from '@/features/requests/missionTicketRules'
import type { MissionTicket, RequestsData } from '@/features/requests/types'
import { dssGroups } from '@/mocks/dss'
import { seedRequests } from '@/mocks/requests'
import { deactivateField, flyingOver, resolveFieldTicket } from './fieldRules'
import { managerMissionStep } from './managerSteps'
import {
  acceptMission,
  cancelMission,
  managerMissionActions,
  proposeMission,
  resolveMission,
  reviewMission,
} from './missionRules'
import {
  alternatives,
  changeDraft,
  chosenSlot,
  confirmReturned,
  decideConditional,
  draftFor,
  droneOptions,
  isStale,
  operatorOptions,
  publishPlan,
  receiveDrone,
  startProblem,
  timeOptions,
  type DroneResource,
} from './planning'
import { dssReport, missionSummary, reviewOverride } from './reports'
import { staffItems } from './staffItems'
import { deactivateStation, dronesAt, moveDrone, stationErrors, stationInput } from './stationRules'

const now = new Date('2026-12-23T02:00:00.000Z')
const me = 'Trần Minh Quân'
const actor = { customerId: '', name: me, now: now.toISOString() }
const drones: DroneResource[] = ['d-t20p-1', 'd-t20p-2', 'd-t20p-3'].map((id) => ({
  id,
  name: id,
  model: 'T20P',
  problem: '',
  maxFlightTimeMin: 15,
}))
const seed = () => seedRequests('KH-0381', 'Nguyễn Văn An', now)
const get = (data: RequestsData, code: string) => data.missionTickets.find((ticket) => ticket.code === code)!
const attempt = (action: () => unknown) => {
  try {
    action()
    return null
  } catch (error) {
    return (error as Error).message
  }
}

/** Đi hết các bước của wizard bằng lựa chọn đầu tiên dùng được. */
function planFirst(data: RequestsData, ticket: MissionTicket) {
  let draft = changeDraft(draftFor(ticket), { mode: 'ON_SITE', takeoff: 'west', landing: 'west' })
  const options = timeOptions(data, ticket, draft, now)
  for (const option of options) {
    draft = changeDraft(draft, { start: option.start, date: ticket.terms.date })
    const slot = chosenSlot(data, ticket, draft, now)!
    const drone = droneOptions(data, ticket, draft, slot, drones, null).find((item) => !item.problem)
    const operator = operatorOptions(data, ticket, slot, null).find((item) => !item.problem)
    if (drone && operator) return changeDraft(changeDraft(draft, { droneId: drone.id }), { operator: operator.id })
  }
  throw new Error('Không có phương án')
}

function accepted(data: RequestsData) {
  const ticket = get(data, 'S8-020')
  if (ticket.status === 'SUBMITTED') reviewMission(data, actor, ticket.code)
  acceptMission(data, actor, ticket.code)
  return ticket
}

describe('phiếu nhiệm vụ', () => {
  it('Manager khác không thao tác được phiếu của người đang giữ', () => {
    const data = seed()
    const ticket = accepted(data)
    const others = managerMissionActions(ticket, 'Nguyễn Minh')
    expect(others.plan || others.propose || others.resolve || others.cancel).toBeFalsy()
    expect(attempt(() => cancelMission(data, { ...actor, name: 'Nguyễn Minh' }, ticket.code, 'Lý do'))).toBeTruthy()
    expect(managerMissionStep(ticket, 'Nguyễn Minh').needsYou).toBe(false)
  })

  it('chưa bay thì không gửi kết quả được', () => {
    const data = seed()
    const ticket = accepted(data)
    expect(attempt(() => resolveMission(data, actor, ticket.code, 'Xong'))).toBeTruthy()
    expect(ticket.status).toBe('IN_PROGRESS')
  })

  it('đề xuất chỉ có hiệu lực sau khi khách đồng ý, lịch cũ khi đó phải cập nhật', () => {
    const data = seed()
    const ticket = accepted(data)
    publishPlan(data, actor, ticket.code, planFirst(data, ticket), drones)
    const before = structuredClone(ticket.terms)
    proposeMission(data, actor, ticket.code, {
      date: before.date,
      shift: before.shift === 'MORNING' ? 'AFTERNOON' : 'MORNING',
      summary: before.summary,
      areaHa: '',
      reason: 'Gió mạnh',
    })
    expect(ticket.terms).toEqual(before)
    expect(ticket.assignee).toBe('customer')
    approveChange(
      data,
      { ...actor, customerId: ticket.customerId, name: 'Khách' },
      ticket.code,
      ticket.changes.at(-1)!.version,
    )
    expect(ticket.terms.shift).not.toBe(before.shift)
    expect(isStale(ticket, ticket.logs[0])).toBe(true)
  })
})

describe('lập kế hoạch', () => {
  it('chuyến đã lên lịch thì drone và Operator không nhận thêm cùng giờ', () => {
    const data = seed()
    const ticket = accepted(data)
    const draft = planFirst(data, ticket)
    const slot = chosenSlot(data, ticket, draft, now)!
    publishPlan(data, actor, ticket.code, draft, drones)
    expect(ticket.logs.at(-1)).toMatchObject({ status: 'PLANNED', operator: draft.operator, droneId: draft.droneId })
    const again = droneOptions(data, ticket, draft, slot, drones, null)
    expect(again.find((item) => item.id === draft.droneId)!.problem).toBeTruthy()
    expect(operatorOptions(data, ticket, slot, null).find((item) => item.id === draft.operator)!.problem).toBeTruthy()
  })

  it('drone hỏng thì không đưa lên lịch được', () => {
    const data = seed()
    const ticket = accepted(data)
    const draft = planFirst(data, ticket)
    const broken = drones.map((drone) => ({ ...drone, problem: 'Bảo dưỡng' }))
    expect(attempt(() => publishPlan(data, actor, ticket.code, draft, broken))).toBeTruthy()
    expect(ticket.logs).toHaveLength(0)
  })

  it('đổi điểm xuất phát thì phải chọn lại giờ, drone và Operator', () => {
    const data = seed()
    const draft = planFirst(data, accepted(data))
    expect(changeDraft(draft, { mode: 'FROM_STATION' })).toMatchObject({ start: '', droneId: '', operator: '' })
  })

  it('phương án khác ngày thì phải hỏi khách', () => {
    const data = seed()
    const ticket = accepted(data)
    const draft = changeDraft(draftFor(ticket), { mode: 'ON_SITE', takeoff: 'west', landing: 'west' })
    const options = alternatives(data, ticket, draft, drones, now)
    expect(options.length).toBeGreaterThan(0)
    for (const option of options)
      expect(option.needsCustomer).toBe(option.date !== ticket.terms.date || option.shift !== ticket.terms.shift)
  })

  it('chưa chọn điểm thì báo thiếu', () => {
    const data = seed()
    const ticket = accepted(data)
    expect(startProblem(data, ticket, { ...draftFor(ticket), mode: 'FROM_STATION', stationId: '' })).toBeTruthy()
  })

  it('chuyến không cất cánh phải hủy trước khi lập lại', () => {
    const data = seed()
    const ticket = get(data, 'S8-015')
    expect(managerMissionStep(ticket, me).badge).toBe('Không cất cánh')
    confirmReturned(data, actor, ticket.code, 'Mưa')
    expect(ticket.logs[0].status).toBe('CANCELLED')
    expect(managerMissionStep(ticket, me).title).toBe('Chưa có lịch bay')
  })

  it('duyệt bay có điều kiện và tiếp nhận drone chỉ làm được một lần', () => {
    const data = seed()
    decideConditional(data, actor, 'S8-016', 1, true, '')
    expect(attempt(() => decideConditional(data, actor, 'S8-016', 1, true, ''))).toBeTruthy()
    receiveDrone(data, actor, 'S8-014', 1)
    expect(attempt(() => receiveDrone(data, actor, 'S8-014', 1))).toBeTruthy()
    expect(managerMissionStep(get(data, 'S8-014'), me).cta).toBe('Gửi kết quả')
  })
})

describe('cánh đồng', () => {
  it('đang bay thì không ngưng được, và luôn cần căn cứ', () => {
    const data = seed()
    const fieldId = get(data, 'S8-017').terms.fieldId!
    expect(flyingOver(data, fieldId)).toBeTruthy()
    const basis = { ticketCode: '', reason: 'Bán đất' }
    expect(attempt(() => deactivateField(data, actor, fieldId, basis))).toBeTruthy()
    const free = data.fields.find((field) => field.active && !flyingOver(data, field.id))!
    expect(attempt(() => deactivateField(data, actor, free.id, { ticketCode: '', reason: '' }))).toBeTruthy()
    deactivateField(data, actor, free.id, basis)
    expect(free.active).toBe(false)
  })

  it('chưa thực hiện thì chưa gửi kết quả hoàn tất được', () => {
    const data = seed()
    const ticket = data.fieldTickets.find((item) => item.status === 'IN_PROGRESS' && !item.done)!
    const own = { ...actor, name: ticket.handler! }
    expect(attempt(() => resolveFieldTicket(data, own, ticket.code, 'Hoàn tất', 'Xong'))).toBeTruthy()
  })
})

describe('trạm drone', () => {
  it('không nhận quá sức chứa', () => {
    const data = seed()
    const station = data.stations.find((item) => item.active)!
    station.capacity = dronesAt(data, station.id).length
    const other = drones.find((drone) => data.droneStations[drone.id] !== station.id)
    if (!other) throw new Error('Thiếu drone ngoài trạm')
    expect(attempt(() => moveDrone(data, actor, other, station.id))).toBeTruthy()
  })

  it('ngưng trạm cần lý do; sức chứa không nhỏ hơn số drone đang có', () => {
    const data = seed()
    const station = data.stations.find((item) => item.active && dronesAt(data, item.id).length > 1)!
    expect(attempt(() => deactivateStation(data, actor, station.id, ''))).toBeTruthy()
    expect(stationErrors(data, station.id, { ...stationInput(station), capacity: '1' }).capacity).toBeTruthy()
    expect(stationErrors(data, station.id, stationInput(station))).toEqual({})
  })
})

describe('báo cáo', () => {
  it('số trên báo cáo khớp danh sách phiếu', () => {
    const data = seed()
    expect(missionSummary(data, data.missionTickets).total).toBe(data.missionTickets.length)
    expect(staffItems(data, me, 'mission')).toHaveLength(data.missionTickets.filter((t) => t.status !== 'DRAFT').length)
  })

  it('các nhóm khuyến nghị cộng lại bằng tổng', () => {
    const report = dssReport(dssGroups, '')
    const sum = (key: 'count' | 'overridden') => report.decisions.reduce((total, row) => total + row[key], 0)
    expect([sum('count'), sum('overridden')]).toEqual([report.total, report.overrides])
  })

  it('nghi luật sai thì phải ghi luật và đề xuất, rà soát xong không sửa lại', () => {
    const data = seed()
    const item = data.overrides.find((entry) => !entry.review)!
    const input = { conclusion: 'RULE_ISSUE' as const, note: 'Pin tốt', rule: '', threshold: '', proposal: '' }
    expect(attempt(() => reviewOverride(data, actor, item.code, input))).toBeTruthy()
    const full = { ...input, rule: item.rules[0].code, proposal: 'Nới ngưỡng' }
    reviewOverride(data, actor, item.code, full)
    expect(attempt(() => reviewOverride(data, actor, item.code, full))).toBeTruthy()
  })
})
