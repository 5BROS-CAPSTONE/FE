import type { ReactNode } from 'react'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useRoutes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AppRole } from '@/auth/model'
import { customerRoute } from '@/portals/customer/routes'
import { staffRoute } from '@/portals/staff/routes'
import { FleetProvider } from '@/store/FleetProvider'
import { installLocalStorage, installMatchMedia, makeSession, renderWorkspace } from '@/test/dom'
import type { TicketDetail, TicketEvent, TicketSummary } from './ticketApi'

vi.mock('@/motion/PageTransition', () => ({
  default: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}))

const Routes = () => useRoutes([customerRoute, staffRoute])
const people = {
  customer: { id: 'customer-id', fullName: 'Trần Khách' },
  manager: { id: 'manager-id', fullName: 'Lê Quản Lý' },
  expert: { id: 'expert-id', fullName: 'Phạm Chuyên Gia' },
}
const at = '2026-12-20T02:00:00Z'
const page = (items: unknown[]) => ({ items, totalPages: 1 })
const boundary = {
  type: 'Polygon',
  coordinates: [
    [
      [106.95, 10.79],
      [106.951, 10.79],
      [106.951, 10.791],
      [106.95, 10.79],
    ],
  ] as [number, number][][],
}
const field = {
  customerId: people.customer.id,
  address: 'Ấp 1',
  status: 'ACTIVE',
  deactivatedAt: null,
  field: {
    id: 'field-id',
    name: 'Ruộng lúa A',
    description: null,
    referenceLatitude: null,
    referenceLongitude: null,
    boundary,
    boundarySource: 'MANUAL_COORDINATES',
    areaHa: 0.6,
    areaM2: 6000,
    version: 4,
  },
}
const summary = (patch: Partial<TicketSummary> = {}): TicketSummary => ({
  id: 'ticket-id',
  code: 'NV-001',
  title: 'Phun thuốc lúa',
  kind: 'MISSION_REQUEST',
  status: 'SUBMITTED',
  customerId: people.customer.id,
  assignedManagerId: null,
  currentAssigneeId: null,
  acceptedAt: null,
  submittedAt: at,
  resolutionReason: null,
  version: 7,
  customerName: people.customer.fullName,
  assignedManagerName: null,
  currentAssigneeName: null,
  currentAssigneeRole: null,
  fieldId: 'field-id',
  fieldName: 'Ruộng lúa A',
  fieldAreaM2: 6000,
  fieldAction: null,
  requestedStartAt: '2027-01-10T23:00:00Z',
  requestedEndAt: '2027-01-11T04:00:00Z',
  updatedAt: at,
  missionTypeId: 'type-id',
  missionTypeCode: 'SPRAYING',
  missionTypeName: 'Phun thuốc',
  customerTask: null,
  customerTaskReason: null,
  cancellationReason: null,
  ...patch,
})
const heldBy = (who: 'manager' | 'expert', patch: Partial<TicketSummary> = {}) =>
  summary({
    status: 'IN_PROGRESS',
    acceptedAt: at,
    assignedManagerId: people.manager.id,
    assignedManagerName: people.manager.fullName,
    currentAssigneeId: people[who].id,
    currentAssigneeName: people[who].fullName,
    currentAssigneeRole: who === 'expert' ? 'EXPERT' : 'MANAGER',
    ...patch,
  })
const event = (type: string, patch: Partial<TicketEvent> = {}): TicketEvent => ({
  id: `event-${type}`,
  type,
  actorId: people.manager.id,
  actorName: people.manager.fullName,
  recipientId: null,
  recipientName: null,
  occurredAt: at,
  reason: null,
  details: null,
  ...patch,
})
const requirements = {
  fieldId: 'field-id',
  missionTypeId: 'type-id',
  objective: 'Phun trừ rầy',
  requestedStartAt: '2027-01-10T23:00:00Z',
  requestedEndAt: '2027-01-11T04:00:00Z',
  parameters: { cropType: 'Lúa', purpose: 'Trừ rầy', sprayVolumeL: 20 },
}
const missionDetail: Partial<TicketDetail> = {
  field: null,
  revisions: [{ number: 1, status: 'APPLIED', requirements, field: null, changeReason: null }],
}

