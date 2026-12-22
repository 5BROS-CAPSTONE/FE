import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { navigationFor, flattenNavigation } from '@/app/navigation'
import AuditLogPage from '@/portals/admin/AuditLogPage'
import { makeSession, renderWorkspace } from '@/test/dom'

const event = {
  id: 'e1',
  actorId: 'u-tech',
  actorEmail: 'tech@5bros.vn',
  actorName: 'Võ Minh Thành',
  actorRoles: ['TECHNICIAN'],
  entityType: 'DRONE',
  entityKey: 'd1',
  actionCode: 'UPDATE',
  before: null,
  after: null,
  reason: null,
  occurredAt: '2026-12-12T03:00:00Z',
}

describe('Nhật ký nghiệp vụ của Manager', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ items: [event], totalElements: 1, totalPages: 1 }))),
    )
  })
  afterEach(() => vi.unstubAllGlobals())

  it('chỉ lọc được loại nghiệp vụ và không dẫn sang trang tài khoản của Admin', async () => {
    render(
      renderWorkspace(<AuditLogPage />, {
        portal: 'staff',
        user: { roles: ['MANAGER'] },
        permissions: ['audit:read-operations'],
        mode: 'api',
      }),
    )
    expect(await screen.findByText('Võ Minh Thành')).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Võ Minh Thành' })).toBeNull()
    expect(screen.getByRole('heading', { name: 'Nhật ký nghiệp vụ' })).toBeTruthy()
    const types = within(screen.getByRole('combobox', { name: 'Lọc loại đối tượng' }))
    expect(types.getByRole('option', { name: 'Drone' })).toBeTruthy()
    expect(types.queryByRole('option', { name: 'Tài khoản' })).toBeNull()
    const actions = within(screen.getByRole('combobox', { name: 'Lọc hành động' }))
    expect(actions.getByRole('option', { name: 'Thay ranh giới' })).toBeTruthy()
    expect(actions.queryByRole('option', { name: 'Đăng nhập' })).toBeNull()
  })

  it('hiện vai trò lúc thao tác và lọc theo vai trò đó', async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            items: [
              { ...event, actorRole: 'MANAGER' },
              { ...event, id: 'e0', actorRole: null },
            ],
            totalElements: 2,
            totalPages: 1,
          }),
        ),
    )
    vi.stubGlobal('fetch', fetchMock)
    render(
      renderWorkspace(<AuditLogPage />, {
        portal: 'staff',
        user: { roles: ['MANAGER'] },
        permissions: ['audit:read-operations'],
        mode: 'api',
      }),
    )
    const table = within(await screen.findByRole('table'))
    expect(table.getByText('Quản lý vận hành')).toBeTruthy()
    expect(table.getByText('Kỹ thuật viên bảo trì (vai trò hiện tại)')).toBeTruthy()
    fireEvent.change(screen.getByRole('combobox', { name: 'Lọc vai trò' }), { target: { value: 'OPERATOR' } })
    await waitFor(() =>
      expect(String((fetchMock.mock.lastCall as unknown[] | undefined)?.[0])).toContain('actorRole=OPERATOR'),
    )
  })

  it('menu chỉ hiện với người có quyền audit:read-operations', () => {
    const paths = (permissions: Parameters<typeof makeSession>[1]) =>
      flattenNavigation(navigationFor('staff', makeSession('staff', permissions))).map((item) => item.to)
    expect(paths({ user: { roles: ['MANAGER'] } })).toContain('/staff/nhat-ky')
    expect(paths({ user: { roles: ['TECHNICIAN'] } })).not.toContain('/staff/nhat-ky')
  })
})
