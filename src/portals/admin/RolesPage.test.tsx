import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { demoPermissionsFor } from '@/mocks/rolePermissions'
import { installLocalStorage, installMatchMedia, renderWorkspace } from '@/test/dom'
import { listRoles, updateRolePermissions } from './accountsApi'
import { listAuditEvents, resetPreviewStore } from './adminPreview'
import { auditValueLabels, recordChanges } from './auditApi'
import RolesPage from './RolesPage'

const box = (name: string) => screen.findByRole<HTMLInputElement>('checkbox', { name })
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

beforeEach(() => {
  installMatchMedia(true)
  installLocalStorage()
  resetPreviewStore()
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('màn Vai trò và quyền', () => {
  it('tích sửa pin cho Manager, xem lại, nhập lý do rồi lưu', async () => {
    const user = userEvent.setup()
    render(renderWorkspace(<RolesPage />))
    await user.click(await box('Quản lý vận hành – Pin: Sửa'))
    expect((await box('Quản lý vận hành – Pin: Xem')).checked).toBe(true)

    await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByText('Quản lý vận hành – Pin: Xem')).toBeTruthy()
    await user.click(within(dialog).getByRole('button', { name: 'Lưu' }))
    expect(within(dialog).getByText('Nhập lý do thay đổi.')).toBeTruthy()
    await user.type(within(dialog).getByLabelText(/Lý do thay đổi/), 'Manager trực kho pin')
    await user.click(within(dialog).getByRole('button', { name: 'Lưu' }))

    expect(await screen.findByText(/Đã lưu/)).toBeTruthy()
    expect(demoPermissionsFor(['MANAGER'])).toContain('battery:update')
    expect(demoPermissionsFor(['EXPERT'])).not.toContain('battery:update')
    expect((await listAuditEvents({ search: '', entityType: '', actionCode: '', from: '', to: '' }))[0]).toMatchObject({
      entityType: 'ROLE',
      entityKey: 'MANAGER',
      reason: 'Manager trực kho pin',
    })
  })

  it('ô bị khóa không có gì để tích', async () => {
    render(renderWorkspace(<RolesPage />))
    await box('Quản lý vận hành – Pin: Xem')
    const names = screen.getAllByRole('checkbox').map((item) => item.getAttribute('aria-label') ?? '')
    expect(names.filter((name) => /^(Quản trị|Khách)|Tài khoản|Cấu hình hệ thống/.test(name))).toEqual([])
    expect(names.filter((name) => name.includes('Khu vực canh tác')).every((name) => /^Quản lý/.test(name))).toBe(true)
  })

  it('khôi phục mặc định đưa mọi vai trò về ban đầu', async () => {
    const user = userEvent.setup()
    const before = demoPermissionsFor(['TECHNICIAN'])
    await updateRolePermissions(
      'demo',
      undefined,
      'Admin',
      [{ role: 'TECHNICIAN', permissions: ['operating-config:read'], version: 0 }],
      'Thử',
    )
    render(renderWorkspace(<RolesPage />))
    expect((await box('Kỹ thuật viên bảo trì – Drone: Xem')).checked).toBe(false)
    await user.click(screen.getByRole('button', { name: 'Khôi phục mặc định' }))
    await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }))
    await user.type(screen.getByLabelText(/Lý do thay đổi/), 'Trả về ban đầu')
    await user.click(screen.getByRole('button', { name: 'Lưu' }))
    expect(await screen.findByText(/Đã lưu/)).toBeTruthy()
    expect(demoPermissionsFor(['TECHNICIAN']).toSorted()).toEqual(before.toSorted())
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Khôi phục mặc định' }).disabled).toBe(true)
  })

  it('bảng cho biết số quyền của từng vai trò, đổi theo ô vừa bấm', async () => {
    const user = userEvent.setup()
    render(renderWorkspace(<RolesPage />))
    const cell = (await box('Quản lý vận hành – Pin: Xem')).closest('td') as HTMLElement
    const head = screen.getByRole('columnheader', { name: /Quản lý vận hành/ })
    expect(head.textContent).toContain('9 quyền')
    await user.click(cell.querySelector('label')!)
    expect(head.textContent).toContain('10 quyền')
    expect(cell.hasAttribute('data-changed')).toBe(true)
    expect(screen.getByText('1 thay đổi chưa lưu')).toBeTruthy()
  })

  it('hai Admin cùng sửa: người lưu sau bị báo và không ghi đè', async () => {
    const save = (permissions: string[]) =>
      updateRolePermissions('demo', undefined, 'Admin', [{ role: 'OPERATOR', permissions, version: 0 }], 'Thử')
    await save(['weather:read'])
    await expect(save([])).rejects.toThrow(/người khác sửa/)
    expect(demoPermissionsFor(['OPERATOR'])).toEqual(['weather:read'])
  })

  it('chế độ api chỉ gửi vai trò có đổi, kèm version và lý do; lỗi thì giữ nguyên phần đang tích', async () => {
    const user = userEvent.setup()
    const roles = await listRoles('demo', undefined)
    const server = roles.map((role) => ({ ...role, version: role.name === 'OPERATOR' ? 7 : 0 }))
    const fetchMock = vi.fn(async (_url: string, options?: RequestInit) =>
      options?.method === 'PUT' ? json({ code: 'VERSION_CONFLICT' }, 409) : json(server),
    )
    vi.stubGlobal('fetch', fetchMock)
    render(renderWorkspace(<RolesPage />, { mode: 'api' }))
    await user.click(await box('Điều khiển drone – Thời tiết: Xem'))
    await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }))
    await user.type(screen.getByLabelText(/Lý do thay đổi/), 'Thử')
    await user.click(screen.getByRole('button', { name: 'Lưu' }))

    expect(await screen.findByText(/người khác sửa/)).toBeTruthy()
    const put = fetchMock.mock.calls.find(([, options]) => options?.method === 'PUT')!
    expect(put[0]).toContain('/roles/permissions')
    expect(JSON.parse(String(put[1]?.body))).toEqual({
      roles: [{ role: 'OPERATOR', permissions: ['operating-config:read'], version: 7 }],
      reason: 'Thử',
    })
    expect((await box('Điều khiển drone – Thời tiết: Xem')).checked).toBe(false)
  })
})

it('nhật ký chỉ hiện quyền được thêm và quyền bị bớt', () => {
  expect(
    recordChanges({
      before: { permissions: ['drone:read', 'weather:read'] },
      after: { permissions: ['battery:read', 'drone:read'] },
    }),
  ).toEqual([{ key: 'permissions', before: ['weather:read'], after: ['battery:read'] }])
  expect(auditValueLabels['battery:read']).toBe('Pin: Xem')
})
