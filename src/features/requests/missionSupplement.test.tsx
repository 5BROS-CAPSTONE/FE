import type { ReactNode } from 'react'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useRoutes } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { AppRole } from '@/auth/model'
import { customerRoute } from '@/portals/customer/routes'
import { staffRoute } from '@/portals/staff/routes'
import { FleetProvider } from '@/store/FleetProvider'
import { installLocalStorage, installMatchMedia, makeSession, renderWorkspace } from '@/test/dom'

vi.mock('@/motion/PageTransition', () => ({
  default: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}))

const Routes = () => useRoutes([customerRoute, staffRoute])
const page = (items: unknown[]) => ({ items, totalPages: 1 })
const at = '2026-01-05T02:00:00Z'
const later = '2026-01-06T03:00:00Z'
const mission = (objective: string, sprayVolumeL = 20) => ({
  fieldId: 'field-id',
  missionTypeId: 'type-id',
  objective,
  // Ngày đã qua: khách không đổi ngày thì vẫn gửi bổ sung được.
  requestedStartAt: '2026-01-09T23:00:00Z',
  requestedEndAt: '2026-01-10T04:00:00Z',
  parameters: { cropType: 'Lúa', purpose: 'Trừ rầy', sprayVolumeL },
})
const event = (type: string, occurredAt: string, details: object) => ({
  id: type,
  type,
  actorId: 'customer-id',
  actorName: 'Trần Khách',
  recipientId: null,
  recipientName: null,
  occurredAt,
  reason: null,
  details,
})
const first = event('SUBMIT', at, { submitted: { title: 'Phun thuốc lúa', mission: mission('Phun trừ rầy') } })
const asked = event('REQUEST_INFORMATION', at, { content: 'Cho biết tên thuốc' })
const second = event('PROVIDE_INFORMATION', later, {
  content: 'Đã sửa',
  submitted: { title: 'Phun thuốc lúa', mission: mission('Phun trừ rầy nâu', 25) },
})
const fieldOf = (name: string, areaM2: number) => ({
  action: 'ADD',
  targetFieldId: null,
  name,
  address: 'Ấp 1',
  boundary: null,
  areaM2,
  createdFieldId: null,
  deactivationReason: null,
})

function visit(role: AppRole, route: string, events: object[], patch: object = {}, detail: object = {}) {
  const writes: { path: string; body: unknown }[] = []
  const ticket = {
    id: 'ticket-id',
    code: 'NV-001',
    title: 'Phun thuốc lúa',
    kind: 'MISSION_REQUEST',
    status: 'NEEDS_INFO',
    customerId: 'customer-id',
    assignedManagerId: 'manager-id',
    currentAssigneeId: 'customer-id',
    acceptedAt: null,
    submittedAt: at,
    resolutionReason: null,
    version: 7,
    customerName: 'Trần Khách',
    assignedManagerName: 'Lê Quản Lý',
    currentAssigneeName: 'Trần Khách',
    currentAssigneeRole: null,
    fieldId: 'field-id',
    fieldName: 'Ruộng lúa A',
    fieldAreaM2: 6000,
    fieldAction: null,
    requestedStartAt: '2026-01-09T23:00:00Z',
    requestedEndAt: '2026-01-10T04:00:00Z',
    updatedAt: at,
    missionTypeId: 'type-id',
    missionTypeCode: 'SPRAYING',
    missionTypeName: 'Phun thuốc',
    customerTask: 'INFORMATION',
    customerTaskReason: 'Cho biết tên thuốc',
    cancellationReason: null,
    ...patch,
  }
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string, options: RequestInit = {}) => {
      const path = new URL(input).pathname.slice('/api/v1'.length)
      if (options.method && options.method !== 'GET') {
        writes.push({ path, body: typeof options.body === 'string' ? JSON.parse(options.body) : options.body })
        return Response.json(path.endsWith('/draft') ? { ...ticket, version: 8 } : {})
      }
      if (path === '/tickets') return Response.json(page([ticket]))
      if (path === '/me/fields' || path === '/fields')
        return Response.json(
          page([
            {
              customerId: 'customer-id',
              address: 'Ấp 1',
              status: 'ACTIVE',
              deactivatedAt: null,
              field: {
                id: 'field-id',
                name: 'Ruộng lúa A',
                description: null,
                referenceLatitude: null,
                referenceLongitude: null,
                boundary: null,
                boundarySource: null,
                areaHa: 0.6,
                areaM2: 6000,
                version: 1,
              },
            },
          ]),
        )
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
      if (path === '/tickets/ticket-id')
        return Response.json({
          ticket,
          field: null,
          currentField: null,
          revisions: [
            {
              number: 1,
              status: 'APPLIED',
              requirements: mission('Phun trừ rầy'),
              field: null,
              changeReason: null,
            },
          ],
          ...detail,
        })
      if (path.endsWith('/history')) return Response.json(events)
      if (path.endsWith('/attachments'))
        return Response.json([{ id: 'file-id', fileName: 'so-do.pdf', sizeBytes: 9, removed: false }])
      if (/\/(comments|cancellation-requests)$/.test(path) || /^\/tickets\/(assignees|customers)$/.test(path))
        return Response.json([])
      return Response.json(page([]))
    }),
  )
  const customer = role === 'CUSTOMER'
  const portal = customer ? 'customer' : 'staff'
  const session = makeSession(portal, {
    user: customer
      ? { id: 'customer-id', fullName: 'Trần Khách', roles: [role] }
      : { id: 'manager-id', fullName: 'Lê Quản Lý', roles: [role] },
    mode: 'api',
  })
  render(
    renderWorkspace(
      <FleetProvider>
        <Routes />
      </FleetProvider>,
      { portal, route, session },
    ),
  )
  return writes
}

