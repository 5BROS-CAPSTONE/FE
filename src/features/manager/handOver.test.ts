import { describe, expect, it } from 'vitest'
import {
  awaitsOpinion,
  expertStep,
  expertTickets,
  noteAsExpert,
  returnToManager,
} from '@/features/expert/expertTickets'
import {
  approveChange,
  reopenMissionTicket,
  requestMissionCancel,
  supplementMissionTicket,
} from '@/features/requests/missionTicketRules'
import { staffNotifications } from '@/features/requests/ticketRules'
import type { TicketStatus } from '@/features/requests/types'
import { seedRequests } from '@/mocks/requests'
import { findTicket } from './common'
import { managerFieldActions } from './fieldRules'
import { handOver, isHandedOver, recall, recallProblem } from './handOver'
import { askMission, decideMissionCancel, managerMissionActions, restartMission } from './missionRules'

const now = new Date('2026-12-23T02:00:00.000Z')
const me = 'Trần Minh Quân'
const other = 'Nguyễn Minh'
const third = 'Trần Thu Hà'
const expert = 'Lê Hoàng Anh'
const as = (name: string) => ({ customerId: '', name, now: now.toISOString() })
const code = 'S8-025'

function seed(status: TicketStatus = 'IN_PROGRESS') {
  const data = seedRequests('KH-0381', 'Nguyễn Văn An', now)
  const ticket = data.missionTickets.find((item) => item.code === code)!
  Object.assign(ticket, { status, accepted: true, manager: me, handler: me, assignee: 'manager' })
  return { data, ticket }
}

describe('thu hồi về tôi', () => {
  it('giao qua nhiều người vẫn thu hồi được, phiếu giữ nguyên mọi thứ khác', () => {
    const { data, ticket } = seed()
    handOver(data, as(me), code, other, 'Xem giúp')
    handOver(data, as(other), code, third, '')
    const before = structuredClone({ status: ticket.status, terms: ticket.terms, logs: ticket.logs })
    expect(isHandedOver(ticket)).toBe(true)
    recall(data, as(me), code, 'Tôi xử lý tiếp')
    expect(ticket).toMatchObject({ ...before, handler: me, manager: me })
    expect(staffNotifications(data, third)[0].text).toContain('đã được thu hồi')
    expect(ticket.history.slice(-3).every((entry) => entry.internal)).toBe(true)
    expect(ticket.history.at(-1)!.label).toContain('Tôi xử lý tiếp')
    expect(managerMissionActions(ticket, third).plan).toBe(false)
    expect(managerMissionActions(ticket, me).plan).toBe(true)
  })

  it('bắt buộc có lý do và chỉ Manager đã tiếp nhận làm được', () => {
    const { data, ticket } = seed()
    expect(recallProblem(ticket, me)).toContain('đang là người xử lý')
    handOver(data, as(me), code, other, '')
    expect(() => recall(data, as(me), code, ' ')).toThrow('Nhập lý do')
    expect(() => recall(data, as(third), code, 'Lấy về')).toThrow('Chỉ Manager đã tiếp nhận')
    expect(ticket.handler).toBe(other)
  })

  it('chưa tiếp nhận, đang chờ khách hoặc sai trạng thái thì nói rõ vì sao', () => {
    const { ticket } = seed('UNDER_REVIEW')
    ticket.handler = other
    expect(recallProblem(ticket, me)).toContain('Đang xử lý hoặc Yêu cầu xử lý lại')
    ticket.accepted = false
    expect(recallProblem(ticket, me)).toContain('chưa được tiếp nhận')
    Object.assign(ticket, { accepted: true, status: 'IN_PROGRESS', assignee: 'customer' })
    expect(recallProblem(ticket, me)).toContain('lượt khách hàng')
  })

  it('phiếu mở lại: thu hồi xong mới bấm bắt đầu xử lý lại', () => {
    const { data, ticket } = seed('RE_OPEN')
    handOver(data, as(me), code, other, '')
    recall(data, as(me), code, 'Tôi làm')
    expect(ticket.status).toBe('RE_OPEN')
    restartMission(data, as(me), code)
    expect(ticket.status).toBe('IN_PROGRESS')
  })

  it('khách đang xin hủy: vẫn thu hồi được, và chỉ một Manager được quyết định', () => {
    const { data, ticket } = seed()
    handOver(data, as(me), code, other, '')
    requestMissionCancel(data, { ...as('Khách'), customerId: ticket.customerId }, code, 'Đổi ý')
    expect(managerMissionActions(ticket, other).decideCancel).toBe(true)
    expect(managerMissionActions(ticket, me).decideCancel).toBe(false)
    recall(data, as(me), code, 'Tôi quyết định')
    expect(ticket.cancelRequest!.status).toBe('PENDING')
    decideMissionCancel(data, as(me), code, false, 'Đã xếp lịch')
    expect(ticket.cancelRequest!.status).toBe('REJECTED')
  })

  it('phiếu ở Expert mà khách xin hủy thì Manager đã tiếp nhận quyết định', () => {
    const { data, ticket } = seed()
    handOver(data, as(me), code, expert, '')
    requestMissionCancel(data, { ...as('Khách'), customerId: ticket.customerId }, code, 'Đổi ý')
    expect(managerMissionActions(ticket, me).decideCancel).toBe(true)
  })
})

