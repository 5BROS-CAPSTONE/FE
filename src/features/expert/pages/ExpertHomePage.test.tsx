import type { ReactNode } from 'react'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useRoutes } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { demoAccounts } from '@/auth/demoAccounts'
import { staffRoute } from '@/portals/staff/routes'
import { FleetProvider } from '@/store/FleetProvider'
import { installLocalStorage, installMatchMedia, renderWorkspace } from '@/test/dom'

vi.mock('@/motion/PageTransition', () => ({
  default: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}))

const Router = () => useRoutes([staffRoute])

beforeEach(() => {
  installMatchMedia(true)
  installLocalStorage()
  render(
    renderWorkspace(
      <FleetProvider>
        <Router />
      </FleetProvider>,
      { portal: 'staff', route: '/staff', user: demoAccounts.find((item) => item.roles.includes('EXPERT'))! },
    ),
  )
})
afterEach(cleanup)

const total = (name: string) =>
  within(screen.getByRole('list', { name }))
    .getAllByRole('listitem')
    .reduce((sum, item) => sum + Number(item.querySelector('strong')!.textContent), 0)

it('đổi khoảng thời gian thì mọi biểu đồ đổi theo và cùng một tổng', async () => {
  const user = userEvent.setup()
  const before = total('Tỉ lệ kết quả')
  expect(before).toBeGreaterThan(0)
  expect(total('Kết quả theo nhóm')).toBe(before)
  await user.click(screen.getByRole('radio', { name: '12 tuần' }))
  expect(total('Tỉ lệ kết quả')).toBeGreaterThan(before)
  expect(total('Kết quả theo nhóm')).toBe(total('Tỉ lệ kết quả'))
  await user.click(screen.getByRole('radio', { name: 'Dòng drone' }))
  expect(screen.getByRole('list', { name: 'Kết quả theo nhóm' }).textContent).toContain('Agras T25')
  expect(total('Kết quả theo nhóm')).toBe(total('Tỉ lệ kết quả'))
})

it('ghi rõ là số liệu mẫu, biểu đồ tuần xem được bằng bàn phím', () => {
  expect(document.body.textContent).toContain('Chưa phải kết quả của DSS thật')
  const chart = screen.getByRole('group', { name: /^Kết quả theo tuần/ })
  fireEvent.keyDown(chart, { key: 'ArrowLeft' })
  expect(within(chart).getByRole('status').textContent).toMatch(/đến .*có thể bay.*không bay/)
})
