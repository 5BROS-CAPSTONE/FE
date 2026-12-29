import type { ReactNode } from 'react'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useRoutes } from 'react-router-dom'
import { beforeEach, expect, it, vi } from 'vitest'
import { demoAccounts } from '@/auth/demoAccounts'
import { staffRoute } from '@/portals/staff/routes'
import { vnDate } from '@/features/requests/dates'
import { seedRequests } from '@/mocks/requests'
import { FleetProvider } from '@/store/FleetProvider'
import { installLocalStorage, installMatchMedia, renderWorkspace } from '@/test/dom'

vi.mock('@/motion/PageTransition', () => ({
  default: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}))

const Router = () => useRoutes([staffRoute])
const open = (route: string) =>
  render(
    renderWorkspace(
      <FleetProvider>
        <Router />
      </FleetProvider>,
      { portal: 'staff', route, user: demoAccounts.find((item) => item.roles.includes('MANAGER'))! },
    ),
  )
const chips = () => within(screen.getByRole('group', { name: 'Lọc theo tình trạng' })).getAllByRole('button')
const cards = () => within(screen.getByRole('region', { name: 'Lọc theo chặng xử lý' })).getAllByRole('button')
const chip = (name: string) => chips().find((item) => item.textContent?.startsWith(name))!
const card = (name: string) => cards().find((item) => item.textContent?.startsWith(name))!
const pressed = (items: HTMLElement[]) =>
  items.filter((item) => item.getAttribute('aria-pressed') === 'true').map((item) => item.textContent)
const count = (item: HTMLElement) => Number(/\d+$/.exec(item.textContent ?? '')?.[0])
/** Số phiếu đang hiện, lấy ở chân bảng để không phụ thuộc số dòng mỗi trang. */
const total = () =>
  screen.queryByRole('table') ? Number(/trong tổng số (\d+)/.exec(document.body.textContent ?? '')?.[1]) : 0

beforeEach(() => {
  installMatchMedia(true)
  installLocalStorage()
})

it('phiếu nhiệm vụ mở sẵn "Cần tôi xử lý" và chỉ có 3 nút lọc', async () => {
  open('/staff/quan-ly-phieu')
  expect(chips().map((item) => item.textContent?.replace(/\s*\d+$/, ''))).toEqual([
    'Cần tôi xử lý',
    'Đã kết thúc',
    'Tất cả',
  ])
  expect(pressed(chips())).toEqual([chip('Cần tôi xử lý').textContent])
  for (const name of ['Cần tôi xử lý', 'Đã kết thúc', 'Tất cả']) {
    await userEvent.click(chip(name))
    expect(total(), name).toBe(count(chip(name)))
  }
  expect(total()).toBeGreaterThan(0)
})

it('bấm ô số thì hiện đúng số phiếu của ô, bấm nút lọc thì bỏ ô đang chọn', async () => {
  open('/staff/quan-ly-phieu')
  for (const name of ['Cần xem xét', 'Đang xử lý', 'Chờ xác nhận kết quả', 'Tất cả phiếu']) {
    await userEvent.click(card(name))
    expect(total(), name).toBe(count(card(name)))
    expect(pressed(chips())).toEqual([chip('Tất cả').textContent])
  }
  await userEvent.click(card('Đang xử lý'))
  await userEvent.click(chip('Đã kết thúc'))
  expect(total()).toBe(count(chip('Đã kết thúc')))
  expect(pressed(cards())).toEqual([card('Tất cả phiếu').textContent])
})

it('cột Ngày gửi nằm giữa Người xử lý hiện tại và Cập nhật', () => {
  open('/staff/quan-ly-phieu?nhom=all')
  const heads = screen.getAllByRole('columnheader').map((item) => item.textContent)
  expect(heads.slice(-3)).toEqual(['Người xử lý hiện tại', 'Ngày gửi', 'Cập nhật'])
})

it('phiếu cánh đồng vẫn đủ 5 nút lọc và không có ô số', () => {
  open('/staff/phieu-canh-dong')
  expect(chips()).toHaveLength(5)
  expect(screen.queryByRole('region', { name: 'Lọc theo chặng xử lý' })).toBeNull()
})

it('phiếu quá ca hoặc sắp tới ca có nhãn cạnh trạng thái, phiếu còn xa thì không', () => {
  const now = new Date()
  const user = demoAccounts.find((item) => item.roles.includes('CUSTOMER'))!
  const data = seedRequests(user.customerId!, user.fullName, now)
  const move = (code: string, days: number) => {
    const ticket = data.missionTickets.find((item) => item.code === code)!
    ticket.logs = []
    ticket.terms = { ...ticket.terms, date: vnDate(now, days), shift: 'AFTERNOON' }
  }
  move('S8-029', -1)
  move('S8-028', 5)
  localStorage.setItem('smartdronehub-requests-v5:demo', JSON.stringify(data))
  open('/staff/quan-ly-phieu?nhom=all&tim=S8-02')
  const row = (code: string) => screen.getAllByRole('row').find((item) => item.textContent?.includes(code))!
  expect(within(row('S8-029')).getByText('Đang xử lý')).toBeTruthy()
  expect(within(row('S8-029')).getByText('Quá hạn xử lý')).toBeTruthy()
  expect(row('S8-028').textContent).not.toMatch(/Gần đến hạn|Quá hạn xử lý/)
})