interface Server {
  fields?: (typeof field)[]
  tickets?: TicketSummary[]
  detail?: Partial<TicketDetail>
  events?: TicketEvent[]
  notices?: object[]
  /** Trả lời riêng cho một lệnh ghi, theo "METHOD /đường-dẫn". */
  writes?: Record<string, () => Response>
}

/** Máy chủ giả: đọc thì trả dữ liệu cho sẵn, đường dẫn lạ thì làm test đỏ. */
function serve({
  fields = [field],
  tickets = [],
  detail = missionDetail,
  events = [],
  notices = [],
  writes = {},
}: Server) {
  const calls: { method: string; path: string; query: string; body: unknown }[] = []
  const server = vi.fn(async (input: string, options: RequestInit = {}) => {
    const url = new URL(input)
    const path = url.pathname.slice('/api/v1'.length)
    const method = options.method ?? 'GET'
    expect(new Headers(options.headers).get('Authorization')).toMatch(/^Bearer /)
    calls.push({
      method,
      path,
      query: url.search,
      body: typeof options.body === 'string' ? JSON.parse(options.body) : options.body,
    })
    if (method !== 'GET') return writes[`${method} ${path}`]?.() ?? new Response(null, { status: 204 })
    if (path === '/tickets') return Response.json(page(tickets))
    if (path === '/fields' || path === '/me/fields') return Response.json(page(fields))
    if (path === '/mission-types/available')
      return Response.json([
        {
          id: 'type-id',
          code: 'SPRAYING',
          name: 'Phun thuốc',
          description: null,
          requiredFields: ['cropType', 'purpose', 'sprayVolumeL'],
        },
      ])
    if (path === '/tickets/assignees')
      return Response.json([{ id: people.expert.id, name: people.expert.fullName, role: 'EXPERT' }])
    if (path === '/me/notifications' || path === '/internal-notifications') return Response.json(page(notices))
    const [, id, part] = path.match(/^\/tickets\/([^/]+)(?:\/([\w-]+))?$/) ?? []
    const ticket = tickets.find((item) => item.id === id)
    if (ticket && !part) return Response.json({ field: null, revisions: [], currentField: null, ...detail, ticket })
    if (part === 'history') return Response.json(events)
    if (part === 'comments' || part === 'attachments' || part === 'cancellation-requests') return Response.json([])
    // Đội drone, thời tiết… không thuộc phần đang thử.
    return path.startsWith('/tickets')
      ? new Response(null, { status: 500 })
      : Response.json(path === '/uav-profiles' || path === '/drones' || path === '/batteries' ? page([]) : {})
  })
  vi.stubGlobal('fetch', server)
  return {
    calls,
    writes: () => calls.filter((call) => call.method !== 'GET'),
    reads: () => calls.filter((call) => call.method === 'GET').map((call) => call.path),
  }
}

function open(role: AppRole, route: string) {
  const who = role === 'CUSTOMER' ? 'customer' : role === 'EXPERT' ? 'expert' : 'manager'
  const session = makeSession(role === 'CUSTOMER' ? 'customer' : 'staff', {
    user: { ...people[who], roles: [role] },
    mode: 'api',
  })
  return render(
    renderWorkspace(
      <FleetProvider>
        <Routes />
      </FleetProvider>,
      { portal: session.portal, route, session },
    ),
  )
}
const click = async (name: string | RegExp) => userEvent.click(await screen.findByRole('button', { name }))
const dialog = async () => within(await screen.findByRole('dialog'))
const action = (body: object) => ({
  method: 'POST',
  path: '/tickets/ticket-id/actions',
  query: '',
  body: expect.objectContaining({ version: 7, ...body }),
})

