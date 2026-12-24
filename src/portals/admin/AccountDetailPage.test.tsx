import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext, type AuthStore } from '@/auth/authContext'
import type { AuthSession } from '@/auth/model'
import { FleetContext, type FleetStore } from '@/store/fleetContext'
import { installMatchMedia, makeUser, renderWorkspace } from '@/test/dom'
import { resetDemoStore } from './accountsApi'
import AccountDetailPage from './AccountDetailPage'
import AccountsPage from './AccountsPage'

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

const openDetail = (id: string) =>
  render(
    renderWorkspace(
      <Routes>
        <Route path="/admin/tai-khoan" element={<AccountsPage />} />
        <Route path="/admin/tai-khoan/:id" element={<AccountDetailPage />} />
      </Routes>,
      { route: `/admin/tai-khoan/${id}` },
    ),
  )

const openApiDetail = (id: string, expire = vi.fn()) => {
  const admin = makeUser({ id: 'admin-api', email: 'admin@5bros.vn', roles: ['ADMIN'] })
  const session: AuthSession = {
    accessToken: 'tok-admin',
    expiresAt: '2099-01-01T00:00:00.000Z',
    user: admin,
    permissions: ['user:read'],
    portal: 'admin',
    mode: 'api',
  }
  const auth: AuthStore = {
    portal: 'admin',
    session,
    loading: false,
    notice: '',
    login: async () => session,
    logout: async () => {},
    expire,
    updateUser: () => {},
    can: () => true,
  }
  const fleet = { toast: null } as unknown as FleetStore
  return {
    expire,
    ...render(
      <MemoryRouter initialEntries={[`/admin/tai-khoan/${id}`]}>
        <AuthContext.Provider value={auth}>
          <FleetContext.Provider value={fleet}>
            <Routes>
              <Route path="/admin/tai-khoan/:id" element={<AccountDetailPage />} />
            </Routes>
          </FleetContext.Provider>
        </AuthContext.Provider>
      </MemoryRouter>,
    ),
  }
}

