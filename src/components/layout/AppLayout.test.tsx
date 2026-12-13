import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { allPermissions } from '@/auth/model'
import AppLayout from './AppLayout'
import { installMatchMedia, renderWorkspace, setDesktop } from '@/test/dom'

// gsap drives the page transition off a real layout, which jsdom has none of.
vi.mock('@/motion/PageTransition', () => ({
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}))

// The drawer carries aria-hidden while closed, which keeps it out of the
// accessibility tree, so it is queried by id rather than by role.
const drawer = () => document.getElementById('workspace-navigation') as HTMLElement
const isClosed = () => drawer().className.includes('-translate-x-full')
const overlay = () => screen.queryByRole('button', { name: 'Đóng menu' })

describe('AppLayout drawer', () => {
  beforeEach(() => installMatchMedia(false))

  it('starts closed and inert on mobile', () => {
    render(renderWorkspace(<AppLayout portal="admin" />))

    expect(isClosed()).toBe(true)
    expect(drawer().hasAttribute('inert')).toBe(true)
    expect(drawer().getAttribute('aria-hidden')).toBe('true')
    expect(drawer().getAttribute('role')).toBe('dialog')
  })

  it('opens from the header button and locks background scrolling', async () => {
    render(renderWorkspace(<AppLayout portal="admin" />))

    await userEvent.click(screen.getByRole('button', { name: 'Mở menu' }))

    expect(isClosed()).toBe(false)
    expect(drawer().hasAttribute('inert')).toBe(false)
    expect(drawer().getAttribute('aria-modal')).toBe('true')
    expect(document.body.style.overflow).toBe('hidden')
  })

  it('closes on Escape, restores scrolling and returns focus to the opener', async () => {
    render(renderWorkspace(<AppLayout portal="admin" />))
    const opener = screen.getByRole('button', { name: 'Mở menu' })
    await userEvent.click(opener)

    await userEvent.keyboard('{Escape}')

    expect(isClosed()).toBe(true)
    expect(document.body.style.overflow).toBe('')
    expect(document.activeElement).toBe(opener)
  })

  it('closes when the overlay is clicked', async () => {
    render(renderWorkspace(<AppLayout portal="admin" />))
    await userEvent.click(screen.getByRole('button', { name: 'Mở menu' }))

    await userEvent.click(overlay() as HTMLElement)

    expect(isClosed()).toBe(true)
    expect(document.body.style.overflow).toBe('')
  })

  /**
   * Regression guard: the reset used to run as setMenuOpen() inside an effect,
   * which cascaded an extra render on every breakpoint change. It now happens
   * during render, and the drawer must still be closed after going back down to
   * mobile rather than reappearing.
   */
  it('drops the open drawer when the viewport grows to desktop', async () => {
    render(renderWorkspace(<AppLayout portal="admin" />))
    await userEvent.click(screen.getByRole('button', { name: 'Mở menu' }))
    expect(document.body.style.overflow).toBe('hidden')

    setDesktop(true)

    expect(drawer().getAttribute('role')).toBe('complementary')
    expect(drawer().getAttribute('aria-modal')).toBeNull()
    expect(drawer().hasAttribute('inert')).toBe(false)
    expect(document.body.style.overflow).toBe('')
    expect(overlay()).toBeNull()

    setDesktop(false)

    expect(isClosed()).toBe(true)
    expect(overlay()).toBeNull()
  })
})