beforeEach(() => {
  installLocalStorage()
  installMatchMedia(true)
  window.scrollTo = vi.fn()
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('khách hàng', () => {
  it('danh sách cánh đồng trống khi khách chỉ có phiếu thêm đang chờ xử lý', async () => {
    serve({
      fields: [],
      tickets: [
        summary({ kind: 'FIELD_REQUEST', fieldAction: 'ADD', fieldId: 'pending-id', fieldName: 'Ruộng chờ duyệt' }),
      ],
    })
    open('CUSTOMER', '/customer/khu-vuc-canh-tac')
    expect(await screen.findByText('Bạn chưa có cánh đồng nào')).toBeTruthy()
    expect(screen.queryByRole('img', { name: 'Bản đồ các cánh đồng của tôi' })).toBeNull()
  })

  it('chỉ lấy cánh đồng đã lưu của khách, kể cả khi có phiếu thêm, sửa và ngưng đang xử lý', async () => {
    const server = serve({
      tickets: [
        summary({
          id: 'new',
          code: 'CD-010',
          kind: 'FIELD_REQUEST',
          fieldAction: 'ADD',
          fieldId: 'pending-id',
          fieldName: 'Ruộng chờ duyệt',
          status: 'SUBMITTED',
        }),
        summary({
          id: 'working',
          code: 'CD-011',
          kind: 'FIELD_REQUEST',
          fieldAction: 'ADD',
          fieldId: 'working-id',
          fieldName: 'Ruộng đang xử lý',
          status: 'IN_PROGRESS',
        }),
        summary({
          id: 'edit',
          code: 'CD-012',
          kind: 'FIELD_REQUEST',
          fieldAction: 'UPDATE',
          fieldName: 'Tên đề xuất mới',
          status: 'IN_PROGRESS',
        }),
        summary({ id: 'stop', code: 'CD-013', kind: 'FIELD_REQUEST', fieldAction: 'DEACTIVATE', status: 'SUBMITTED' }),
      ],
    })
    open('CUSTOMER', '/customer/khu-vuc-canh-tac')
    const list = within(await screen.findByRole('list', { name: 'Danh sách cánh đồng' }))
    expect(server.reads()).toContain('/me/fields')
    expect(list.queryAllByText(/Ruộng chờ duyệt|Ruộng đang xử lý|Tên đề xuất mới/)).toHaveLength(0)
    expect(screen.getByText(/1 cánh đồng đang sử dụng/)).toBeTruthy()
    expect(list.getByText('Ruộng lúa A')).toBeTruthy()
    fireEvent.click(list.getByRole('button', { name: 'Xem bản đồ Ruộng lúa A' }))
    fireEvent.click(screen.getByRole('radio', { name: 'Sơ đồ' }))
    const map = screen.getByRole('img', { name: 'Bản đồ các cánh đồng của tôi' })
    expect(map.textContent).not.toMatch(/Ruộng chờ duyệt|Ruộng đang xử lý|Tên đề xuất mới/)
  })

  it('khách xem bản cuối và đồng ý tạo qua thao tác đóng phiếu', async () => {
    const server = serve({
      tickets: [
        summary({
          status: 'RESOLVED',
          kind: 'FIELD_REQUEST',
          code: 'CD-003',
          fieldAction: 'ADD',
          fieldId: null,
          fieldName: null,
          title: 'Thêm cánh đồng',
        }),
      ],
      events: [event('RESOLVE', { details: { outcome: 'COMPLETED', content: 'Đã kiểm tra hồ sơ' } })],
      detail: {
        field: {
          action: 'ADD',
          targetFieldId: null,
          name: 'Ruộng lúa mùa',
          address: 'Ấp 1',
          boundary: null,
          areaM2: 6000,
          createdFieldId: null,
          deactivationReason: null,
        },
        currentField: null,
      },
    })
    open('CUSTOMER', '/customer/phieu-canh-dong/CD-003')
    const approve = await screen.findByRole('button', { name: 'Đồng ý tạo cánh đồng và đóng phiếu' })
    expect(screen.getAllByText('Ruộng lúa mùa').length).toBeGreaterThan(0)
    await userEvent.click(approve)
    expect(server.writes()).toHaveLength(0)
    await userEvent.click((await dialog()).getByRole('button', { name: 'Đồng ý tạo cánh đồng và đóng phiếu' }))
    await waitFor(() => expect(server.writes()).toEqual([action({ action: 'CLOSE' })]))
  })
  it('chỉ gọi API của khách và hiện phiếu từ máy chủ', async () => {
    const server = serve({ tickets: [summary()] })
    open('CUSTOMER', '/customer/quan-ly-phieu')

    expect((await screen.findAllByText('Phun thuốc lúa')).length).toBeGreaterThan(0)
    expect(server.reads()).toContain('/me/fields')
    expect(server.reads()).not.toContain('/fields')
    expect(server.reads()).not.toContain('/tickets/assignees')
    expect(server.reads()).not.toContain('/internal-notifications')
  })

  it('báo lỗi và cho tải lại khi máy chủ hỏng', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json({}, { status: 500 })),
    )
    open('CUSTOMER', '/customer/quan-ly-phieu')
    expect(await screen.findByRole('button', { name: /Tải lại dữ liệu/ })).toBeTruthy()

    serve({ tickets: [summary()] })
    await click(/Tải lại dữ liệu/)
    expect((await screen.findAllByText('Phun thuốc lúa')).length).toBeGreaterThan(0)
  })

  it.each(['MANAGER', 'CUSTOMER'] as const)(
    '%s thấy nhãn yêu cầu bổ sung trong trao đổi sau khi khách đã trả lời',
    async (role) => {
      serve({
        tickets: [heldBy('manager')],
        events: [
          event('REQUEST_INFORMATION', { details: { content: 'Cần tên thuốc trên nhãn' } }),
          event('PROVIDE_INFORMATION', { details: { content: 'Thuốc A' } }),
        ],
      })
      open(role, role === 'MANAGER' ? '/staff/quan-ly-phieu/NV-001' : '/customer/quan-ly-phieu/NV-001')
      if (role === 'MANAGER') await userEvent.click(await screen.findByRole('tab', { name: /Trao đổi/ }))
      const reason = await screen.findByText('Cần tên thuốc trên nhãn', { selector: 'li p' })
      const label = 'Yêu cầu bổ sung thông tin'
      expect(within(reason.closest('li')!).getByText(label)).toBeTruthy()
      const reply = screen.getByText('Thuốc A', { selector: 'li p' })
      expect(within(reply.closest('li')!).queryByText(label)).toBeNull()
    },
  )

  it('Manager phải nhập lý do trước khi gửi yêu cầu bổ sung', async () => {
    const server = serve({ tickets: [heldBy('manager', { status: 'UNDER_REVIEW', acceptedAt: null })] })
    open('MANAGER', '/staff/quan-ly-phieu/NV-001')
    await click('Yêu cầu bổ sung')
    const box = await dialog()
    const send = box.getByRole('button', { name: 'Gửi yêu cầu' }) as HTMLButtonElement
    const input = box.getByLabelText(/Thông tin cần bổ sung/)
    expect(send.disabled).toBe(true)
    await userEvent.type(input, '   ')
    expect(send.disabled).toBe(true)
    await userEvent.type(input, 'Cần tên thuốc')
    await userEvent.click(send)
    await waitFor(() =>
      expect(server.writes()).toEqual([action({ action: 'REQUEST_INFORMATION', content: 'Cần tên thuốc' })]),
    )
  })

  it('hiện lý do kèm nhãn trên phiếu cánh đồng của khách', async () => {
    serve({
      tickets: [
        heldBy('manager', {
          kind: 'FIELD_REQUEST',
          code: 'CD-002',
          fieldAction: 'ADD',
          fieldId: null,
          fieldName: null,
          title: 'Thêm ruộng',
        }),
      ],
      detail: {
        field: {
          action: 'ADD',
          targetFieldId: null,
          name: 'Ruộng lúa mới',
          address: 'Ấp 1',
          boundary: null,
          areaM2: 6000,
          createdFieldId: null,
          deactivationReason: null,
        },
        currentField: null,
      },
      events: [event('REQUEST_INFORMATION', { details: { content: 'Gửi lại giấy tờ đất' } })],
    })
    open('CUSTOMER', '/customer/phieu-canh-dong/CD-002')
    const badge = await screen.findByText('Yêu cầu bổ sung thông tin', { selector: 'li span' })
    expect(within(badge.closest('li')!).getByText('Gửi lại giấy tờ đất')).toBeTruthy()
  })

  it('bổ sung thông tin kèm phiên bản đang thấy', async () => {
    const server = serve({
      tickets: [
        heldBy('manager', {
          status: 'NEEDS_INFO',
          acceptedAt: null,
          currentAssigneeId: people.customer.id,
          customerTask: 'INFORMATION',
          customerTaskReason: 'Cho biết tên thuốc',
        }),
      ],
      events: [event('REQUEST_INFORMATION', { details: { content: 'Cho biết tên thuốc' } })],
    })
    open('CUSTOMER', '/customer/quan-ly-phieu/NV-001')
    expect((await screen.findAllByText('Cho biết tên thuốc')).length).toBeGreaterThan(0)
    await userEvent.type(screen.getByLabelText(/Nội dung bổ sung/), 'Thuốc A')
    await click(/Gửi bổ sung/)
    await waitFor(() =>
      expect(server.writes()).toEqual([action({ action: 'PROVIDE_INFORMATION', content: 'Thuốc A' })]),
    )
  })

  it('đánh dấu đã đọc thông báo trên máy chủ', async () => {
    const server = serve({
      tickets: [summary()],
      notices: [
        { id: 'notice-id', eventCode: 'ACCEPT', ticketId: 'ticket-id', createdAt: at, readAt: null, message: '' },
      ],
    })
    open('CUSTOMER', '/customer')
    await click(/Thông báo/)
    await userEvent.click(await screen.findByText('Phiếu đã được tiếp nhận.'))
    await waitFor(() => expect(server.writes().map((call) => call.path)).toEqual(['/me/notifications/notice-id/read']))
  })
})

