import type { ReactNode } from 'react'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useRoutes } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Permission } from '@/auth/model'
import { demoAccounts } from '@/auth/demoAccounts'
import { seedFleet } from '@/mocks/data'
import { staffRoute } from '@/portals/staff/routes'
import { FleetProvider } from '@/store/FleetProvider'
import { installLocalStorage, installMatchMedia, renderWorkspace } from '@/test/dom'
import type { Drone } from '@/types'
import { batteryStock, fleetFlights, flightWeek, repairDays, sohDots } from '../technicianOverview'

vi.mock('@/motion/PageTransition', () => ({
  default: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}))

const Router = () => useRoutes([staffRoute])
const open = (permissions?: Permission[]) =>
  render(
    renderWorkspace(
      <FleetProvider>
        <Router />
      </FleetProvider>,
      {
        portal: 'staff',
        route: '/staff',
        user: demoAccounts.find((item) => item.roles.includes('TECHNICIAN'))!,
        ...(permissions && { permissions }),
      },
    ),
  )

beforeEach(() => {
  installMatchMedia(true)
  installLocalStorage()
})
afterEach(cleanup)

it('việc cần làm dẫn thẳng tới chỗ xử lý, số liệu khớp với biểu đồ', () => {
  open()
  const todo = within(screen.getByRole('heading', { name: 'Cần tôi làm' }).closest('section')!)
  expect(todo.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual([
    '/staff/bao-tri?ghi=BT-003',
    '/staff/drones/d-t30-1?muc=pin',
    '/staff/pin/cap-nhat-soh?pin=PIN-T25-01',
  ])
  const tiles = screen.getByRole('region', { name: 'Số liệu nhanh' })
  expect(within(tiles).getByRole('link', { name: /Drone không khả dụng/ }).textContent).toContain(
    '1 chưa gắn pin, 1 bảo trì',
  )
  const parts = within(screen.getByRole('list', { name: 'Tình trạng đội drone' })).getAllByRole('listitem')
  const counts = parts.map((part) => Number(part.querySelector('strong')!.textContent))
  expect(within(tiles).getByText(`${counts[0]}/${counts.reduce((sum, value) => sum + value, 0)}`)).toBeTruthy()
})

it('biểu đồ SoH mở sẵn pin đo lâu nhất, bấm chấm khác thì đổi pin', async () => {
  const user = userEvent.setup()
  open()
  const shown = () =>
    within(screen.getByRole('list', { name: 'Pin của chấm đang chọn' }))
      .getAllByRole('link')
      .map((link) => link.textContent)
  expect(shown()).toEqual(['PIN-T25-01'])
  await user.click(screen.getByRole('button', { name: /PIN-T20P-01, PIN-T20P-02: SoH 96%/ }))
  expect(shown()).toEqual(['PIN-T20P-01', 'PIN-T20P-02'])
})

it('không có quyền xem drone hoặc pin thì không hiện phần đó', () => {
  open(['uav-profile:read', 'battery:read'])
  expect(screen.getByRole('heading', { name: 'Sức khỏe pin (SoH)' })).toBeTruthy()
  for (const name of ['Tình trạng đội drone', 'Lịch bay 7 ngày tới', 'Lịch bảo trì'])
    expect(screen.queryByRole('heading', { name })).toBeNull()
  cleanup()
  open(['uav-profile:read', 'drone:read'])
  expect(screen.queryByRole('heading', { name: 'Sức khỏe pin (SoH)' })).toBeNull()
  // Chỉ được xem thì phiếu mở ở trang chỉ đọc, không dẫn vào tab Bảo trì.
  const calendar = within(screen.getByRole('list', { name: 'Lịch bảo trì theo drone' }))
  for (const link of calendar.getAllByRole('link')) expect(link.getAttribute('href')).toMatch(/^\/staff\/drones\//)
})

const now = new Date('2026-12-23T02:00:00.000Z')
const data = seedFleet(now, 'Võ Minh Thành')

it('lịch bay lấy từ chỗ giữ drone mà máy chủ gửi, tính theo giờ Việt Nam', () => {
  const drone: Drone = {
    ...data.drones[0],
    reservations: [
      {
        ticketCode: 'NV-2',
        attemptNo: 1,
        startsAt: '2026-12-31T00:30:00Z',
        endsAt: '2026-12-31T02:00:00Z',
        status: 'PLANNED',
      },
      {
        ticketCode: 'NV-1',
        attemptNo: 2,
        startsAt: '2026-12-23T23:30:00Z',
        endsAt: '2026-12-24T01:00:00Z',
        status: 'PLANNED',
      },
    ] as Drone['reservations'],
  }
  const flights = fleetFlights([drone], () => [])
  expect(flights.map(({ key, date, start, end }) => [key, date, start, end])).toEqual([
    ['NV-1-2', '2026-12-24', '06:30', '08:00'],
    ['NV-2-1', '2026-12-31', '07:30', '09:00'],
  ])
  // Chuyến ngày 31 nằm ngoài 7 ngày tính từ 23.
  const { rows } = flightWeek(flights, now)
  expect(rows.map(({ cells }) => cells.map((cell) => cell.length))).toEqual([[0, 1, 0, 0, 0, 0, 0]])
})

it('gom pin cùng SoH cùng ngày đo, bỏ pin đã ngưng, chấm sát nhau thì dịch ra', () => {
  const dots = sohDots(data.batteries, now)
  expect(dots.flatMap((dot) => dot.batteries.map(({ code }) => code))).not.toContain('PIN-T30-04')
  expect(dots[0]).toMatchObject({ days: 46, value: 88, expired: true, shift: 0 })
  expect(dots.filter(({ days }) => days === 6).map(({ value, shift }) => [value, shift])).toEqual([
    [93, 0],
    [95, 0],
    [96, 1],
  ])
})

it('đếm pin theo dòng drone và số ngày bảo trì, phiếu đang mở tính tới hôm nay', () => {
  expect(batteryStock(data)).toEqual([
    { name: 'Agras T20P', attached: 3, spare: 1, missing: 0 },
    { name: 'Agras T25', attached: 2, spare: 0, missing: 0 },
    { name: 'Agras T30', attached: 0, spare: 0, missing: 1 },
  ])
  expect(
    repairDays(data.drones, data.maintenance, '2026-12-23').map(({ drone, times, days }) => [drone.name, times, days]),
  ).toEqual([
    ['T20P(2)', 2, 3],
    ['T25(2)', 1, 2],
  ])
})
