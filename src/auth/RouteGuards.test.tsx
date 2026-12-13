import type { ReactNode } from 'react'
import { render, screen } from '@testing-library/react'
import { Route, Routes, useLocation, useRoutes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { PortalRedirect, RequireAccess, RequirePortal } from '@/auth/RouteGuards'
import { staffRoute } from '@/portals/staff/routes'
import { FleetProvider } from '@/store/FleetProvider'
import { installMatchMedia, renderWorkspace, type RenderWorkspaceOptions } from '@/test/dom'

// GSAP cần layout thật; jsdom không có nên bỏ qua hiệu ứng chuyển trang khi dựng staffRoute thật.
vi.mock('@/motion/PageTransition', () => ({
  default: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}))

function StaffRouter() {
  return useRoutes([staffRoute])
}

function renderStaffRoute(options: RenderWorkspaceOptions) {
  return render(
    renderWorkspace(
      <FleetProvider>
        <StaffRouter />
      </FleetProvider>,
      { portal: 'staff', mode: 'api', ...options },
    ),
  )
}

function LocationProbe({ heading }: { heading: string }) {
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from ?? ''
  return (
    <main>
      <h1>{heading}</h1>
      <output aria-label="Đường dẫn hiện tại">{`${location.pathname}${location.search}${location.hash}`}</output>
      <output aria-label="Nguồn chuyển hướng">{from}</output>
    </main>
  )
}

describe('RequireAccess', () => {
  it('chặn route cần drone:read khi phiên mang role TECHNICIAN nhưng permissions BE rỗng', () => {
    render(
      renderWorkspace(
        <Routes>
          <Route element={<RequireAccess permission="drone:read" />}>
            <Route path="/staff/drones" element={<h1>Danh sách drone</h1>} />
          </Route>
        </Routes>,
        {
          portal: 'staff',
          route: '/staff/drones',
          mode: 'api',
          user: { roles: ['TECHNICIAN'] },
          permissions: [],
        },
      ),
    )

    expect(screen.getByRole('heading', { name: 'Bạn không có quyền truy cập' })).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Danh sách drone' })).toBeNull()
    expect(screen.getByRole('link', { name: 'Về không gian của tôi →' }).getAttribute('href')).toBe('/staff')
  })

  it('cho phép vào route cần drone:read khi phiên có quyền này từ BE dù role không có quyền trong bảng demo', () => {
    render(
      renderWorkspace(
        <Routes>
          <Route element={<RequireAccess permission="drone:read" />}>
            <Route path="/staff/drones" element={<h1>Danh sách drone</h1>} />
          </Route>
        </Routes>,
        {
          portal: 'staff',
          route: '/staff/drones',
          mode: 'api',
          user: { roles: ['OPERATOR'] },
          permissions: ['drone:read'],
        },
      ),
    )

    expect(screen.getByRole('heading', { name: 'Danh sách drone' })).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Bạn không có quyền truy cập' })).toBeNull()
  })

  it('chặn route ghi cần drone:update khi phiên chỉ có quyền đọc drone:read', () => {
    render(
      renderWorkspace(
        <Routes>
          <Route element={<RequireAccess permission="drone:read" />}>
            <Route path="/staff/drones" element={<h1>Danh sách drone</h1>} />
            <Route element={<RequireAccess permission="drone:update" />}>
              <Route path="/staff/drones/new" element={<h1>Thêm drone mới</h1>} />
            </Route>
          </Route>
        </Routes>,
        {
          portal: 'staff',
          route: '/staff/drones/new',
          mode: 'api',
          user: { roles: ['TECHNICIAN'] },
          permissions: ['drone:read'],
        },
      ),
    )

    expect(screen.getByRole('heading', { name: 'Bạn không có quyền truy cập' })).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Thêm drone mới' })).toBeNull()
  })

  it('chặn khi guard đòi cả permission lẫn roles nhưng phiên thiếu permission', () => {
    render(
      renderWorkspace(
        <Routes>
          <Route element={<RequireAccess permission="area:read" roles={['MANAGER']} />}>
            <Route path="/staff/khu-vuc-canh-tac" element={<h1>Khu vực canh tác</h1>} />
          </Route>
        </Routes>,
        {
          portal: 'staff',
          route: '/staff/khu-vuc-canh-tac',
          mode: 'api',
          user: { roles: ['MANAGER'] },
          permissions: [],
        },
      ),
    )

    expect(screen.getByRole('heading', { name: 'Bạn không có quyền truy cập' })).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Khu vực canh tác' })).toBeNull()
  })

  it('chặn route giới hạn roles khi tài khoản không mang vai trò được phép', () => {
    render(
      renderWorkspace(
        <Routes>
          <Route element={<RequireAccess roles={['MANAGER']} />}>
            <Route path="/staff/quan-ly-phieu" element={<h1>Quản lý phiếu</h1>} />
          </Route>
        </Routes>,
        {
          portal: 'staff',
          route: '/staff/quan-ly-phieu',
          mode: 'api',
          user: { roles: ['TECHNICIAN'] },
          permissions: ['drone:read'],
        },
      ),
    )

    expect(screen.getByRole('heading', { name: 'Bạn không có quyền truy cập' })).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Quản lý phiếu' })).toBeNull()
  })

  it('chặn route cần quyền khi chưa đăng nhập và dẫn link về trang đăng nhập', () => {
    render(
      renderWorkspace(
        <Routes>
          <Route element={<RequireAccess permission="drone:read" />}>
            <Route path="/staff/drones" element={<h1>Danh sách drone</h1>} />
          </Route>
        </Routes>,
        {
          portal: 'staff',
          route: '/staff/drones',
          session: null,
        },
      ),
    )

    expect(screen.getByRole('heading', { name: 'Bạn không có quyền truy cập' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Về không gian của tôi →' }).getAttribute('href')).toBe('/dang-nhap')
  })
})

describe('RequirePortal', () => {
  it('chuyển hướng về trang đăng nhập đúng cổng và giữ lại đường dẫn gốc khi chưa đăng nhập', () => {
    render(
      renderWorkspace(
        <Routes>
          <Route path="/staff/dang-nhap" element={<LocationProbe heading="Đăng nhập nhân viên" />} />
          <Route element={<RequirePortal portal="staff" />}>
            <Route path="/staff/drones" element={<h1>Danh sách drone</h1>} />
          </Route>
        </Routes>,
        {
          portal: 'staff',
          route: '/staff/drones?status=Available',
          session: null,
        },
      ),
    )

    expect(screen.getByRole('heading', { name: 'Đăng nhập nhân viên' })).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Danh sách drone' })).toBeNull()
    expect(screen.getByLabelText('Nguồn chuyển hướng').textContent).toBe('/staff/drones?status=Available')
  })

  it('hiện trạng thái đang kiểm tra phiên khi auth đang tải', () => {
    render(
      renderWorkspace(
        <Routes>
          <Route element={<RequirePortal portal="admin" />}>
            <Route path="/admin/tai-khoan" element={<h1>Quản lý tài khoản</h1>} />
          </Route>
        </Routes>,
        {
          portal: 'admin',
          route: '/admin/tai-khoan',
          session: null,
          loading: true,
        },
      ),
    )

    expect(screen.getByRole('status').textContent).toContain('Đang kiểm tra phiên đăng nhập')
    expect(screen.queryByRole('heading', { name: 'Quản lý tài khoản' })).toBeNull()
  })

  it('chặn khi phiên thuộc cổng hoặc vai trò khác cố vào cổng admin', () => {
    render(
      renderWorkspace(
        <Routes>
          <Route element={<RequirePortal portal="admin" />}>
            <Route path="/admin/tai-khoan" element={<h1>Quản lý tài khoản</h1>} />
          </Route>
        </Routes>,
        {
          portal: 'staff',
          route: '/admin/tai-khoan',
          user: { roles: ['TECHNICIAN'] },
          permissions: ['user:read'],
        },
      ),
    )

    expect(screen.getByRole('heading', { name: 'Bạn không có quyền truy cập' })).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Quản lý tài khoản' })).toBeNull()
  })

  it('chặn tài khoản đã bị khóa dù có vai trò ADMIN', () => {
    render(
      renderWorkspace(
        <Routes>
          <Route element={<RequirePortal portal="admin" />}>
            <Route path="/admin/tai-khoan" element={<h1>Quản lý tài khoản</h1>} />
          </Route>
        </Routes>,
        {
          portal: 'admin',
          route: '/admin/tai-khoan',
          user: { roles: ['ADMIN'], status: 'DISABLED' },
        },
      ),
    )

    expect(screen.getByRole('heading', { name: 'Bạn không có quyền truy cập' })).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Quản lý tài khoản' })).toBeNull()
  })

  it('cho phép phiên ADMIN đang hoạt động vào cổng admin', () => {
    render(
      renderWorkspace(
        <Routes>
          <Route element={<RequirePortal portal="admin" />}>
            <Route path="/admin/tai-khoan" element={<h1>Quản lý tài khoản</h1>} />
          </Route>
        </Routes>,
        {
          portal: 'admin',
          route: '/admin/tai-khoan',
          user: { roles: ['ADMIN'], status: 'ACTIVE' },
        },
      ),
    )

    expect(screen.getByRole('heading', { name: 'Quản lý tài khoản' })).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Bạn không có quyền truy cập' })).toBeNull()
  })
})

describe('PortalRedirect', () => {
  it('chuyển hướng đường dẫn cũ về trang đăng nhập khi chưa có phiên và giữ nguồn gốc', () => {
    render(
      renderWorkspace(
        <Routes>
          <Route path="/staff/dang-nhap" element={<LocationProbe heading="Đăng nhập nhân viên" />} />
          <Route path="/drones/*" element={<PortalRedirect legacy />} />
        </Routes>,
        {
          portal: 'staff',
          route: '/drones?page=2',
          session: null,
        },
      ),
    )

    expect(screen.getByRole('heading', { name: 'Đăng nhập nhân viên' })).toBeTruthy()
    expect(screen.getByLabelText('Nguồn chuyển hướng').textContent).toBe('/staff/drones?page=2')
  })

  it('chuyển hướng đường dẫn cũ sang đúng cổng của phiên đã đăng nhập', () => {
    render(
      renderWorkspace(
        <Routes>
          <Route path="/staff/drones" element={<LocationProbe heading="Trang drone nhân viên" />} />
          <Route path="/drones/*" element={<PortalRedirect legacy />} />
        </Routes>,
        {
          portal: 'staff',
          route: '/drones?page=2#top',
          user: { roles: ['TECHNICIAN'] },
          permissions: ['drone:read'],
        },
      ),
    )

    expect(screen.getByRole('heading', { name: 'Trang drone nhân viên' })).toBeTruthy()
    expect(screen.getByLabelText('Đường dẫn hiện tại').textContent).toBe('/staff/drones?page=2#top')
  })
})

describe('staffRoute với RequireAccess thật', () => {
  beforeEach(() => installMatchMedia(true))

  it('chặn /staff/drones khi phiên mang role TECHNICIAN nhưng permissions BE rỗng', () => {
    renderStaffRoute({
      route: '/staff/drones',
      user: { roles: ['TECHNICIAN'] },
      permissions: [],
    })

    expect(screen.getByRole('heading', { name: 'Bạn không có quyền truy cập' })).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Danh sách drone' })).toBeNull()
  })

  it('cho phép vào /staff/drones khi phiên có quyền drone:read từ BE', () => {
    renderStaffRoute({
      route: '/staff/drones',
      user: { roles: ['OPERATOR'] },
      permissions: ['drone:read'],
    })

    expect(screen.getByRole('heading', { name: 'Danh sách drone' })).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Bạn không có quyền truy cập' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Thêm drone' })).toBeNull()
  })

  it('chặn /staff/drones/new khi phiên chỉ có drone:read mà thiếu drone:update', () => {
    renderStaffRoute({
      route: '/staff/drones/new',
      user: { roles: ['TECHNICIAN'] },
      permissions: ['drone:read'],
    })

    expect(screen.getByRole('heading', { name: 'Bạn không có quyền truy cập' })).toBeTruthy()
  })

  it('chặn /staff/uav-profiles khi phiên thiếu quyền uav-profile:read', () => {
    renderStaffRoute({
      route: '/staff/uav-profiles',
      user: { roles: ['TECHNICIAN'] },
      permissions: ['drone:read'],
    })

    expect(screen.getByRole('heading', { name: 'Bạn không có quyền truy cập' })).toBeTruthy()
  })

  it('chặn /staff/khu-vuc-canh-tac khi phiên MANAGER nhưng thiếu quyền area:read', () => {
    renderStaffRoute({
      route: '/staff/khu-vuc-canh-tac',
      user: { roles: ['MANAGER'] },
      permissions: [],
    })

    expect(screen.getByRole('heading', { name: 'Bạn không có quyền truy cập' })).toBeTruthy()
  })

  it('chặn /staff/quan-ly-phieu khi phiên không mang vai trò MANAGER', () => {
    renderStaffRoute({
      route: '/staff/quan-ly-phieu',
      user: { roles: ['TECHNICIAN'] },
      permissions: ['drone:read', 'area:read'],
    })

    expect(screen.getByRole('heading', { name: 'Bạn không có quyền truy cập' })).toBeTruthy()
  })
})