describe('Manager', () => {
  it('mở xem xét phiếu đang chờ', async () => {
    const server = serve({ tickets: [summary()] })
    open('MANAGER', '/staff/quan-ly-phieu/NV-001')
    await click(/Mở xem xét/)
    await userEvent.click((await dialog()).getByRole('button', { name: 'Xem xét' }))
    await waitFor(() => expect(server.writes()).toEqual([action({ action: 'START_REVIEW' })]))
  })

  it.each([
    ['MISSION_REQUEST', 'quan-ly-phieu', {}],
    ['FIELD_REQUEST', 'phieu-canh-dong', { fieldAction: 'ADD' }],
  ] as const)('%s: hỏi lại trước khi nhận xem xét', async (kind, path, more) => {
    const server = serve({ tickets: [summary({ kind, ...more })] })
    open('MANAGER', `/staff/${path}/NV-001`)
    await click(/Mở xem xét/)
    const asking = await dialog()
    expect(asking.getByText('Xem xét phiếu NV-001?')).toBeTruthy()
    expect(asking.getByText('Bạn sẽ là người chịu trách nhiệm phụ trách phiếu này.')).toBeTruthy()
    await userEvent.click(asking.getByRole('button', { name: 'Quay lại' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(server.writes()).toEqual([])
    await click(/Mở xem xét/)
    await userEvent.click((await dialog()).getByRole('button', { name: 'Xem xét' }))
    await waitFor(() => expect(server.writes()).toEqual([action({ action: 'START_REVIEW' })]))
  })

  it.each([
    ['MISSION_REQUEST', 'quan-ly-phieu', {}],
    ['FIELD_REQUEST', 'phieu-canh-dong', { fieldAction: 'ADD' }],
  ] as const)('%s: popup tiếp nhận hỏi chắc chắn chưa', async (kind, path, more) => {
    serve({ tickets: [heldBy('manager', { kind, acceptedAt: null, status: 'UNDER_REVIEW', ...more })] })
    open('MANAGER', `/staff/${path}/NV-001`)
    await click('Tiếp nhận')
    expect((await dialog()).getByText('Bạn chắc chắn tiếp nhận phiếu?')).toBeTruthy()
  })

  it('không mở thay phiếu khách vừa bổ sung cho Manager khác', async () => {
    serve({
      tickets: [
        summary({
          assignedManagerId: 'other-id',
          assignedManagerName: 'Người Khác',
          currentAssigneeId: 'other-id',
          currentAssigneeName: 'Người Khác',
          currentAssigneeRole: 'MANAGER',
        }),
      ],
    })
    open('MANAGER', '/staff/quan-ly-phieu/NV-001')
    expect((await screen.findAllByText('Phun thuốc lúa')).length).toBeGreaterThan(0)
    expect(screen.queryByRole('button', { name: /Mở xem xét/ })).toBeNull()
  })

  it('giao phiếu cho Expert lấy từ máy chủ', async () => {
    const server = serve({ tickets: [heldBy('manager')] })
    open('MANAGER', '/staff/quan-ly-phieu/NV-001')
    await click(/Giao người xử lý phiếu/)
    const box = await dialog()
    await userEvent.selectOptions(box.getByRole('combobox'), people.expert.fullName)
    await userEvent.type(box.getByRole('textbox'), 'Nhờ xem gió')
    await userEvent.click(box.getByRole('button', { name: /Giao/ }))
    await waitFor(() =>
      expect(server.writes()).toEqual([
        action({ action: 'ASSIGN', recipientId: people.expert.id, content: 'Nhờ xem gió' }),
      ]),
    )
  })

  it('thu hồi phiếu đang giao cho Expert, bắt buộc có lý do', async () => {
    const server = serve({
      tickets: [heldBy('expert')],
      events: [event('ASSIGN', { recipientId: people.expert.id, recipientName: people.expert.fullName })],
    })
    open('MANAGER', '/staff/quan-ly-phieu/NV-001')
    await click(/Thu hồi/)
    const box = await dialog()
    const confirm = box.getByRole('button', { name: /Thu hồi/ })
    await userEvent.click(confirm)
    expect(server.writes()).toEqual([])
    await userEvent.type(box.getByRole('textbox'), 'Expert bận')
    await userEvent.click(confirm)
    await waitFor(() =>
      expect(server.writes()).toEqual([
        action({ action: 'RECALL', reason: 'Expert bận', requestId: expect.any(String) }),
      ]),
    )
  })

  it('gửi kết quả khi chưa hoàn tất phải kèm lý do', async () => {
    const server = serve({ tickets: [heldBy('manager')] })
    open('MANAGER', '/staff/quan-ly-phieu/NV-001')
    await click(/kết quả/i)
    const box = await dialog()
    await userEvent.click(box.getByRole('radio', { name: 'Dừng xử lý' }))
    await userEvent.clear(box.getByLabelText(/Nội dung kết quả/))
    await userEvent.type(box.getByLabelText(/Nội dung kết quả/), 'Chưa bay được')
    await userEvent.click(box.getByRole('button', { name: 'Gửi kết quả' }))
    expect(server.writes()).toEqual([])
    await userEvent.type(box.getByLabelText(/Lý do chưa hoàn tất/), 'Mưa kéo dài')
    await userEvent.click(box.getByRole('button', { name: 'Gửi kết quả' }))
    await waitFor(() =>
      expect(server.writes()).toEqual([
        action({
          action: 'RESOLVE',
          content: 'Chưa bay được',
          outcome: 'NOT_COMPLETED',
          reason: 'Mưa kéo dài',
        }),
      ]),
    )
  })

  it('người khác vừa sửa thì báo lỗi, không tự ghi đè', async () => {
    const server = serve({
      tickets: [summary()],
      writes: {
        'POST /tickets/ticket-id/actions': () => Response.json({ code: 'VERSION_CONFLICT' }, { status: 409 }),
      },
    })
    open('MANAGER', '/staff/quan-ly-phieu/NV-001')
    await click(/Mở xem xét/)
    await userEvent.click((await dialog()).getByRole('button', { name: 'Xem xét' }))
    expect(await screen.findByText(/vừa được người khác sửa/)).toBeTruthy()
    expect(server.writes()).toHaveLength(1)
  })

  it('Manager lưu đề xuất thêm vào phiếu, không ghi trực tiếp cánh đồng', async () => {
    const server = serve({
      tickets: [
        heldBy('manager', {
          kind: 'FIELD_REQUEST',
          code: 'CD-002',
          fieldAction: 'ADD',
          fieldId: null,
          fieldName: null,
          title: 'Thêm ruộng',
        }),
      ],
      detail: {
        field: {
          action: 'ADD',
          targetFieldId: null,
          name: 'Ruộng lúa mới',
          address: 'Ấp 1',
          boundary: null,
          areaM2: 6000,
          createdFieldId: null,
          deactivationReason: null,
        },
        currentField: null,
      },
    })
    open('MANAGER', '/staff/phieu-canh-dong/CD-002')
    const edit = await screen.findByRole('button', { name: 'Chỉnh sửa đề xuất' })
    expect(screen.getByRole('button', { name: 'Gửi kết quả' })).toBeTruthy()
    await userEvent.click(edit)
    const name = await screen.findByDisplayValue('Ruộng lúa mới')
    await userEvent.clear(name)
    await userEvent.type(name, 'Ruộng lúa mùa')
    await userEvent.click(screen.getByRole('button', { name: 'Lưu đề xuất' }))
    await waitFor(() =>
      expect(server.writes()).toEqual([
        expect.objectContaining({
          method: 'POST',
          path: '/tickets/ticket-id/field-proposal',
          body: {
            version: 7,
            field: expect.objectContaining({
              action: 'ADD',
              name: 'Ruộng lúa mùa',
              address: 'Ấp 1',
              declaredAreaM2: 6000,
            }),
          },
        }),
      ]),
    )
  })
  it('thực hiện đề xuất cánh đồng của khách kèm phiên bản cánh đồng', async () => {
    const server = serve({
      tickets: [heldBy('manager', { kind: 'FIELD_REQUEST', code: 'CD-001', fieldAction: 'UPDATE', title: 'Đổi tên' })],
      detail: {
        field: {
          action: 'UPDATE',
          targetFieldId: 'field-id',
          name: 'Ruộng lúa mới',
          address: null,
          boundary: null,
          areaM2: null,
          createdFieldId: null,
          deactivationReason: null,
        },
        currentField: {
          id: 'field-id',
          name: 'Ruộng lúa A',
          address: 'Ấp 1',
          boundary,
          areaM2: 6000,
          active: true,
          version: 4,
        },
      },
    })
    open('MANAGER', '/staff/phieu-canh-dong/CD-001')
    expect((await screen.findAllByText('Ruộng lúa mới')).length).toBeGreaterThan(0)
    // Chưa cập nhật cánh đồng thì chưa gửi kết quả được.
    expect(screen.queryByRole('button', { name: /Gửi kết quả cho khách/ })).toBeNull()
    const [perform] = screen.getAllByRole('button').filter((item) => /cánh đồng$/i.test(item.textContent ?? ''))
    await userEvent.click(perform)
    await userEvent.click((await dialog()).getByRole('button', { name: 'Thực hiện' }))
    await waitFor(() =>
      expect(server.writes()).toEqual([
        {
          method: 'POST',
          path: '/tickets/ticket-id/field-execution',
          query: '',
          body: { version: 7, fieldVersion: 4 },
        },
      ]),
    )
  })

  it('không hiện nút lập phiếu thay khách vì máy chủ chưa có', async () => {
    serve({ tickets: [] })
    open('MANAGER', '/staff/phieu-canh-dong')
    expect(await screen.findByRole('heading', { name: 'Phiếu cánh đồng' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Tạo phiếu thay khách/ })).toBeNull()
  })
})

describe('Expert', () => {
  const handed = [event('ASSIGN', { recipientId: people.expert.id, recipientName: people.expert.fullName })]

  it('trả phiếu về Manager kèm ý kiến, không gọi API của Manager', async () => {
    const server = serve({ tickets: [heldBy('expert')], events: handed })
    open('EXPERT', '/staff/nhiem-vu/NV-001')
    await click(/Gửi ý kiến và trả Manager/)
    const box = await dialog()
    await userEvent.type(box.getByRole('textbox'), 'Nên bay sáng sớm')
    await userEvent.click(box.getByRole('button', { name: /Gửi và trả phiếu/ }))
    await waitFor(() =>
      expect(server.writes()).toEqual([action({ action: 'RETURN_TO_MANAGER', content: 'Nên bay sáng sớm' })]),
    )
    for (const path of ['/fields', '/tickets/assignees', '/tickets/ticket-id/cancellation-requests'])
      expect(server.reads()).not.toContain(path)
  })

  it('không mở được phiếu máy chủ không giao cho mình', async () => {
    serve({ tickets: [], events: handed })
    open('EXPERT', '/staff/nhiem-vu/NV-001')
    expect(await screen.findByText('Phiếu này không được giao cho bạn')).toBeTruthy()
  })
})

describe('sai vai trò', () => {
  it.each<[AppRole, string]>([
    ['EXPERT', '/staff/quan-ly-phieu/NV-001'],
    ['EXPERT', '/staff/phieu-canh-dong'],
    ['MANAGER', '/staff/nhiem-vu/NV-001'],
    ['OPERATOR', '/staff/quan-ly-phieu/NV-001'],
    ['TECHNICIAN', '/staff/phieu-canh-dong'],
  ])('%s không vào được %s', async (role, route) => {
    serve({ tickets: [heldBy('manager')] })
    open(role, route)
    expect(await screen.findByRole('heading', { name: 'Bạn không có quyền truy cập' })).toBeTruthy()
    expect(screen.queryByText('Phun thuốc lúa')).toBeNull()
  })
})
