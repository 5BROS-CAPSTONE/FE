import { expect, it } from 'vitest'
import { ticketData } from './ticketMapping'
import { fieldBody } from './ticketClient'
import type { TicketSnapshot, TicketSummary } from './ticketApi'

const manager = { id: 'manager', name: 'Quản lý', viewer: 'MANAGER' } as const
const snapshot: TicketSnapshot = {
  records: [],
  fields: [],
  staff: [],
  notices: [],
  missionTypes: [],
  owners: [
    { id: 'first', name: 'Nguyễn Văn An', phoneSuffix: '1234' },
    { id: 'second', name: 'Nguyễn Văn An', phoneSuffix: '4321' },
  ],
}

it('phân biệt hai khách trùng tên chưa từng gửi phiếu, chỉ hiện bốn số cuối', () => {
  const { customers } = ticketData(snapshot, manager)
  expect(customers.map((item) => [item.name, item.phone])).toEqual([
    ['Nguyễn Văn An', '•••• 1234'],
    ['Nguyễn Văn An', '•••• 4321'],
  ])
  expect(customers.every((item) => item.selectable)).toBe(true)
})

it('đề xuất mới tách biệt với dữ liệu khách đã gửi và giữ đúng đơn vị khi gửi lại', () => {
  const summary: TicketSummary = {
    assignedManagerId: null,
    currentAssigneeId: null,
    acceptedAt: null,
    submittedAt: null,
    resolutionReason: null,
    customerName: null,
    assignedManagerName: null,
    currentAssigneeName: null,
    currentAssigneeRole: null,
    fieldId: null,
    fieldName: null,
    fieldAreaM2: null,
    fieldAction: null,
    requestedStartAt: null,
    requestedEndAt: null,
    missionTypeId: null,
    missionTypeCode: null,
    missionTypeName: null,
    customerTask: null,
    customerTaskReason: null,
    cancellationReason: null,
    id: 'request',
    code: 'CD-001',
    title: 'Sửa cánh đồng',
    kind: 'FIELD_REQUEST',
    status: 'NEEDS_INFO',
    customerId: 'first',
    version: 7,
    updatedAt: '2026-12-26T07:00:00Z',
  }
  summary.fieldAction = 'UPDATE'
  summary.fieldId = 'field'
  summary.customerTask = 'CHANGE'
  const input = {
    action: 'UPDATE' as const,
    targetFieldId: 'field',
    name: 'Ruộng A',
    address: 'Ấp 1',
    boundary: null,
    deactivationReason: null,
  }
  const detail = {
    ticket: summary,
    currentField: null,
    field: { ...input, createdFieldId: null, areaM2: 20000 },
    revisions: [
      {
        number: 1,
        status: 'WAITING_CUSTOMER' as const,
        requirements: null,
        changeReason: 'Đo lại',
        field: { ...input, name: 'Ruộng mới', declaredAreaM2: 18000 },
      },
    ],
  }
  const data = ticketData(
    { ...snapshot, records: [{ summary, detail }] },
    { ...manager, id: 'first', viewer: 'CUSTOMER' },
  )
  const ticket = data.fieldTickets[0]
  expect(ticket.proposal.areaHa).toBe('2')
  expect(ticket.pendingProposal?.name).toBe('Ruộng mới')
  expect(ticket.pendingProposal?.areaHa).toBe('1.8')
  expect(fieldBody({ ...ticket, proposal: ticket.pendingProposal! })).toMatchObject({
    declaredAreaM2: 18000,
    targetFieldId: 'field',
    name: 'Ruộng mới',
  })
})