beforeEach(() => {
  installLocalStorage()
  installMatchMedia(true)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const detailPage = '/customer/quan-ly-phieu/NV-001'

it('khách sửa ô trên phiếu rồi gửi bổ sung, file cũ giữ nguyên', async () => {
  const writes = visit('CUSTOMER', detailPage, [first, asked])
  await userEvent.type(await screen.findByLabelText(/Nội dung bổ sung/), 'Thuốc A')
  await userEvent.click(screen.getByRole('button', { name: /Sửa thông tin phiếu/ }))

  // Chữ đã gõ ở trang phiếu không bị mất khi sang form.
  expect((await screen.findByLabelText<HTMLTextAreaElement>(/Nội dung bổ sung/)).value).toBe('Thuốc A')
  expect(screen.getByLabelText<HTMLInputElement>(/Mục đích/).value).toBe('Trừ rầy')
  expect(screen.getByText(/Đã gửi: so-do\.pdf/)).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Bỏ file so-do.pdf' })).toBeNull()
  expect(screen.queryByRole('button', { name: /Lưu nháp/ })).toBeNull()

  await userEvent.clear(screen.getByLabelText(/Mục đích/))
  await userEvent.type(screen.getByLabelText(/Mục đích/), 'Trừ đạo ôn')
  await userEvent.click(screen.getByRole('button', { name: /Gửi bổ sung/ }))
  await waitFor(() =>
    expect(writes).toMatchObject([
      {
        path: '/tickets/ticket-id/draft',
        body: {
          version: 7,
          mission: { requestedStartAt: '2026-01-09T23:00:00.000Z', parameters: { purpose: 'Trừ đạo ôn' } },
        },
      },
      {
        path: '/tickets/ticket-id/actions',
        body: { version: 8, action: 'PROVIDE_INFORMATION', content: 'Thuốc A' },
      },
    ]),
  )
})

it('thiếu nội dung bổ sung thì chưa gửi gì', async () => {
  const writes = visit('CUSTOMER', `${detailPage}/sua`, [first, asked])
  await userEvent.click(await screen.findByRole('button', { name: /Gửi bổ sung/ }))
  expect(screen.getByText('Vui lòng nhập nội dung bổ sung')).toBeTruthy()
  expect(writes).toEqual([])
})

it('Manager đã tiếp nhận thì khách không sửa được các ô', async () => {
  visit('CUSTOMER', detailPage, [first, asked], { acceptedAt: at })
  expect(await screen.findByLabelText(/Nội dung bổ sung/)).toBeTruthy()
  expect(screen.queryByRole('button', { name: /Sửa thông tin phiếu/ })).toBeNull()
  cleanup()
  visit('CUSTOMER', `${detailPage}/sua`, [first, asked], { acceptedAt: at })
  await waitFor(() => expect(screen.queryByLabelText(/Nội dung bổ sung/)).toBeNull())
  expect(screen.queryByRole('button', { name: /Gửi bổ sung/ })).toBeNull()
})

it.each([
  ['CUSTOMER', detailPage, 'Các lần bạn gửi'],
  ['MANAGER', '/staff/quan-ly-phieu/NV-001', 'Các lần khách gửi'],
] as const)('%s xem được bản ban đầu và ô đã đổi của phiếu nhiệm vụ', async (role, route, title) => {
  visit(role, route, [first, asked, second])
  const panel = within((await screen.findByRole('heading', { name: title })).closest('section')!)
  expect(panel.getByText('Phun trừ rầy', { selector: 'dd' })).toBeTruthy()
  const changes = within(panel.getByRole('table'))
  expect(changes.getByRole('row', { name: 'Lượng dung dịch 20 lít 25 lít' })).toBeTruthy()
  expect(changes.getByRole('row', { name: 'Nội dung yêu cầu Phun trừ rầy Phun trừ rầy nâu' })).toBeTruthy()
  expect(changes.getAllByRole('row')).toHaveLength(3)
})

it.each([
  ['CUSTOMER', '/customer/phieu-canh-dong/NV-001', 'Các lần bạn gửi'],
  ['MANAGER', '/staff/phieu-canh-dong/NV-001', 'Các lần khách gửi'],
] as const)('%s xem được ô đã đổi của phiếu cánh đồng', async (role, route, title) => {
  visit(
    role,
    route,
    [
      event('SUBMIT', at, { submitted: { title: 'Thêm ruộng', field: fieldOf('Ruộng A', 10_000) } }),
      event('PROVIDE_INFORMATION', later, { submitted: { title: 'Thêm ruộng', field: fieldOf('Ruộng B', 15_000) } }),
    ],
    { kind: 'FIELD_REQUEST', fieldAction: 'ADD', fieldId: null },
    { field: fieldOf('Ruộng B', 15_000), revisions: [] },
  )
  const panel = within((await screen.findByRole('heading', { name: title })).closest('section')!)
  expect(panel.getByRole('row', { name: 'Tên cánh đồng Ruộng A Ruộng B' })).toBeTruthy()
  expect(panel.getByRole('row', { name: 'Diện tích 1.00 ha 1.50 ha' })).toBeTruthy()
})

it('mới gửi một lần thì không hiện các lần gửi', async () => {
  visit('CUSTOMER', detailPage, [first, asked])
  await screen.findByLabelText(/Nội dung bổ sung/)
  expect(screen.queryByRole('heading', { name: 'Các lần bạn gửi' })).toBeNull()
})

const chat = async (role: AppRole, route: string) => {
  if (role === 'MANAGER') await userEvent.click(await screen.findByRole('tab', { name: /Trao đổi/ }))
  else await screen.findByRole('heading', { name: 'Trao đổi với đội vận hành' })
  const list = screen.queryAllByRole('list').find((item) => /Đã sửa/.test(item.textContent ?? ''))!
  expect(list, route).toBeTruthy()
  return within(list)
    .getAllByRole('listitem')
    .map((item) => item.textContent)
}

it.each([
  ['CUSTOMER', detailPage],
  ['MANAGER', '/staff/quan-ly-phieu/NV-001'],
] as const)('%s thấy câu yêu cầu bổ sung và lý do làm lại trong khung trao đổi', async (role, route) => {
  const again = event('REOPEN', '2026-01-08T02:00:00Z', {})
  visit(role, route, [first, asked, second, { ...again, reason: 'Còn sót góc ruộng' }], {
    status: 'IN_PROGRESS',
    acceptedAt: at,
    currentAssigneeId: 'manager-id',
    customerTask: null,
    customerTaskReason: null,
  })
  const messages = await chat(role, route)
  expect(messages).toHaveLength(3)
  expect(messages[0]).toMatch(/Yêu cầu bổ sung thông tin· .*\d{2}:\d{2}Cho biết tên thuốc$/)
  expect(messages[1]).toMatch(/\d{2}:\d{2}Đã sửa$/)
  expect(messages[2]).toMatch(/Yêu cầu xử lý lại· .*\d{2}:\d{2}Còn sót góc ruộng$/)
})