describe('giao cho Expert', () => {
  it('Manager khác chuyển cho Expert thì ý kiến về Manager đã tiếp nhận', () => {
    const { data, ticket } = seed()
    handOver(data, as(me), code, other, '')
    handOver(data, as(other), code, expert, 'Nhờ xem gió')
    expect(expertStep(ticket, expert)).toMatchObject({ title: `${other} cần ý kiến của bạn`, detail: 'Nhờ xem gió' })
    returnToManager(data, as(expert), code, 'Bay được')
    expect(ticket).toMatchObject({ handler: me, status: 'IN_PROGRESS' })
    expect(staffNotifications(data, me)[0].text).toContain('Expert đã trả phiếu')
    expect(staffNotifications(data, other)[0].text).not.toContain('Expert đã trả phiếu')
  })

  it('bị thu hồi trước khi trả lời thì Expert còn xem và ghi chú, không trả phiếu được', () => {
    const { data, ticket } = seed()
    handOver(data, as(me), code, expert, '')
    recall(data, as(me), code, 'Không cần nữa')
    expect(expertTickets(data, expert)).toContain(ticket)
    expect(awaitsOpinion(ticket, expert)).toBe(false)
    expect(expertStep(ticket, expert).title).toBe('Phiếu không còn giao cho bạn')
    expect(() => returnToManager(data, as(expert), code, 'Ổn')).toThrow('không còn chờ')
    noteAsExpert(data, as(expert), code, 'Lưu ý gió')
    expect(ticket.messages.at(-1)).toMatchObject({ internal: true, text: 'Lưu ý gió' })
    handOver(data, as(me), code, expert, '')
    returnToManager(data, as(expert), code, 'Ổn')
    expect(expertStep(ticket, expert).title).toBe('Đã gửi ý kiến cho Manager')
    handOver(data, as(me), code, expert, '')
    recall(data, as(me), code, 'Thôi')
    expect(expertStep(ticket, expert).title).toBe('Phiếu không còn giao cho bạn')
    expect(() => noteAsExpert(data, as('Nguyễn Thùy Linh'), code, 'x')).toThrow('không được giao')
  })

  it('phiếu cánh đồng cũng giao cho Expert, trả về và thu hồi được', () => {
    const { data } = seed()
    const ticket = data.fieldTickets.find((item) => item.status === 'IN_PROGRESS')!
    Object.assign(ticket, { manager: me, handler: me, assignee: 'manager', accepted: true })
    handOver(data, as(me), ticket.code, expert, '')
    expect(expertTickets(data, expert)).toContain(ticket)
    expect(Object.entries(managerFieldActions(ticket, me)).filter(([, allowed]) => allowed)).toEqual([
      ['comment', true],
    ])
    returnToManager(data, as(expert), ticket.code, 'Ổn')
    handOver(data, as(me), ticket.code, other, '')
    recall(data, as(me), ticket.code, 'Tôi làm')
    expect(findTicket(data, ticket.code).handler).toBe(me)
  })

  it('không giao được cho chính mình, cho Operator, hoặc khi phiếu không ở mình', () => {
    const { data } = seed()
    for (const name of ['', me, 'Phạm Quốc Huy'])
      expect(() => handOver(data, as(me), code, name, '')).toThrow('chọn Manager hoặc Expert')
    expect(() => handOver(data, as(other), code, third, '')).toThrow('người khác xử lý')
  })
})

describe('khách trả lời xong thì phiếu về người xử lý gần nhất', () => {
  const customer = { customerId: 'KH-0381', name: 'Nguyễn Văn An', now: now.toISOString() }

  it('gửi bổ sung', () => {
    const { data, ticket } = seed()
    handOver(data, as(me), code, other, '')
    askMission(data, as(other), code, 'Cho biết lối vào')
    supplementMissionTicket(data, customer, code, 'Vào từ QL51')
    expect(ticket).toMatchObject({ handler: other, manager: me, status: 'IN_PROGRESS' })
    expect(staffNotifications(data, other)[0].text).toBe('Khách đã bổ sung thông tin.')
  })

  it('đồng ý thay đổi và yêu cầu xử lý lại', () => {
    const { data, ticket } = seed()
    const terms = structuredClone(ticket.terms)
    const change = { version: 9, terms, reason: 'Mưa', status: 'PENDING' as const, proposedAt: '', proposedBy: other }
    ticket.changes.push({ ...change, respondedAt: null, reply: '', previous: null })
    Object.assign(ticket, { handler: other, status: 'NEEDS_INFO', pending: 'change', assignee: 'customer' })
    approveChange(data, customer, code, 9)
    expect(ticket).toMatchObject({ handler: other, manager: me })
    Object.assign(ticket, { status: 'RESOLVED', assignee: 'customer' })
    reopenMissionTicket(data, customer, code, 'Còn sót')
    expect(ticket).toMatchObject({ handler: other, manager: me, status: 'RE_OPEN' })
    expect(staffNotifications(data, other)[0].text).toBe('Khách yêu cầu xử lý lại.')
  })
})
