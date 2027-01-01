import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flattenNavigation, navigationFor } from '@/app/navigation'
import { makeSession, renderWorkspace } from '@/test/dom'
import AuditLogPage from './AuditLogPage'
import type { AuditRecord } from './auditApi'

const id = (digit: string) =>
  `${digit.repeat(8)}-${digit.repeat(4)}-4${digit.repeat(3)}-8${digit.repeat(3)}-${digit.repeat(12)}`
const adminId = id('1')
const operatorId = id('2')
const ticketId = id('3')
const droneId = id('4')

const record = (patch: Partial<AuditRecord>): AuditRecord => ({
  id: crypto.randomUUID(),
  actorId: adminId,
  actorEmail: 'admin@5bros.vn',
  actorName: 'Trần Quản Trị',
  actorRole: 'ADMIN',
  actorRoles: ['ADMIN'],
  ticketId: null,
  entityType: 'USER_ACCOUNT',
  entityKey: adminId,
  actionCode: 'LOGIN',
  before: null,
  after: null,
  reason: null,
  occurredAt: new Date().toISOString(),
  ...patch,
})
const nobody = { actorId: null, actorEmail: null, actorName: null, actorRole: null, actorRoles: [] }

let items: AuditRecord[]
let others: AuditRecord[]
let accountsFail: boolean
const paged = (content: unknown[]) =>
  Response.json({ items: content, totalElements: content.length, totalPages: content.length ? 1 : 0 })
const server = vi.fn(async (input: string) => {
  const url = decodeURIComponent(String(input))
  if (url.includes('/users'))
    return accountsFail
      ? new Response(null, { status: 500 })
      : paged([
          { id: operatorId, email: 'bay@5bros.vn', fullName: 'Võ Phi Công', roles: ['OPERATOR'], status: 'ACTIVE' },
        ])
  const key = /entityKey=([^&]+)/.exec(url)?.[1]
  return paged(key ? others.filter((item) => item.entityKey === key) : items)
})
const logUrls = () =>
  server.mock.calls
    .map(([url]) => decodeURIComponent(String(url)))
    .filter((url) => url.includes('/audit-events') && !url.includes('entityKey='))
const lastUrl = () => logUrls().at(-1) ?? ''

const open = async (permissions: ('audit:read' | 'user:read')[] = ['audit:read', 'user:read']) => {
  render(
    renderWorkspace(<AuditLogPage />, {
      portal: 'admin',
      user: { roles: ['ADMIN'] },
      permissions,
      mode: 'api',
    }),
  )
  await screen.findByText(/trong \d+ hoạt động|Không có hoạt động$/)
  return userEvent.setup()
}

