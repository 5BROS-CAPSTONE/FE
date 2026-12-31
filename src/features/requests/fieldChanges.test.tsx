import type { ReactNode } from 'react'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useRoutes } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { customerRoute } from '@/portals/customer/routes'
import { staffRoute } from '@/portals/staff/routes'
import { FleetProvider } from '@/store/FleetProvider'
import { installLocalStorage, installMatchMedia, makeSession, renderWorkspace } from '@/test/dom'

vi.mock('@/motion/PageTransition', () => ({
  default: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}))

const Routes = () => useRoutes([customerRoute, staffRoute])
beforeEach(() => {
  installLocalStorage()
  installMatchMedia(true)
  window.scrollTo = vi.fn()
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const fieldId = '15ab6212-2534-45a6-bc7a-a986ff0092c1'
const owner = '57c332b0-fe43-4eb1-b0c1-3d752e09fe58'
const staff = '3b623181-de9e-4af1-9974-d630d37a1464'
const source = {
  action: 'UPDATE',
  targetFieldId: fieldId,
  name: 'Ruộng A',
  address: 'Ấp 1',
  boundary: null,
  deactivationReason: null,
}
function visit(viewer: 'CUSTOMER' | 'MANAGER', task: 'CHANGE' | 'INFORMATION' | null, route: string, stopping = false) {
  const manager = viewer === 'MANAGER'
  const portal = manager ? 'staff' : 'customer'
  const session = makeSession(portal, {
    user: { id: manager ? staff : owner, fullName: manager ? 'Lê Quản Lý' : 'Trần Khách', roles: [viewer] },
    mode: 'api',
  })
  const ticket = {
    id: 'ticket-id',
    kind: 'FIELD_REQUEST',
    fieldAction: stopping ? 'DEACTIVATE' : 'UPDATE',
    code: 'CD-001',
    title: 'Sửa ruộng',
    version: 7,
    customerId: owner,
    customerName: 'Trần Khách',
    assignedManagerId: staff,
    assignedManagerName: 'Lê Quản Lý',
    currentAssigneeId: manager ? staff : owner,
    currentAssigneeName: session.user.fullName,
    currentAssigneeRole: viewer,
    acceptedAt: task === 'INFORMATION' ? null : '2026-12-18T08:00:00Z',
    submittedAt: '2026-12-17T08:00:00Z',
    updatedAt: '2026-12-20T08:00:00Z',
    status: manager ? 'IN_PROGRESS' : 'NEEDS_INFO',
    customerTask: task,
    customerTaskReason: 'Đo lại',
    fieldName: 'Ruộng A',
    fieldId,
    fieldAreaM2: 20000,
  }
  const field = {
    id: fieldId,
    name: 'Ruộng A',
    areaHa: 2,
    areaM2: 20000,
    version: 3,
    referenceLatitude: null,
    referenceLongitude: null,
    boundary: null,
    boundarySource: 'NONE',
  }
  const revisions =
    task === 'CHANGE'
      ? [{ number: 2, status: 'WAITING_CUSTOMER', field: { ...source, name: 'Ruộng B', declaredAreaM2: 18000 } }]
      : []
  const page = (items: unknown[]) => Response.json({ items, totalPages: 1 })
  const writes: { path: string; body: Record<string, unknown> }[] = []
  vi.stubGlobal('fetch', async (input: string, init: RequestInit = {}) => {
    const path = new URL(input).pathname.slice('/api/v1'.length)
    if (path === '/tickets/customers/search') {
      expect(init.method).toBe('POST')
      expect(init.body).toBe(JSON.stringify({ phone: '0900016644' }))
      return Response.json([{ id: 'new-owner', name: 'Trần Khách', phoneSuffix: '6644' }])
    }
    if (init.method && init.method !== 'GET') {
      writes.push({ path, body: JSON.parse(String(init.body)) })
      if (path.endsWith('/field-drafts'))
        return Response.json({ ...ticket, status: 'DRAFT', version: 0 }, { status: 201 })
      return path.endsWith('/draft') ? Response.json({ ...ticket, version: 8 }) : new Response(null, { status: 204 })
    }
    if (path === `/fields/${fieldId}/deactivation-impact`)
      return Response.json({ inFlight: true, affectedFlights: [{ code: 'NV-912' }] })
    if (task === 'INFORMATION' && path === '/tickets/ticket-id/attachments')
      return Response.json([{ id: 'sent', fileName: 'so-do.pdf', sizeBytes: 100, removed: false }])
    if (path === '/tickets') return page([ticket])
    if (path === '/fields' || path === '/me/fields')
      return page([{ customerId: owner, field, deactivatedAt: null, address: 'Ấp 1' }])
    if (path === '/tickets/customers')
      return Response.json([
        { id: owner, name: 'Trần Khách', phoneSuffix: '6644' },
        { id: 'new-owner', name: 'Trần Khách', phoneSuffix: '6644' },
      ])
    if (path === '/tickets/ticket-id')
      return Response.json({
        ticket,
        field: stopping
          ? { ...source, action: 'DEACTIVATE', deactivationReason: 'Ngưng sử dụng' }
          : { ...source, areaM2: 20000, createdFieldId: null },
        revisions,
        currentField: { ...field, active: true, address: 'Ấp 1' },
      })
    if (path.startsWith('/tickets/') || path.startsWith('/mission-types/')) return Response.json([])
    return page([])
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

it('Manager đổi diện tích và gửi lý do cùng dữ liệu thực tế cho khách xác nhận', async () => {
  const writes = visit('MANAGER', null, '/staff/phieu-canh-dong/CD-001')
  await userEvent.click(await screen.findByRole('button', { name: /Gửi khách xác nhận/ }))
  const reason = await screen.findByLabelText(/Lý do đề xuất/)
  const area = screen.getByLabelText(/^Diện tích$/)
  await userEvent.clear(area)
  await userEvent.type(area, '1.8')
  await userEvent.type(reason, 'Đo lại')
  await userEvent.click(screen.getByRole('button', { name: /Gửi khách xác nhận/ }))
  await waitFor(() =>
    expect(writes[0]?.body).toMatchObject({
      action: 'PROPOSE_CHANGE',
      reason: 'Đo lại',
      field: { targetFieldId: fieldId, declaredAreaM2: 18000 },
    }),
  )
})

it('khách kiểm tra và xác nhận đúng phiên bản đề xuất', async () => {
  const writes = visit('CUSTOMER', 'CHANGE', '/customer/phieu-canh-dong/CD-001')
  expect((await screen.findAllByText('Ruộng B')).length).toBeGreaterThan(0)
  expect(screen.getAllByText('Ruộng A').length).toBeGreaterThan(0)
  expect(document.body.textContent).not.toContain(fieldId)
  expect(document.body.textContent).not.toContain(owner)
  await userEvent.click(screen.getByRole('button', { name: /Xác nhận thay đổi/ }))
  const modal = within(await screen.findByRole('dialog'))
  await userEvent.click(modal.getByRole('button', { name: 'Xác nhận thay đổi' }))
  await waitFor(() => expect(writes[0]?.body).toMatchObject({ action: 'ACCEPT_CHANGE', revisionNo: 2, version: 7 }))
})

it('khách sửa dữ liệu trước khi gửi bổ sung, dùng phiên bản sau khi lưu', async () => {
  const writes = visit('CUSTOMER', 'INFORMATION', '/customer/phieu-canh-dong/CD-001')
  await userEvent.click(await screen.findByRole('button', { name: /Gửi bổ sung/ }))
  const note = await screen.findByLabelText(/Nội dung bổ sung/)
  expect(screen.getByText(/Đã gửi: so-do.pdf/)).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Bỏ file so-do.pdf' })).toBeNull()
  const name = screen.getByLabelText(/Tên cánh đồng/)
  await userEvent.clear(name)
  await userEvent.type(name, 'Ruộng B')
  await userEvent.type(note, 'Đã sửa tên')
  await userEvent.click(screen.getByRole('button', { name: /Gửi bổ sung/ }))
  await userEvent.click(screen.getByRole('button', { name: 'Đồng ý và gửi' }))
  await waitFor(() =>
    expect(writes).toMatchObject([
      { path: '/me/consents', body: { agreed: true, items: ['FIELD_ADDRESS'] } },
      { path: '/tickets/ticket-id/draft', body: { version: 7, field: { name: 'Ruộng B' } } },
      {
        path: '/tickets/ticket-id/actions',
        body: { version: 8, action: 'PROVIDE_INFORMATION', content: 'Đã sửa tên' },
      },
    ]),
  )
})

it('Manager chọn đúng khách chưa có ruộng khi trùng tên và trùng số cuối, lưu nháp theo tài khoản vừa tra', async () => {
  const writes = visit('MANAGER', null, '/staff/phieu-canh-dong/moi')
  const search = await screen.findByLabelText(/Tìm bằng số điện thoại đầy đủ/)
  await userEvent.type(search, '0900016644')
  await userEvent.click(screen.getByRole('button', { name: 'Tìm' }))
  await screen.findByText(/Đã chọn khách theo số điện thoại/)
  expect(document.body.textContent).not.toContain('0900016644')
  expect(document.body.textContent).not.toContain('new-owner')
  expect(document.body.textContent).not.toContain(owner)
  await userEvent.click(screen.getByText(/Thêm cánh đồng/))
  expect(screen.queryByText(/Tải (file|tệp) KML/i)).toBeNull()
  await userEvent.type(screen.getByLabelText(/Tên phiếu/), 'Tạo ruộng đầu tiên')
  await userEvent.click(screen.getByRole('button', { name: /Lưu nháp/ }))
  await waitFor(() =>
    expect(writes[0]).toMatchObject({
      path: '/tickets/customers/new-owner/field-drafts',
      body: { kind: 'FIELD_REQUEST', title: 'Tạo ruộng đầu tiên' },
    }),
  )
})

it('chặn thực hiện phiếu ngưng khi có chuyến đang bay và hiện mã chuyến bị ảnh hưởng', async () => {
  const writes = visit('MANAGER', null, '/staff/phieu-canh-dong/CD-001', true)
  await userEvent.click(await screen.findByRole('button', { name: /Ngưng cánh đồng/ }))
  const modal = within(await screen.findByRole('dialog'))
  await modal.findByRole('alert')
  expect(modal.getByText(/NV-912/)).toBeTruthy()
  expect((modal.getByRole('button', { name: 'Thực hiện' }) as HTMLButtonElement).disabled).toBe(true)
  expect(writes).toHaveLength(0)
})
