import type { ReactNode } from 'react'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useRoutes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { demoAccounts } from '@/auth/demoAccounts'
import { seedRequests } from '@/mocks/requests'
import { staffRoute } from '@/portals/staff/routes'
import { FleetProvider } from '@/store/FleetProvider'
import { useFleet } from '@/store/fleetContext'
import { installLocalStorage, installMatchMedia, makeSession, renderWorkspace } from '@/test/dom'
import type { RequestsData } from '@/features/requests/types'
import type { Drone } from '@/types'
import DayColumns from './components/DayColumns'
import { axisTicks, bookedShifts, dailyTickets, droneSplit, openBySteps } from './overview'

vi.mock('@/motion/PageTransition', () => ({
  default: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}))

const now = new Date('2027-01-01T05:00:00Z')
const seed = seedRequests('user-id', 'Khách')
const mission = (change: object) => ({
  ...seed.missionTickets[0],
  status: 'SUBMITTED',
  submittedAt: null,
  resolvedAt: null,
  history: [],
  ...change,
})
const withTickets = (missionTickets: object[], fieldTickets: object[] = []) =>
  ({ ...seed, missionTickets, fieldTickets }) as RequestsData
const booking = (date: string, shift: string) => ({ ...seed.missionTickets[0].terms, date, shift })