beforeEach(() => {
  items = [record({})]
  others = []
  accountsFail = false
  server.mockClear()
  window.scrollTo = vi.fn()
  vi.stubGlobal('fetch', server)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('Nhật ký hoạt động của Admin', () => {
  it('đọc được cả đăng nhập, tài khoản, phân quyền và cấu hình thành câu', async () => {
    items = [
      record({}),
      record({
        ...nobody,
        entityKey: operatorId,
        actionCode: 'LOGIN_FAILED',
        after: { email: 'bay@5bros.vn' },
        reason: 'BAD_CREDENTIALS',
      }),
      record({
        actionCode: 'LOCK',
        entityKey: operatorId,
        before: { fullName: 'Võ Phi Công', status: 'ACTIVE' },
        after: { fullName: 'Võ Phi Công', status: 'DISABLED' },
      }),
      record({
        actionCode: 'ASSIGN_ROLES',
        entityKey: operatorId,
        before: { roles: ['OPERATOR'] },
        after: { roles: ['TECHNICIAN'] },
      }),
      record({ entityType: 'ROLE', entityKey: 'EXPERT', actionCode: 'UPDATE' }),
      record({ entityType: 'SYSTEM_SETTING', entityKey: 'system', actionCode: 'UPDATE' }),
      record({ entityType: 'API', entityKey: 'GET /api/v1/users', actionCode: 'ACCESS_DENIED' }),
    ]
    const user = await open()
    for (const name of [
      /Trần Quản Trị đăng nhập/,
      /Ai đó đăng nhập thất bại bằng bay@5bros\.vn/,
      /Trần Quản Trị khóa tài khoản Võ Phi Công/,
      /Trần Quản Trị đổi quyền của vai trò Chuyên gia/,
      /Trần Quản Trị đổi cấu hình hệ thống/,
    ])
      expect(screen.getByRole('button', { name })).toBeTruthy()
    // Dòng đổi vai trò không lưu tên, phải lấy từ danh sách tài khoản.
    expect(await screen.findByRole('button', { name: /đổi vai trò của tài khoản Võ Phi Công/ })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: /bị chặn vì không có quyền/ }))
    expect(screen.getByText('GET /api/v1/users')).toBeTruthy()
    expect(document.body.textContent).not.toContain(operatorId)
  })

  it('lọc nhanh đăng nhập thất bại rồi chuyển sang tài khoản thì không còn lọc theo hành động', async () => {
    const user = await open()
    await user.click(screen.getByRole('button', { name: 'Đăng nhập thất bại' }))
    await waitFor(() => expect(lastUrl()).toContain('actionCode=LOGIN_FAILED'))
    expect(screen.getByRole('button', { name: 'Đăng nhập thất bại' }).getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByRole('button', { name: 'Tất cả' }).getAttribute('aria-pressed')).toBe('false')
    await user.click(screen.getByRole('button', { name: 'Tài khoản' }))
    await waitFor(() => expect(lastUrl()).toContain('entityType=USER_ACCOUNT'))
    expect(lastUrl()).not.toContain('actionCode')
  })

  it('bộ lọc thêm có đủ phần mà Manager không có', async () => {
    const user = await open()
    await user.click(screen.getByRole('button', { name: /Thêm bộ lọc/ }))
    const types = within(screen.getByRole('combobox', { name: 'Loại đối tượng' }))
    for (const name of ['Tài khoản', 'Cấu hình hệ thống', 'Drone'])
      expect(types.getByRole('option', { name })).toBeTruthy()
    const actions = within(screen.getByRole('combobox', { name: 'Hành động' }))
    for (const name of ['Đăng nhập', 'Khóa', 'Đổi vai trò']) expect(actions.getByRole('option', { name })).toBeTruthy()
  })

  it('tự tra tên phiếu và drone khi dòng nhật ký chỉ có mã máy, mỗi mã hỏi một lần', async () => {
    items = [
      record({ entityType: 'TICKET', entityKey: ticketId, ticketId, actionCode: 'COMMENT' }),
      record({ entityType: 'DRONE', entityKey: droneId, actionCode: 'MAINTENANCE_START' }),
      record({ entityType: 'TICKET', entityKey: ticketId, ticketId, actionCode: 'CLOSE' }),
    ]
    others = [
      record({ entityType: 'TICKET', entityKey: ticketId, ticketId, actionCode: 'CREATE', after: { code: 'NV-007' } }),
      record({ entityType: 'DRONE', entityKey: droneId, actionCode: 'CREATE', after: { serial: 'DJI-9' } }),
    ]
    await open()
    expect(await screen.findByRole('button', { name: /bình luận trong phiếu NV-007/ })).toBeTruthy()
    expect(await screen.findByRole('button', { name: /DJI-9/ })).toBeTruthy()
    const asked = server.mock.calls.filter(([url]) => String(url).includes('entityKey='))
    expect(asked).toHaveLength(2)
  })

  it('mở được tài khoản bị tác động, chỉ khi được xem tài khoản', async () => {
    items = [record({ actionCode: 'RESET_PASSWORD', entityKey: operatorId })]
    let user = await open()
    await user.click(screen.getByRole('button', { name: /đặt lại mật khẩu/ }))
    expect(screen.getByRole('link', { name: /Mở tài khoản/ }).getAttribute('href')).toBe(
      `/admin/tai-khoan/${operatorId}`,
    )
    cleanup()
    server.mockClear()
    user = await open(['audit:read'])
    await user.click(screen.getByRole('button', { name: /đặt lại mật khẩu/ }))
    expect(screen.queryByRole('link', { name: /Mở tài khoản/ })).toBeNull()
    expect(server.mock.calls.some(([url]) => String(url).includes('/users'))).toBe(false)
  })

  it('không lấy được danh sách tài khoản thì nhật ký vẫn đọc được', async () => {
    accountsFail = true
    await open()
    expect(screen.getByRole('button', { name: /Trần Quản Trị đăng nhập/ })).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('mở sẵn đúng bộ lọc trên địa chỉ, như khi Quay lại từ trang tài khoản', async () => {
    render(
      renderWorkspace(<AuditLogPage />, {
        portal: 'admin',
        route: '/admin/nhat-ky?actionCode=LOGIN&trang=2',
        user: { roles: ['ADMIN'] },
        permissions: ['audit:read'],
        mode: 'api',
      }),
    )
    await waitFor(() => expect(lastUrl()).toMatch(/actionCode=LOGIN/))
    expect(lastUrl()).toContain('page=1')
    expect(screen.getByRole('button', { name: 'Đăng nhập' }).getAttribute('aria-pressed')).toBe('true')
  })

  it('chuyển nhóm thì hiện khung giữ chỗ, không để lại dòng của nhóm cũ', async () => {
    const user = await open()
    await user.click(screen.getByRole('button', { name: 'Tài khoản' }))
    expect(screen.getByText('Đang tải nhật ký').closest('.skeleton')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Trần Quản Trị đăng nhập/ })).toBeNull()
    expect(screen.queryByText('Không có hoạt động nào khớp')).toBeNull()
    expect(await screen.findByRole('button', { name: /Trần Quản Trị đăng nhập/ })).toBeTruthy()
    expect(document.querySelector('.skeleton')).toBeNull()
  })

  it('menu của Admin mang tên mới', () => {
    const items = flattenNavigation(navigationFor('admin', makeSession('admin', { user: { roles: ['ADMIN'] } })))
    expect(items.find((item) => item.to === '/admin/nhat-ky')?.label).toBe('Nhật ký hoạt động')
  })
})
