import { beforeEach, describe, expect, it } from 'vitest'
import { measurePolygon } from '@/features/operations/geometry'
import { otherCustomerId, seedRequests } from '@/mocks/requests'
import {
  closeFieldTicket,
  commentFieldTicket,
  confirmFieldChange,
  emptyProposal,
  fieldTicketErrors,
  reopenFieldTicket,
  saveFieldDraft,
  submitFieldTicket,
  supplementFieldTicket,
} from './fieldTicketRules'
import type { Actor } from './ticketRules'
import type { FieldTicketInput, RequestsData } from './types'

const me: Actor = { customerId: 'KH-0928', name: 'Nguyễn Văn An', now: '2026-12-23T03:00:00.000Z' }
const stranger: Actor = { ...me, customerId: otherCustomerId, name: 'Lê Thị Mai' }
let data: RequestsData
const find = (code: string) => data.fieldTickets.find((ticket) => ticket.code === code)!
const add = (patch: Partial<FieldTicketInput['proposal']> = {}): FieldTicketInput => ({
  title: 'Thêm ruộng lúa bờ kênh',
  action: 'ADD_FIELD',
  fieldId: null,
  proposal: { ...emptyProposal(), name: 'Ruộng bờ kênh', areaMode: 'AREA', areaHa: '1.2', ...patch },
})
const stop = (patch: Partial<FieldTicketInput> = {}): FieldTicketInput => ({
  title: 'Ngưng Cánh đồng số 3',
  action: 'DEACTIVATE_FIELD',
  fieldId: 'CD-001',
  proposal: { ...emptyProposal(), reason: 'Đã bán đất' },
  ...patch,
})

beforeEach(() => {
  data = seedRequests(me.customerId, me.name)
})

describe('kiểm tra phiếu cánh đồng', () => {
  it('lưu nháp chỉ cần tên phiếu và hành động', () => {
    expect(fieldTicketErrors({ ...add(), title: ' ', action: null }, false)).toEqual({
      title: 'Vui lòng nhập Tên phiếu',
      action: 'Vui lòng chọn Hành động',
    })
    expect(fieldTicketErrors(add({ name: '', areaHa: '' }), false)).toEqual({})
  })

  it('gửi phiếu thêm cánh đồng cần tên và diện tích hoặc ranh giới', () => {
    expect(fieldTicketErrors(add({ name: '', areaHa: '' }), true)).toEqual({
      name: 'Vui lòng nhập Tên cánh đồng',
      area: 'Cần nhập diện tích hoặc ranh giới cánh đồng',
    })
    expect(fieldTicketErrors(add({ areaHa: '0' }), true).area).toBeTruthy()
    expect(fieldTicketErrors(add({ areaMode: 'DRAW', polygon: data.fields[0].polygon, areaHa: '' }), true)).toEqual({})
  })

  it('sửa và ngưng phải chọn cánh đồng, ngưng phải có lý do', () => {
    expect(fieldTicketErrors(stop({ fieldId: null, proposal: emptyProposal() }), true)).toEqual({
      field: 'Vui lòng chọn Cánh đồng',
      reason: 'Vui lòng nhập Lý do ngưng',
    })
  })

  it('ranh giới mẫu khớp diện tích ghi trên cánh đồng', () => {
    for (const field of data.fields.filter((item) => item.polygon.length && item.customerId === me.customerId))
      expect(Math.abs(measurePolygon(field.polygon).area - field.areaHa)).toBeLessThan(0.5)
  })
})

describe('vòng đời phiếu cánh đồng phía khách', () => {
  it('cấp mã ở lần lưu nháp đầu và giữ nguyên tới khi gửi', () => {
    const code = saveFieldDraft(data, me, null, add())
    expect(code).toBe('FT-2026-0127')
    expect(saveFieldDraft(data, me, code, { ...add(), title: 'Tên mới' })).toBe(code)
    expect(submitFieldTicket(data, me, code, add())).toBe(code)
    expect(find(code)).toMatchObject({ status: 'SUBMITTED', assignee: null })
    expect(() => saveFieldDraft(data, me, code, add())).toThrow('đã đổi trạng thái')
  })

  it('không nhận cánh đồng đã ngưng hoặc của khách khác', () => {
    expect(() => submitFieldTicket(data, me, null, stop({ fieldId: 'CD-004' }))).toThrow('đang sử dụng của bạn')
    expect(() => submitFieldTicket(data, me, null, stop({ fieldId: 'CD-005' }))).toThrow('đang sử dụng của bạn')
  })

  it('bổ sung trước tiếp nhận thì về Đã gửi, xác nhận sau tiếp nhận thì về Đang xử lý', () => {
    const ticket = find('FT-2026-0121')
    Object.assign(ticket, { status: 'NEEDS_INFO', needPhase: 'pre', assignee: 'customer' })
    expect(() => supplementFieldTicket(data, me, ticket.code, '  ')).toThrow('nội dung bổ sung')
    expect(() => confirmFieldChange(data, me, ticket.code)).toThrow('đang chờ bổ sung')
    supplementFieldTicket(data, me, ticket.code, 'Có lối vào phía bắc')
    expect(ticket).toMatchObject({ status: 'SUBMITTED', assignee: null })
    Object.assign(ticket, { status: 'NEEDS_INFO', needPhase: 'post', assignee: 'customer' })
    confirmFieldChange(data, me, ticket.code)
    expect(ticket).toMatchObject({ status: 'IN_PROGRESS', assignee: 'manager' })
  })

  it('xử lý lại cần lý do; phiếu đã đóng không mở lại được', () => {
    expect(() => reopenFieldTicket(data, me, 'FT-2026-0119', '')).toThrow('lý do')
    closeFieldTicket(data, me, 'FT-2026-0119')
    expect(find('FT-2026-0119').status).toBe('CLOSED')
    expect(() => reopenFieldTicket(data, me, 'FT-2026-0119', 'Sai diện tích')).toThrow('đã đổi trạng thái')
  })

  it('trao đổi không đổi trạng thái', () => {
    commentFieldTicket(data, me, 'FT-2026-0121', 'Khi nào xong?')
    expect(find('FT-2026-0121')).toMatchObject({ status: 'IN_PROGRESS', messages: [{ text: 'Khi nào xong?' }] })
  })

  it('khách khác không thao tác được trên phiếu của tôi', () => {
    expect(() => closeFieldTicket(data, stranger, 'FT-2026-0119')).toThrow('Không tìm thấy phiếu')
    expect(() => commentFieldTicket(data, stranger, 'FT-2026-0121', 'x')).toThrow('Không tìm thấy phiếu')
    expect(find('FT-2026-0119').status).toBe('RESOLVED')
  })
})
