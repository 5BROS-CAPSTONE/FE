import type { ReactNode } from 'react'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useRoutes } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { demoAccounts } from '@/auth/demoAccounts'
import { staffRoute } from '@/portals/staff/routes'
import { FleetProvider } from '@/store/FleetProvider'
import type { MaintenanceTicket } from '@/types'
import { installLocalStorage, installMatchMedia, renderWorkspace } from '@/test/dom'
import { calendarRange, repairBars } from './repairCalendar'

vi.mock('@/motion/PageTransition', () => ({
  default: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}))

const Router = () => useRoutes([staffRoute])
const open = (route = '/bao-tri', role: 'TECHNICIAN' | 'MANAGER' = 'TECHNICIAN') => {
  cleanup()
  render(
    renderWorkspace(
      <FleetProvider>
        <Router />
      </FleetProvider>,
      { portal: 'staff', route: `/staff${route}`, user: demoAccounts.find((item) => item.roles.includes(role))! },
    ),
  )
  return userEvent.setup()
}
const calendar = () => within(screen.getByRole('list', { name: 'Lịch bảo trì theo drone' }))
const sheet = (drone: string) => within(screen.getByRole('article', { name: `Phiếu bảo trì ${drone}` }))

beforeEach(() => {
  installMatchMedia(true)
  installLocalStorage()
})
afterEach(cleanup)

it('vào tab là thấy phiếu đang mở kèm ô ghi kết quả; bấm thanh khác thì đổi phiếu', async () => {
  const user = open()
  expect(sheet('T25(2)').getByRole('button', { name: 'Lưu và đóng phiếu' })).toBeTruthy()
  await user.click(calendar().getByRole('link', { name: 'Kiểm tra cảm biến radar' }))
  const closed = sheet('T20P(2)')
  expect(closed.getByText('Chờ hãng gửi cảm biến thay thế')).toBeTruthy()
  expect(closed.getByText('Không thay linh kiện nào.')).toBeTruthy()
  expect(closed.queryByRole('button')).toBeNull()
})

it('đang ghi dở thì lịch khóa, hủy thì mở lại', async () => {
  const user = open()
  await user.type(screen.getByLabelText(/Ghi chú/), 'Đang thử động cơ')
  expect(calendar().queryByRole('link')).toBeNull()
  expect(document.body.textContent).toContain('Lưu hoặc hủy phiếu đang ghi')
  await user.click(screen.getByRole('button', { name: 'Hủy' }))
  expect(calendar().getAllByRole('link').length).toBeGreaterThan(3)
  expect(sheet('T25(2)').getByRole('button', { name: 'Ghi kết quả bảo trì' })).toBeTruthy()
})

it('dấu cộng ở hàng drone mở phiếu cho đúng drone đó, drone đang bận thì không có', async () => {
  const user = open()
  for (const name of ['T25(1)', 'T25(2)'])
    expect(screen.queryByRole('link', { name: `Mở phiếu bảo trì cho ${name}` })).toBeNull()
  await user.click(screen.getByRole('link', { name: 'Mở phiếu bảo trì cho T30(1)' }))
  expect((screen.getByLabelText(/^Drone/) as HTMLSelectElement).value).toBe('d-t30-1')
  // Đổi drone thì nội dung đã nhập vẫn còn.
  await user.type(screen.getByLabelText(/Nội dung/), 'Siết ốc tay')
  await user.selectOptions(screen.getByLabelText(/^Drone/), 'd-t20p-3')
  expect((screen.getByLabelText(/Nội dung/) as HTMLTextAreaElement).value).toBe('Siết ốc tay')
  await user.click(screen.getByRole('button', { name: 'Bắt đầu bảo trì' }))
  expect(sheet('T20P(3)').getByRole('heading', { name: 'Siết ốc tay' })).toBeTruthy()
})

it('đường dẫn cũ vẫn mở đúng phiếu, phiếu không có thì báo', () => {
  open('/drones/d-t25-2/bao-tri/BT-003/ket-qua')
  expect(sheet('T25(2)').getByRole('button', { name: 'Lưu và đóng phiếu' })).toBeTruthy()
  open('/bao-tri?phieu=khong-co')
  expect(document.body.textContent).toContain('Không tìm thấy phiếu bảo trì')
})

it('Manager chỉ xem phiếu của drone đó, không có nút ghi hay mở phiếu', () => {
  open('/drones/d-t25-2/bao-tri/BT-003', 'MANAGER')
  expect(sheet('T25(2)').queryByRole('button')).toBeNull()
  expect(calendar().getAllByRole('link')).toHaveLength(1)
  expect(screen.queryByRole('button', { name: 'Bắt đầu bảo trì' })).toBeNull()
})

const ticket = (id: string, startDate: string, endDate: string | null = startDate) =>
  ({ id, startDate, endDate, result: endDate ? 'DONE' : null }) as MaintenanceTicket

it('lịch rộng 4 tới 6 tháng, qua năm vẫn đúng, phiếu cũ hơn thì lùi lại được', () => {
  const short = calendarRange([], '2027-01-01')
  expect(short.months).toEqual(['Tháng 10/2026', 'Tháng 11/2026', 'Tháng 12/2026', 'Tháng 1/2027'])
  expect([short.earlier, short.later]).toEqual([null, null])
  const old = ticket('a', '2026-02-10')
  const long = calendarRange([old], '2027-01-01')
  expect(long.months).toHaveLength(6)
  expect(repairBars([old], '2027-01-01', long.at)).toEqual([])
  const back = calendarRange([old], '2027-01-01', undefined, long.earlier!)
  expect(back.months[0]).toBe('Tháng 2/2026')
  expect(repairBars([old], '2027-01-01', back.at)).toHaveLength(1)
  // Mở thẳng phiếu cũ thì lịch tự lùi về chỗ phiếu đó.
  expect(calendarRange([old], '2027-01-01', old).months[0]).toBe('Tháng 2/2026')
})

it('các lần bảo trì sát nhau nằm khác dòng, phiếu chưa đóng kéo tới hôm nay', () => {
  const tickets = [ticket('a', '2026-11-01'), ticket('b', '2026-11-05'), ticket('c', '2026-12-30', null)]
  const { at } = calendarRange(tickets, '2027-01-01')
  const bars = repairBars(tickets, '2027-01-01', at)
  expect(bars.map(({ lane }) => lane)).toEqual([0, 1, 2])
  expect(bars[2].label).toBe('before')
  expect(bars[2].left + bars[2].width).toBeGreaterThan(at('2027-01-01'))
})
