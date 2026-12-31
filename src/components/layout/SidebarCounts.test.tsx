import type { ReactNode } from 'react'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useRoutes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { demoAccounts } from '@/auth/demoAccounts'
import type { AppRole, Portal } from '@/auth/model'
import { resetDemoStore } from '@/portals/admin/accountsApi'
import { adminAttention, adminCounts } from '@/portals/admin/adminAttention'
import { resetPreviewStore } from '@/portals/admin/adminPreview'
import { adminRoute } from '@/portals/admin/routes'
import { customerRoute } from '@/portals/customer/routes'
import { staffRoute } from '@/portals/staff/routes'
import { FleetProvider } from '@/store/FleetProvider'
import { installLocalStorage, installMatchMedia, renderWorkspace } from '@/test/dom'

vi.mock('@/motion/PageTransition', () => ({
  default: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}))

const Router = () => useRoutes([adminRoute, staffRoute, customerRoute])
const open = (portal: Portal, role: AppRole, route = `/${portal}`) =>
  render(
    renderWorkspace(
      <FleetProvider>
        <Router />
      </FleetProvider>,
      { portal, route, user: demoAccounts.find((item) => item.roles.includes(role))! },
    ),
  )
const sidebar = () => within(document.getElementById('workspace-navigation') as HTMLElement)
const countOf = (name: string) =>
  Number(sidebar().getByRole('link', { name }).getAttribute('aria-description')?.split(' ')[0] ?? 0)
const metric = (name: RegExp) =>
  Number(
    within(screen.getByRole('region', { name: 'Số liệu nhanh' }))
      .getByText(name)
      .parentElement!.textContent!.match(/\d+$/)![0],
  )

describe('số việc trên thanh bên', () => {
  beforeEach(() => {
    installLocalStorage()
    installMatchMedia(true)
    resetDemoStore()
    resetPreviewStore()
  })
  afterEach(cleanup)

  it.each<[Portal, AppRole, RegExp, string[]]>([
    ['customer', 'CUSTOMER', /^Cần bạn xử lý/, ['Phiếu nhiệm vụ', 'Phiếu cánh đồng']],
    ['staff', 'MANAGER', /^Cần tôi xử lý/, ['Phiếu nhiệm vụ', 'Phiếu cánh đồng']],
    ['staff', 'OPERATOR', /^Cần tôi làm/, ['Chuyến bay của tôi']],
    ['staff', 'EXPERT', /^Phiếu chờ ý kiến/, ['Phiếu được giao']],
  ])('%s · %s: khớp với số ở Tổng quan', (portal, role, label, menus) => {
    open(portal, role)
    const total = menus.reduce((sum, name) => sum + countOf(name), 0)
    expect(total).toBeGreaterThan(0)
    expect(total).toBe(metric(label))
    // Mục không có việc thì không hiện số.
    expect(countOf('Tổng quan')).toBe(0)
  })

  it('Kỹ thuật viên: bảo trì, drone và pin cộng lại bằng số việc ở Tổng quan', () => {
    open('staff', 'TECHNICIAN')
    const total = ['Danh sách drone', 'Bảo trì', 'Pin'].reduce((sum, name) => sum + countOf(name), 0)
    expect(total).toBeGreaterThan(0)
    expect(screen.getByText(`Có ${total} việc cần bạn xử lý.`)).toBeTruthy()
  })

  it('Expert: rà soát override đếm trường hợp chưa rà soát và đề xuất chưa trả lời', () => {
    open('staff', 'EXPERT')
    expect(countOf('Rà soát override')).toBe(metric(/^Chưa rà soát/) + metric(/^Đề xuất chưa trả lời/))
  })

  it('Admin: lấy từ mục Cần chú ý, đứng ở trang khác vẫn thấy', async () => {
    open('admin', 'ADMIN', '/admin/vai-tro')
    await waitFor(() => expect(countOf('Tài khoản')).toBe(1))
    expect(countOf('Thiết lập vận hành')).toBe(1)
    expect(countOf('Vai trò và quyền')).toBe(0)
  })

  it('Admin: tài khoản bị khóa và model chờ Expert chỉ để biết, không tính là việc', () => {
    const items = adminAttention(
      { activeAdmins: 2, pendingActivation: 3, disabled: 4 },
      { missionTypes: 3, activeConfig: 1, waitingReview: 2 },
    )
    expect(items).toHaveLength(3)
    expect(adminCounts(items)).toEqual({ '/admin/tai-khoan': 1 })
  })

  it('đóng nhóm hoặc thu gọn thanh bên thì số dồn lên nhóm', async () => {
    open('staff', 'MANAGER')
    const total = countOf('Phiếu nhiệm vụ') + countOf('Phiếu cánh đồng')
    const text = `${total} việc cần xử lý`
    const group = sidebar().getByRole('button', { name: 'Phiếu' })
    expect(group.getAttribute('aria-description')).toBeNull()
    await userEvent.click(group)
    expect(group.getAttribute('aria-description')).toBe(text)
    await userEvent.click(screen.getByRole('button', { name: 'Thu gọn thanh bên' }))
    expect(sidebar().getByRole('button', { name: 'Mở nhóm Phiếu' }).getAttribute('aria-description')).toBe(text)
  })
})
