import { describe, expect, it } from 'vitest'
import { proposalFromField, reopenFieldTicket } from '@/features/requests/fieldTicketRules'
import { requestMissionCancel } from '@/features/requests/missionTicketRules'
import { ownNotifications, staffNotifications } from '@/features/requests/ticketRules'
import type { RequestsData } from '@/features/requests/types'
import { seedRequests } from '@/mocks/requests'
import { deactivateField, managerFieldActions, resolveFieldTicket, restartFieldTicket, saveField } from './fieldRules'
import { managerMissionStep } from './managerSteps'
import { assignMission, commentMission } from './missionRules'
import { canDecideConditional, draftFor, isStale, startProblem } from './planning'
import { missionSummary } from './reports'
import { deactivateStation, saveStation, stationInput } from './stationRules'

const now = new Date('2026-12-23T02:00:00.000Z')
const me = 'Trần Minh Quân'
const actor = { customerId: '', name: me, now: now.toISOString() }
const seed = () => seedRequests('KH-0381', 'Nguyễn Văn An', now, me)
const mission = (data: RequestsData, code: string) => data.missionTickets.find((ticket) => ticket.code === code)!
const fieldInput = (data: RequestsData, id: string) => {
  const field = data.fields.find((item) => item.id === id)!
  return {
    customerId: field.customerId,
    proposal: proposalFromField(field),
    description: '',
    latitude: field.pin ? String(field.pin[1]) : '',
    longitude: field.pin ? String(field.pin[0]) : '',
  }
}

describe('làm lại phiếu cánh đồng', () => {
  it('phiếu thêm cánh đồng mở lại thì sửa cánh đồng đã tạo, không tạo cái thứ hai', () => {
    const data = seed()
    const ticket = data.fieldTickets.find((item) => item.code === 'FT-2026-0126')!
    Object.assign(ticket, { status: 'IN_PROGRESS', accepted: true, manager: me, handler: me, assignee: 'manager' })
    const basis = { ticketCode: ticket.code, reason: '' }
    const input = {
      customerId: ticket.customerId,
      proposal: ticket.proposal,
      description: '',
      latitude: '',
      longitude: '',
    }
    const id = saveField(data, actor, null, input, basis)
    expect(managerFieldActions(ticket, me).correct).toBe(true)
    resolveFieldTicket(data, actor, ticket.code, 'Hoàn tất', 'Xong')
    reopenFieldTicket(data, { ...actor, customerId: ticket.customerId, name: 'Khách' }, ticket.code, 'Sai diện tích')
    restartFieldTicket(data, actor, ticket.code)
    const count = data.fields.length
    expect(() => saveField(data, actor, null, input, basis)).toThrow()
    saveField(data, actor, id, { ...input, proposal: { ...input.proposal, areaHa: '3.5' } }, basis)
    expect(data.fields).toHaveLength(count)
    expect(data.fields.find((field) => field.id === id)!.areaHa).toBe(3.5)
  })

  it('phiếu ngưng cánh đồng mở lại thì vẫn gửi lại kết quả được', () => {
    const data = seed()
    const ticket = data.fieldTickets.find((item) => item.code === 'FT-2026-0121')!
    deactivateField(data, actor, ticket.fieldId!, { ticketCode: ticket.code, reason: '' })
    resolveFieldTicket(data, actor, ticket.code, 'Hoàn tất', 'Đã ngưng')
    reopenFieldTicket(data, { ...actor, customerId: ticket.customerId, name: 'Khách' }, ticket.code, 'Chưa rõ')
    restartFieldTicket(data, actor, ticket.code)
    expect(managerFieldActions(ticket, me).resolve).toBe(true)
  })
})

describe('thay đổi làm kế hoạch phải xem lại', () => {
  it('đổi diện tích cánh đồng thì chuyến chưa bay cần cập nhật và chưa duyệt bay được', () => {
    const data = seed()
    const ticket = mission(data, 'S8-016')
    const log = ticket.logs[0]
    expect(canDecideConditional(ticket, log, me)).toBe(true)
    const input = fieldInput(data, ticket.terms.fieldId!)
    const basis = { ticketCode: '', reason: 'Đo lại' }
    saveField(data, actor, ticket.terms.fieldId, input, basis)
    expect(isStale(ticket, log)).toBe(false)
    const [first, ...rest] = input.proposal.polygon
    const polygon = [[first[0] - 0.0005, first[1]] as typeof first, ...rest]
    saveField(data, actor, ticket.terms.fieldId, { ...input, proposal: { ...input.proposal, polygon } }, basis)
    expect(isStale(ticket, log)).toBe(true)
    expect(canDecideConditional(ticket, log, me)).toBe(false)
    expect(managerMissionStep(ticket, me).badge).toBe('Cần cập nhật')
  })

  it('đổi bán kính hoặc ngưng trạm thì chuyến dùng trạm đó cần cập nhật, đổi tên thì không', () => {
    for (const change of ['name', 'radius', 'stop'] as const) {
      const data = seed()
      const ticket = mission(data, 'S8-016')
      const log = Object.assign(ticket.logs[0], { mode: 'FROM_STATION', stationId: 'ST-002' })
      const station = data.stations.find((item) => item.id === 'ST-002')!
      if (change === 'stop') deactivateStation(data, actor, station.id, 'Mất điện')
      else
        saveStation(data, actor, station.id, {
          ...stationInput(station),
          ...(change === 'name' ? { name: 'Trạm mới' } : { radiusKm: '3' }),
        })
      expect(isStale(ticket, log)).toBe(change !== 'name')
    }
  })

  it('cánh đồng đã ngưng thì không lập kế hoạch được', () => {
    const data = seed()
    const ticket = mission(data, 'S8-016')
    data.fields.find((field) => field.id === ticket.terms.fieldId)!.active = false
    expect(startProblem(data, ticket, draftFor(ticket))).toContain('ngưng sử dụng')
  })
})

describe('thông báo cho Manager', () => {
  it('khách xin hủy thì Manager phụ trách nhận được, khách và Manager khác thì không', () => {
    const data = seed()
    const ticket = mission(data, 'S8-025')
    const count = (name: string) => staffNotifications(data, name).length
    const [mine, other, customers] = [count(me), count('Nguyễn Minh'), ownNotifications(data, ticket.customerId).length]
    requestMissionCancel(data, { ...actor, customerId: ticket.customerId, name: 'Khách' }, ticket.code, 'Đổi ý')
    expect([count(me), count('Nguyễn Minh'), ownNotifications(data, ticket.customerId).length]).toEqual([
      mine + 1,
      other,
      customers,
    ])
  })

  it('giao phiếu thì người nhận được báo; ghi chú nội bộ được đánh dấu', () => {
    const data = seed()
    commentMission(data, actor, 'S8-025', 'Khách khó tính', true)
    expect(mission(data, 'S8-025').messages.at(-1)!.internal).toBe(true)
    assignMission(data, actor, 'S8-025', 'Nguyễn Minh', '')
    expect(staffNotifications(data, 'Nguyễn Minh')[0].code).toBe('S8-025')
  })
})

it('báo cáo cộng diện tích Operator ghi nhận và đếm phiếu có sự cố', () => {
  const data = seed()
  const summary = missionSummary(data, [mission(data, 'S8-008')])
  expect(summary.area).toBeCloseTo(6.3)
  expect(summary.incidents).toBe(1)
})
