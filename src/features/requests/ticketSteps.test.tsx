import type { ReactNode } from 'react'
import { cleanup, render, screen, within } from '@testing-library/react'
import { useRoutes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { demoAccounts } from '@/auth/demoAccounts'
import { customerRoute } from '@/portals/customer/routes'
import { staffRoute } from '@/portals/staff/routes'
import { FleetProvider } from '@/store/FleetProvider'
import { installLocalStorage, installMatchMedia, renderWorkspace } from '@/test/dom'

vi.mock('@/motion/PageTransition', () => ({
  default: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}))

const Router = () => useRoutes([staffRoute, customerRoute])

function open(route: string) {
  cleanup()
  const role = route.startsWith('/staff') ? 'MANAGER' : 'CUSTOMER'
  const user = demoAccounts.find((item) => item.roles.includes(role))!
  const portal = role === 'MANAGER' ? 'staff' : 'customer'
  render(
    renderWorkspace(
      <FleetProvider>
        <Router />
      </FleetProvider>,
      { portal, route, user },
    ),
  )
}

beforeEach(() => {
  installMatchMedia(true)
  installLocalStorage()
})

describe('trang chi tiết phiếu', () => {
  it.each([
    '/customer/quan-ly-phieu/S8-026',
    '/customer/phieu-canh-dong/FT-2026-0121',
    '/staff/quan-ly-phieu/S8-026',
    '/staff/phieu-canh-dong/FT-2026-0121',
  ])('%s: thanh trạng thái nằm trên tên phiếu, thẻ vẫn còn', (route) => {
    open(route)
    const steps = screen.getByRole('list', { name: 'Tiến độ phiếu' })
    const title = screen.getByRole('heading', { level: 1 })
    const card = screen.getByRole('region', { name: 'Bước tiếp theo' })
    expect(steps.compareDocumentPosition(title) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(title.compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
})

describe('danh sách phiếu của Manager', () => {
  it.each([
    ['/staff/quan-ly-phieu', 'Danh sách phiếu nhiệm vụ'],
    ['/staff/phieu-canh-dong?nhom=all', 'Danh sách phiếu cánh đồng'],
  ])('%s: bỏ cột Thao tác, mỗi dòng chỉ còn một đường dẫn mở phiếu', (route, label) => {
    open(route)
    const table = within(screen.getByRole('table', { name: label }))
    expect(table.queryByRole('columnheader', { name: 'Thao tác' })).toBeNull()
    const rows = table.getAllByRole('row').slice(1)
    expect(rows.length).toBeGreaterThan(0)
    for (const row of rows) {
      const cells = within(row).getAllByRole('cell')
      expect(within(row).getAllByRole('link')).toHaveLength(1)
      expect(within(cells[0]).getByRole('link').getAttribute('href')).toMatch(
        /^\/staff\/(quan-ly-phieu|phieu-canh-dong)\//,
      )
    }
  })
})
