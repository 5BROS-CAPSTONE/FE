import { beforeEach, describe, expect, it } from 'vitest'
import { otherCustomerId, seedRequests } from '@/mocks/requests'
import { formatMoment, vnDate } from './dates'
import {
  approveChange,
  cancelMissionTicket,
  closeMissionTicket,
  commentMissionTicket,
  emptyTerms,
  missionActions,
  missionErrors,
  reopenMissionTicket,
  requestChangeRevision,
  requestMissionCancel,
  saveMissionDraft,
  submitMissionTicket,
  supplementMissionTicket,
} from './missionTicketRules'
import type { Actor } from './ticketRules'
import type { MissionInput, MissionTerms, RequestsData } from './types'

const now = new Date('2026-12-23T03:00:00.000Z')
const me: Actor = { customerId: 'KH-0928', name: 'Nguyễn Văn An', now: now.toISOString() }
const stranger: Actor = { ...me, customerId: otherCustomerId }
let data: RequestsData
const find = (code: string) => data.missionTickets.find((ticket) => ticket.code === code)!
const spray = (patch: Partial<MissionTerms> = {}): MissionInput => ({
  title: 'Phun Cánh đồng số 3',
  terms: {
    ...emptyTerms(),
    type: 'SPRAY',
    fieldId: 'CD-001',
    date: '2026-12-25',
    shift: 'MORNING',
    crop: 'Lúa',
    purpose: 'Phòng rầy nâu',
    sprayVolumeL: '120',
    summary: 'Phun toàn bộ.',
    ...patch,
  },
})

beforeEach(() => {
  data = seedRequests(me.customerId, me.name, now)
})

describe('kiểm tra phiếu nhiệm vụ', () => {
  it('ngày tính theo giờ Việt Nam, không theo UTC', () => {
    expect(vnDate(new Date('2026-12-23T16:59:00.000Z'))).toBe('2026-12-23')
    expect(vnDate(new Date('2026-12-23T17:30:00.000Z'))).toBe('2026-12-24')
    expect(formatMoment('2026-12-23T17:30:00.000Z')).toBe('24/12/2026 00:30')
  })

  it('đặt được ngay hôm nay: ca sáng trước 07:30, ca chiều trước 14:00', () => {
    const at = (time: string) => new Date(`2026-12-23T${time}:00+07:00`)
    const today = (shift: 'MORNING' | 'AFTERNOON', time: string) =>
      missionErrors(spray({ date: '2026-12-23', shift }), true, at(time)).date
    expect(today('MORNING', '07:29')).toBeUndefined()
    expect(today('MORNING', '07:30')).toContain('chỉ nhận đặt trước 07:30')
    expect(today('AFTERNOON', '13:59')).toBeUndefined()
    expect(today('AFTERNOON', '14:00')).toContain('hết giờ nhận đặt cả hai ca')
    expect(missionErrors(spray({ date: '2026-12-22' }), true, at('08:00')).date).toContain('Ngày này đã qua')
  })

  it('mỗi loại nhiệm vụ đòi đúng ô của nó', () => {
    expect(Object.keys(missionErrors(spray({ sprayVolumeL: '0' }), true, now))).toEqual(['sprayVolumeL'])
    expect(Object.keys(missionErrors(spray({ type: 'IRRIGATE' }), true, now))).toEqual(['waterVolumeL'])
    expect(Object.keys(missionErrors(spray({ type: 'SURVEY', crop: '' }), true, now))).toEqual(['output'])
  })

  it('lưu nháp chỉ cần tên và loại, và bỏ số liệu của loại khác', () => {
    expect(Object.keys(missionErrors({ title: '', terms: emptyTerms() }, false, now))).toEqual(['title', 'type'])
    const code = saveMissionDraft(data, me, null, spray({ type: 'SURVEY' }))
    expect(code).toBe('S8-031')
    expect(find(code).terms).toMatchObject({ sprayVolumeL: '', crop: '' })
  })
})