describe('AppLayout menu theo quyền phiên', () => {
  beforeEach(() => installMatchMedia(true))

  it('ẩn mục cần drone:read khi phiên mang vai trò TECHNICIAN nhưng quyền từ BE rỗng', () => {
    render(
      renderWorkspace(<AppLayout portal="staff" />, {
        portal: 'staff',
        route: '/staff',
        mode: 'api',
        user: { roles: ['TECHNICIAN'] },
        permissions: [],
      }),
    )

    const nav = screen.getByRole('navigation')
    expect(within(nav).queryByRole('link', { name: 'Danh sách drone' })).toBeNull()
    expect(within(nav).queryByRole('link', { name: 'UAV Profile' })).toBeNull()
    expect(within(nav).queryByRole('button', { name: 'Đội drone' })).toBeNull()
    expect(within(nav).queryByRole('link', { name: 'Khu vực canh tác' })).toBeNull()
    expect(within(nav).getByRole('link', { name: 'Tổng quan' })).toBeTruthy()
    // Chủ ý theo quyết định của dev lead ngày 2026-12-13: các mục staff Pin, Nhiệm vụ,
    // Lập kế hoạch, Quản lý phiếu, Dữ liệu môi trường, Báo cáo hiện chỉ lọc theo role
    // vì BE chưa có permission tương ứng; khi BE bổ sung permission thì đổi test này.
    expect(within(nav).getByRole('link', { name: 'Pin' })).toBeTruthy()
  })

  it('hiện mục Đội drone và Danh sách drone khi phiên có quyền drone:read', () => {
    render(
      renderWorkspace(<AppLayout portal="staff" />, {
        portal: 'staff',
        route: '/staff',
        mode: 'api',
        user: { roles: ['OPERATOR'] },
        permissions: ['drone:read'],
      }),
    )

    const nav = screen.getByRole('navigation')
    expect(within(nav).getByRole('button', { name: 'Đội drone' })).toBeTruthy()
    expect(within(nav).getByRole('link', { name: 'Danh sách drone' }).getAttribute('href')).toBe('/staff/drones')
    expect(within(nav).queryByRole('link', { name: 'UAV Profile' })).toBeNull()
    expect(within(nav).queryByRole('link', { name: 'Khu vực canh tác' })).toBeNull()
  })

  // Chủ ý theo quyết định của dev lead ngày 2026-12-13: cổng Admin chặn theo role ADMIN ở
  // RequirePortal; menu và route Admin không gắn `permission` ở FE vì BE đã kiểm tra quyền
  // trên API, nên test này không có nhánh permissions rỗng.
  it('hiện các mục Tài khoản, Vai trò và Nhật ký cho phiên admin đủ quyền', () => {
    render(
      renderWorkspace(<AppLayout portal="admin" />, {
        portal: 'admin',
        route: '/admin',
        mode: 'api',
        user: { roles: ['ADMIN'] },
        permissions: [...allPermissions],
      }),
    )

    const nav = screen.getByRole('navigation')
    expect(within(nav).getByRole('button', { name: 'Người dùng' })).toBeTruthy()
    expect(within(nav).getByRole('link', { name: 'Tài khoản' }).getAttribute('href')).toBe('/admin/tai-khoan')
    expect(within(nav).getByRole('link', { name: 'Vai trò và quyền' }).getAttribute('href')).toBe('/admin/vai-tro')
    expect(within(nav).getByRole('link', { name: 'Nhật ký thao tác' }).getAttribute('href')).toBe('/admin/nhat-ky')
  })

  it('ẩn toàn bộ mục cần quyền hoặc vai trò khi chưa đăng nhập', () => {
    render(
      renderWorkspace(<AppLayout portal="staff" />, {
        portal: 'staff',
        route: '/staff',
        session: null,
      }),
    )

    const nav = screen.getByRole('navigation')
    expect(within(nav).getByRole('link', { name: 'Tổng quan' })).toBeTruthy()
    expect(within(nav).getByRole('link', { name: 'Hồ sơ của tôi' })).toBeTruthy()
    expect(within(nav).queryByRole('button', { name: 'Đội drone' })).toBeNull()
    expect(within(nav).queryByRole('link', { name: 'Danh sách drone' })).toBeNull()
    expect(within(nav).queryByRole('link', { name: 'Khu vực canh tác' })).toBeNull()
    expect(within(nav).queryByRole('link', { name: 'Pin' })).toBeNull()
  })
})