beforeEach(() => {
  installLocalStorage()
  installMatchMedia(true)
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('số liệu biểu đồ', () => {
  it('chia phiếu theo ngày giờ Việt Nam, ngày cuối là hôm nay', () => {
    const data = withTickets([
      // 23:30 ngày 30 giờ Việt Nam và 00:30 ngày 31 giờ Việt Nam.
      mission({ submittedAt: '2026-12-30T16:30:00Z' }),
      mission({ submittedAt: '2026-12-30T17:30:00Z', resolvedAt: '2027-01-01T01:00:00Z', status: 'RESOLVED' }),
      mission({ submittedAt: '2026-12-01T00:00:00Z' }),
    ])
    expect(dailyTickets(data, now, 3)).toEqual([
      { day: '2026-12-30', values: [1, 0] },
      { day: '2026-12-31', values: [1, 0] },
      { day: '2027-01-01', values: [0, 1] },
    ])
  })

  it('phiếu không kèm giờ gửi kết quả thì lấy từ lịch sử', () => {
    const history = [{ at: '2026-12-31T03:00:00Z', actor: 'A', label: 'Gửi kết quả', status: 'RESOLVED' }]
    const data = withTickets([], [{ ...seed.fieldTickets[0], status: 'CLOSED', submittedAt: null, history }])
    expect(dailyTickets(data, now, 2)[0].values).toEqual([0, 1])
  })

  it('phiếu đang mở chia theo bước, không tính phiếu đã kết thúc; phiếu làm lại là đang xử lý', () => {
    const data = withTickets(
      ['SUBMITTED', 'RE_OPEN', 'IN_PROGRESS', 'CLOSED', 'REJECTED', 'CANCELLED'].map((status) => mission({ status })),
      [{ ...seed.fieldTickets[0], status: 'NEEDS_INFO' }],
    )
    expect(openBySteps(data).map(({ missions, fields }) => [missions, fields])).toEqual([
      [1, 0],
      [0, 0],
      [0, 1],
      [2, 0],
      [0, 0],
    ])
  })

  it('ca khách đặt bỏ ca đã hết, phiếu đã có kết quả và phiếu đã kết thúc', () => {
    // 12:00 ngày 01/01: ca sáng đã hết, ca chiều còn.
    const data = withTickets([
      mission({ terms: booking('2027-01-01', 'MORNING') }),
      mission({ terms: booking('2027-01-01', 'AFTERNOON') }),
      mission({ terms: booking('2027-01-02', 'MORNING') }),
      mission({ terms: booking('2027-01-02', 'MORNING'), status: 'CANCELLED' }),
      mission({ terms: booking('2027-01-02', 'MORNING'), status: 'RESOLVED' }),
      mission({ terms: booking('2027-01-09', 'MORNING') }),
    ])
    const days = bookedShifts(data, now)
    expect(days).toHaveLength(7)
    expect(days.slice(0, 2).map(({ values }) => values)).toEqual([
      [0, 1],
      [1, 0],
    ])
    expect(days.slice(2).every(({ values: [a, b] }) => a + b === 0)).toBe(true)
  })

  it('drone đã ngưng sử dụng không nằm trong tổng', () => {
    const drones = ['available', 'available', 'in-mission', 'unavailable', 'retired'].map((status) => ({ status }))
    expect(droneSplit(drones as Drone[])).toEqual({ ready: 2, flying: 1, off: 1, total: 4 })
  })

  it.each([
    [0, [0, 1, 2]],
    [1, [0, 1, 2]],
    [3, [0, 1, 2, 3]],
    [7, [0, 2, 4, 6, 8]],
    [43, [0, 20, 40, 60]],
  ])('trục đứng cho số lớn nhất %i là số nguyên tròn', (max, ticks) => {
    expect(axisTicks(max)).toEqual(ticks)
  })
})

it('biểu đồ cột xem được từng ngày bằng chuột lẫn bàn phím, và có bảng số cho trình đọc màn hình', async () => {
  const user = userEvent.setup()
  const { container } = render(
    <DayColumns
      label="Phiếu theo ngày"
      days={[
        { day: '2026-12-31', values: [4, 1] },
        { day: '2027-01-01', values: [2, 0] },
      ]}
      series={[
        { name: 'Khách gửi', tone: 'green' },
        { name: 'Đã có kết quả', tone: 'amber' },
      ]}
      today="2027-01-01"
    />,
  )
  fireEvent.pointerEnter(container.querySelectorAll('.day-chart-day')[0])
  expect(screen.getByRole('status').textContent).toBe('Thứ Năm, 31/124 khách gửi1 đã có kết quả')
  await user.tab()
  await user.keyboard('{ArrowRight}')
  expect(screen.getByRole('status').textContent).toContain('Hôm nay, 01/01')
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('status')).toBeNull()
  const row = within(screen.getByRole('table', { name: 'Phiếu theo ngày' })).getByRole('row', { name: /31\/12/ })
  expect(row.textContent).toBe('31/1241')
})

const Router = () => useRoutes([staffRoute])
const manager = demoAccounts.find((item) => item.roles.includes('MANAGER'))!

describe('trang Tổng quan của Manager', () => {
  const open = (permissions?: string[]) =>
    render(
      renderWorkspace(
        <FleetProvider>
          <Router />
        </FleetProvider>,
        { portal: 'staff', route: '/staff', user: manager, ...(permissions && { permissions: permissions as never }) },
      ),
    )

  it('đổi khoảng ngày thì biểu đồ vẽ lại đúng số ngày', async () => {
    const user = userEvent.setup()
    open()
    const rows = () => within(screen.getByRole('table', { name: 'Phiếu theo ngày' })).getAllByRole('row').length - 1
    expect(rows()).toBe(14)
    await user.click(screen.getByRole('radio', { name: '30 ngày' }))
    expect(rows()).toBe(30)
  })

  it('bản demo không nhận là đang cập nhật trực tiếp', () => {
    open()
    expect(screen.queryByText(/Đang cập nhật trực tiếp/)).toBeNull()
  })

  it('không có quyền xem drone thì không hiện phần drone', () => {
    const all = makeSession('staff', { user: manager }).permissions
    open(all.filter((item) => item !== 'drone:read'))
    expect(screen.queryByText('Drone sẵn sàng')).toBeNull()
    expect(screen.queryByRole('heading', { name: 'Đội drone' })).toBeNull()
    expect(screen.getByRole('heading', { name: 'Cần tôi xử lý' })).toBeTruthy()
  })
})

it('tải ngầm đội drone: có số mới thì thay, lỗi thì giữ bản đang xem và không hiện lỗi', async () => {
  let status = 'AVAILABLE'
  let fail = false
  let failures = 0
  vi.stubGlobal('fetch', async (input: string) => {
    if (fail) {
      failures += 1
      return Response.json({ code: 'X', message: 'Lỗi' }, { status: 500 })
    }
    const drone = {
      id: 'd1',
      name: 'D1',
      serial: 'S1',
      status,
      uavProfile: { id: 'p1' },
      version: 1,
      createdAt: now.toISOString(),
      reservations: [],
    }
    return Response.json({ items: new URL(input).pathname.endsWith('/drones') ? [drone] : [], totalPages: 1 })
  })
  const user = userEvent.setup()
  function Probe() {
    const fleet = useFleet()
    return (
      <>
        <p>drone: {fleet.drones.map((drone) => drone.status).join()}</p>
        <button onClick={() => void fleet.reload?.()}>Tải ngầm</button>
      </>
    )
  }
  const session = makeSession('staff', { user: manager, mode: 'api' })
  render(
    renderWorkspace(
      <FleetProvider>
        <Probe />
      </FleetProvider>,
      { portal: 'staff', route: '/staff', session },
    ),
  )
  await screen.findByText('drone: available')
  status = 'IN_MISSION'
  await user.click(screen.getByRole('button', { name: 'Tải ngầm' }))
  expect(await screen.findByText('drone: in-mission')).toBeTruthy()
  fail = true
  failures = 0
  await user.click(screen.getByRole('button', { name: 'Tải ngầm' }))
  await waitFor(() => expect(failures).toBeGreaterThan(0))
  expect(screen.getByText('drone: in-mission')).toBeTruthy()
  expect(screen.queryByRole('alert')).toBeNull()
})