describe('AccountDetailPage', () => {
  beforeEach(() => {
    installMatchMedia(true)
    resetDemoStore()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('hiện thông tin, quyền theo vai trò và cổng được vào của nhân viên', async () => {
    openDetail('demo-technician')
    expect(await screen.findByRole('heading', { name: 'Võ Minh Thành' })).toBeTruthy()
    expect(screen.getByText('technician@5bros.demo', { selector: 'p' })).toBeTruthy()
    expect(screen.getByText('demo-technician')).toBeTruthy()
    expect(screen.getByText('11 quyền')).toBeTruthy()
    const portals = screen.getByRole('heading', { name: 'Cổng được vào' }).closest('section') as HTMLElement
    const staff = within(portals).getByText('Cổng nhân viên').closest('li') as HTMLElement
    expect(within(staff).getByText('Được vào')).toBeTruthy()
    const admin = within(portals).getByText('Cổng quản trị').closest('li') as HTMLElement
    expect(within(admin).getByText('Không')).toBeTruthy()
  })

  it('khách hàng có hồ sơ khách và nút link thay cho nút mật khẩu', async () => {
    openDetail('demo-customer')
    expect(await screen.findByRole('heading', { name: 'Hồ sơ khách hàng' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Mật khẩu' })).toBeNull()
    expect(screen.getByRole('button', { name: /Link/ })).toBeTruthy()
    expect(screen.getByText(/Khách hàng không có quyền nội bộ/)).toBeTruthy()
  })

  it('khóa tài khoản ngay trên màn chi tiết', async () => {
    const user = userEvent.setup()
    openDetail('demo-operator')
    await screen.findByRole('heading', { name: 'Phạm Quốc Huy' })
    await user.click(screen.getByRole('button', { name: 'Khóa' }))
    const dialog = within(screen.getByRole('dialog'))
    await user.type(dialog.getByLabelText('Lý do khóa'), 'Nghỉ việc')
    await user.click(dialog.getByRole('button', { name: 'Khóa tài khoản' }))
    expect(await screen.findByText('Đã khóa operator@5bros.demo.')).toBeTruthy()
    expect(await screen.findByRole('button', { name: 'Mở khóa' })).toBeTruthy()
    expect(screen.getByText('Tài khoản đang khóa nên không vào được cổng nào.')).toBeTruthy()
  })

  it('báo không tìm thấy khi mã tài khoản sai', async () => {
    openDetail('khong-co')
    expect(await screen.findByText('Không tìm thấy tài khoản')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Quay lại trang trước' })).toBeTruthy()
  })

  it('từ danh sách bấm Xem để mở chi tiết', async () => {
    const user = userEvent.setup()
    render(
      renderWorkspace(
        <Routes>
          <Route path="/admin/tai-khoan" element={<AccountsPage />} />
          <Route path="/admin/tai-khoan/:id" element={<AccountDetailPage />} />
        </Routes>,
        { route: '/admin/tai-khoan' },
      ),
    )
    const row = (await screen.findByText('expert@5bros.demo')).closest('tr') as HTMLElement
    await user.click(within(row).getByRole('button', { name: 'Xem' }))
    expect(await screen.findByRole('heading', { name: 'Lê Hoàng Anh' })).toBeTruthy()
  })

  it('chế độ api hiển thị đúng danh sách quyền theo phản hồi của /roles', async () => {
    const technician = makeUser({
      id: 'u-tech',
      email: 'tech@5bros.vn',
      fullName: 'Kỹ thuật viên API',
      roles: ['TECHNICIAN'],
    })
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.endsWith('/users/u-tech')) return jsonResponse(technician)
      if (url.endsWith('/roles')) {
        return jsonResponse([
          { name: 'ADMIN', label: 'Quản trị hệ thống', permissions: ['user:read'] },
          { name: 'TECHNICIAN', label: 'Kỹ thuật viên bảo trì', permissions: ['area:read', 'drone:update'] },
        ])
      }
      if (url.includes('/audit-events')) return jsonResponse({ items: [], totalElements: 0, totalPages: 0 })
      return jsonResponse({}, 404)
    })
    vi.stubGlobal('fetch', fetchMock)

    openApiDetail('u-tech')
    expect(await screen.findByRole('heading', { name: 'Kỹ thuật viên API' })).toBeTruthy()

    const panel = screen.getByRole('heading', { name: 'Quyền theo vai trò' }).closest('section') as HTMLElement
    expect(await within(panel).findByText('2 quyền')).toBeTruthy()
    expect(within(panel).getByText('Khu vực canh tác')).toBeTruthy()
    expect(within(panel).getByText('Xem')).toBeTruthy()
    expect(within(panel).getByText('Drone')).toBeTruthy()
    expect(within(panel).getByText('Sửa')).toBeTruthy()
    // Không lấy theo bảng demo (TECHNICIAN ở demo có UAV Profile và Tạo mới).
    expect(within(panel).queryByText('UAV Profile')).toBeNull()
    expect(within(panel).queryByText('Tạo mới')).toBeNull()
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringMatching(/\/roles$/),
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: 'Bearer tok-admin' }),
      }),
    )
  })

  it('chế độ api hiện trạng thái đang tải rồi cập nhật khi /roles trả kết quả', async () => {
    const technician = makeUser({
      id: 'u-tech',
      email: 'tech@5bros.vn',
      fullName: 'Đang tải quyền',
      roles: ['TECHNICIAN'],
    })
    let resolveRoles!: (response: Response) => void
    const rolesPending = new Promise<Response>((resolve) => {
      resolveRoles = resolve
    })
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.endsWith('/users/u-tech')) return jsonResponse(technician)
      if (url.endsWith('/roles')) return rolesPending
      if (url.includes('/audit-events')) return jsonResponse({ items: [], totalElements: 0, totalPages: 0 })
      return jsonResponse({}, 404)
    })
    vi.stubGlobal('fetch', fetchMock)

    openApiDetail('u-tech')
    expect(await screen.findByRole('heading', { name: 'Đang tải quyền' })).toBeTruthy()
    const panel = screen.getByRole('heading', { name: 'Quyền theo vai trò' }).closest('section') as HTMLElement
    expect(within(panel).getByRole('status').textContent).toContain('Đang tải quyền theo vai trò')

    resolveRoles(jsonResponse([{ name: 'TECHNICIAN', label: 'Kỹ thuật viên bảo trì', permissions: ['drone:read'] }]))
    expect(await within(panel).findByText('1 quyền')).toBeTruthy()
    expect(within(panel).getByText('Drone')).toBeTruthy()
  })

  it('chế độ api hiện thông báo lỗi trong khung quyền khi /roles thất bại', async () => {
    const technician = makeUser({
      id: 'u-tech',
      email: 'tech@5bros.vn',
      fullName: 'Lỗi tải quyền',
      roles: ['TECHNICIAN'],
    })
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.endsWith('/users/u-tech')) return jsonResponse(technician)
      if (url.endsWith('/roles')) return jsonResponse({ detail: 'Không thể tải bảng quyền từ máy chủ.' }, 500)
      if (url.includes('/audit-events')) return jsonResponse({ items: [], totalElements: 0, totalPages: 0 })
      return jsonResponse({}, 404)
    })
    vi.stubGlobal('fetch', fetchMock)

    openApiDetail('u-tech')
    expect(await screen.findByRole('heading', { name: 'Lỗi tải quyền' })).toBeTruthy()
    const panel = screen.getByRole('heading', { name: 'Quyền theo vai trò' }).closest('section') as HTMLElement
    expect(await within(panel).findByText('Không thể tải bảng quyền từ máy chủ.')).toBeTruthy()
    expect(within(panel).queryByText('0 quyền')).toBeNull()
  })

  it('chế độ api gọi expire() khi /roles trả 401', async () => {
    const technician = makeUser({
      id: 'u-tech',
      email: 'tech@5bros.vn',
      fullName: 'Hết phiên quyền',
      roles: ['TECHNICIAN'],
    })
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.endsWith('/users/u-tech')) return jsonResponse(technician)
      if (url.endsWith('/roles')) return jsonResponse({}, 401)
      if (url.includes('/audit-events')) return jsonResponse({ items: [], totalElements: 0, totalPages: 0 })
      return jsonResponse({}, 404)
    })
    vi.stubGlobal('fetch', fetchMock)

    const { expire } = openApiDetail('u-tech')
    await waitFor(() => expect(expire).toHaveBeenCalled())
  })
})
