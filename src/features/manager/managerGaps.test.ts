import { describe, expect, it } from 'vitest'
import { closeFieldTicket, proposalFromField, reopenFieldTicket } from '@/features/requests/fieldTicketRules'
import { requestMissionCancel } from '@/features/requests/missionTicketRules'
import { ownNotifications, staffNotifications } from '@/features/requests/ticketRules'
import type { RequestsData } from '@/features/requests/types'
import { seedRequests } from '@/mocks/requests'
import { deactivateField, managerFieldActions, resolveFieldTicket, restartFieldTicket, saveField } from './fieldRules'
import { managerMissionStep } from './managerSteps'
import { handOver } from './handOver'
import { commentMission } from './missionRules'
import { canDecideConditional, draftFor, isStale, startProblem } from './planning'
import { missionSummary } from './reports'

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
  it('chỉ tạo cánh đồng theo bản cuối khi chủ phiếu đồng ý', () => {
    const data = seed()
    const ticket = data.fieldTickets.find((item) => item.action === 'ADD_FIELD' && !item.fieldId)!
    Object.assign(ticket, {
      status: 'IN_PROGRESS',
      accepted: true,
      manager: me,
      handler: me,
      assignee: 'manager',
      done: '',
    })
    const customer = { ...actor, customerId: ticket.customerId, name: 'Khách' }
    const count = data.fields.length
    expect(managerFieldActions(ticket, me).resolve).toBe(true)
    resolveFieldTicket(data, actor, ticket.code, 'Hoàn tất', 'Đúng đề xuất')
    expect(data.fields).toHaveLength(count)
    reopenFieldTicket(data, customer, ticket.code, 'Sai diện tích')
    restartFieldTicket(data, actor, ticket.code)
    const proposal = {
      ...ticket.proposal,
      areaMode: 'AREA' as const,
      polygon: [],
      areaHa: '3.5',
      name: 'Ruộng lúa',
      address: 'An Bình',
    }
    saveField(
      data,
      actor,
      null,
      { customerId: ticket.customerId, proposal, description: '', latitude: '', longitude: '' },
      { ticketCode: ticket.code, reason: '' },
    )
    resolveFieldTicket(data, actor, ticket.code, 'Hoàn tất', 'Đã chỉnh diện tích')
    expect(data.fields).toHaveLength(count)
    expect(() => closeFieldTicket(data, { ...customer, customerId: 'other' }, ticket.code)).toThrow()
    closeFieldTicket(data, customer, ticket.code)
    expect(data.fields).toHaveLength(count + 1)
    expect(data.fields.at(-1)).toMatchObject({
      id: ticket.fieldId,
      customerId: ticket.customerId,
      areaHa: 3.5,
      name: proposal.name,
    })
    expect(() => closeFieldTicket(data, customer, ticket.code)).toThrow()
    expect(data.fields).toHaveLength(count + 1)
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
    handOver(data, actor, 'S8-025', 'Nguyễn Minh', '')
    expect(staffNotifications(data, 'Nguyễn Minh')[0].code).toBe('S8-025')
  })
})

it('báo cáo cộng diện tích Operator ghi nhận và đếm phiếu có sự cố', () => {
  const data = seed()
  const summary = missionSummary(data, [mission(data, 'S8-008')])
  expect(summary.area).toBeCloseTo(6.3)
  expect(summary.incidents).toBe(1)
})