describe('vòng đời phiếu nhiệm vụ phía khách', () => {
  it('gửi bản nháp giữ nguyên mã và không sửa được nữa', () => {
    expect(submitMissionTicket(data, me, 'S8-021', spray())).toBe('S8-021')
    expect(find('S8-021')).toMatchObject({ status: 'SUBMITTED', assignee: 'manager' })
    expect(() => saveMissionDraft(data, me, 'S8-021', spray())).toThrow('đã đổi trạng thái')
  })

  it('bổ sung: chưa tiếp nhận về Đã gửi, đã tiếp nhận về Đang xử lý', () => {
    supplementMissionTicket(data, me, 'S8-022', 'Vào từ đường QL51')
    expect(find('S8-022')).toMatchObject({ status: 'SUBMITTED', assignee: 'manager', pending: null })
    Object.assign(find('S8-022'), {
      status: 'NEEDS_INFO',
      assignee: 'customer',
      pending: 'supplement',
      accepted: true,
    })
    supplementMissionTicket(data, me, 'S8-022', 'Thêm')
    expect(find('S8-022').status).toBe('IN_PROGRESS')
  })

  it('đồng ý thay đổi thì áp dụng nội dung mới, tăng phiên bản và không đồng ý lần hai được', () => {
    approveChange(data, me, 'S8-024', 2)
    expect(find('S8-024')).toMatchObject({ version: 2, status: 'IN_PROGRESS', assignee: 'manager' })
    expect(find('S8-024').terms.shift).toBe('AFTERNOON')
    expect(find('S8-024').changes[0].previous).toMatchObject({ version: 1, terms: { shift: 'MORNING' } })
    expect(() => approveChange(data, me, 'S8-024', 2)).toThrow('không còn hiệu lực')
  })

  it('đề xuất đã bị thay thế thì không đồng ý được', () => {
    const ticket = find('S8-024')
    ticket.changes[0].status = 'SUPERSEDED'
    ticket.changes.push({ ...structuredClone(ticket.changes[0]), version: 3, status: 'PENDING' })
    expect(() => approveChange(data, me, 'S8-024', 2)).toThrow('không còn hiệu lực')
    approveChange(data, me, 'S8-024', 3)
    expect(ticket.version).toBe(3)
  })

  it('yêu cầu điều chỉnh cần ít nhất một thay đổi kèm lý do và giữ phiên bản cũ', () => {
    const empty = { date: '', shift: null, content: '', reason: 'Bận' }
    expect(() => requestChangeRevision(data, me, 'S8-024', 2, empty)).toThrow('ngày, khung giờ hoặc nội dung')
    expect(() => requestChangeRevision(data, me, 'S8-024', 2, { ...empty, shift: 'MORNING', reason: '' })).toThrow(
      'lý do',
    )
    expect(() => requestChangeRevision(data, me, 'S8-024', 2, { ...empty, date: '2026-12-22' })).toThrow('đã qua')
    // Chỉ đổi khung giờ mà đề xuất là hôm nay thì ca đó cũng phải còn giờ nhận đặt.
    const proposed = find('S8-024').changes[0].terms
    const proposedDate = proposed.date
    proposed.date = '2026-12-23'
    expect(() => requestChangeRevision(data, me, 'S8-024', 2, { ...empty, shift: 'MORNING' })).toThrow('07:30')
    proposed.date = proposedDate
    requestChangeRevision(data, me, 'S8-024', 2, { ...empty, shift: 'MORNING' })
    expect(find('S8-024')).toMatchObject({ version: 1, status: 'IN_PROGRESS', terms: { shift: 'MORNING' } })
    expect(find('S8-024').changes[0]).toMatchObject({ status: 'REVISION_REQUESTED' })
  })

  it('chưa tiếp nhận thì hủy ngay, đã tiếp nhận thì chỉ gửi yêu cầu hủy và giữ trạng thái', () => {
    expect(() => cancelMissionTicket(data, me, 'S8-026', '')).toThrow('lý do')
    cancelMissionTicket(data, me, 'S8-026', 'Đổi kế hoạch')
    expect(find('S8-026').status).toBe('CANCELLED')
    expect(() => cancelMissionTicket(data, me, 'S8-025', 'Đổi kế hoạch')).toThrow('yêu cầu hủy')
    requestMissionCancel(data, me, 'S8-025', 'Đổi kế hoạch')
    expect(find('S8-025')).toMatchObject({ status: 'IN_PROGRESS', cancelRequest: { status: 'PENDING' } })
    expect(() => requestMissionCancel(data, me, 'S8-025', 'Lần nữa')).toThrow('đang chờ Manager duyệt')
  })

  it('đang chờ duyệt hủy thì không phản hồi thay đổi được', () => {
    requestMissionCancel(data, me, 'S8-024', 'Đổi kế hoạch')
    expect(missionActions(find('S8-024')).respondChange).toBe(false)
    expect(() => approveChange(data, me, 'S8-024', 2)).toThrow('đang chờ Manager duyệt')
  })

  it('kết quả: đóng phiếu hoặc yêu cầu xử lý lại có lý do', () => {
    expect(() => reopenMissionTicket(data, me, 'S8-023', ' ')).toThrow('lý do')
    reopenMissionTicket(data, me, 'S8-023', 'Thiếu khu phía tây')
    expect(find('S8-023')).toMatchObject({ status: 'RE_OPEN', assignee: 'manager' })
    expect(() => closeMissionTicket(data, me, 'S8-023')).toThrow('chưa có kết quả')
  })

  it('chỉ trao đổi khi phiếu đang ở phía khách', () => {
    commentMissionTicket(data, me, 'S8-023', 'Cảm ơn')
    expect(() => commentMissionTicket(data, me, 'S8-025', 'Alo')).toThrow('chỉ có thể xem')
  })

  it('khách khác không thao tác được trên phiếu của tôi', () => {
    for (const act of [
      () => closeMissionTicket(data, stranger, 'S8-023'),
      () => approveChange(data, stranger, 'S8-024', 2),
      () => cancelMissionTicket(data, stranger, 'S8-026', 'x'),
      () => saveMissionDraft(data, stranger, 'S8-021', spray({ fieldId: null })),
    ])
      expect(act).toThrow('Không tìm thấy phiếu')
  })
})
