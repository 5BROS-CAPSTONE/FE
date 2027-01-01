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
import {
  answerTimes,
  axisTicks,
  bookedFields,
  bookedShifts,
  dailyTickets,
  droneSplit,
  openByHolder,
  openBySteps,
  requestKinds,
  sentChange,
  sentOutcome,
  waitingByDay,
} from './overview'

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

  it('so số phiếu gửi với kỳ liền trước cùng độ dài', () => {
    const sent = ['2027-01-01', '2026-12-30', '2026-12-29', '2026-12-28', '2026-12-24']
    const data = withTickets(sent.map((day) => mission({ submittedAt: `${day}T02:00:00Z` })))
    // 3 ngày: 30/12 đến 01/01 có 2 phiếu, 27/12 đến 29/12 có 2 phiếu.
    expect(sentChange(data, now, 3)).toBe(0)
    expect(sentChange(data, now, 1)).toBe(1)
    expect(sentChange(data, now, 7)).toBe(3)
  })

  it('phiếu chờ kết quả: bớt khi có kết quả, bị từ chối hoặc hủy; phiếu làm lại vẫn là đang chờ', () => {
    const submittedAt = '2026-12-29T02:00:00Z'
    const resolvedAt = '2026-12-31T02:00:00Z'
    const data = withTickets([
      mission({ submittedAt }),
      mission({ submittedAt, resolvedAt, status: 'RESOLVED' }),
      mission({ submittedAt, resolvedAt, status: 'CLOSED', updatedAt: '2027-01-01T02:00:00Z' }),
      mission({ submittedAt, resolvedAt, status: 'RE_OPEN' }),
      mission({ submittedAt, status: 'REJECTED', updatedAt: '2026-12-30T02:00:00Z' }),
      mission({ submittedAt: null }),
    ])
    expect(waitingByDay(data, now, 5).map(({ values }) => values[0])).toEqual([0, 5, 4, 2, 2])
  })

  it('phiếu gửi trong kỳ chia theo kết cục, cộng lại đúng tổng', () => {
    const submittedAt = '2026-12-31T02:00:00Z'
    const data = withTickets([
      ...['SUBMITTED', 'RESOLVED', 'CLOSED', 'REJECTED', 'CANCELLED'].map((status) => mission({ submittedAt, status })),
      mission({ submittedAt: '2026-12-01T02:00:00Z' }),
    ])
    expect(sentOutcome(data, now, 7)).toEqual({ open: 2, done: 1, rejected: 1, cancelled: 1, total: 5 })
  })

  it('khách yêu cầu gì: nhiều nhất đứng đầu, loại thứ sáu trở đi gộp lại', () => {
    const submittedAt = '2026-12-31T02:00:00Z'
    const typed = (typeName: string) => mission({ submittedAt, terms: { ...booking('', ''), typeName } })
    const data = withTickets(['Phun', 'Phun', 'Phun', 'Tưới', 'Tưới', 'A', 'B', 'C'].map(typed), [
      { ...seed.fieldTickets[0], submittedAt, action: 'ADD_FIELD' },
    ])
    expect(requestKinds(data, now, 7)).toEqual([
      { label: 'Phun', value: 3 },
      { label: 'Tưới', value: 2 },
      { label: 'A', value: 1 },
      { label: 'B', value: 1 },
      { label: 'Loại khác', value: 2 },
    ])
  })

  it('bao lâu có kết quả: tính từ lúc khách gửi, chỉ lấy kết quả trong kỳ', () => {
    const spent = (from: string, to: string) => mission({ submittedAt: from, resolvedAt: to, status: 'CLOSED' })
    const data = withTickets([
      spent('2026-12-31T00:00:00Z', '2026-12-31T12:00:00Z'),
      spent('2026-12-30T00:00:00Z', '2026-12-31T00:00:00Z'),
      spent('2026-12-20T00:00:00Z', '2026-12-30T12:00:00Z'),
      spent('2026-12-01T00:00:00Z', '2026-12-02T00:00:00Z'),
      mission({ submittedAt: '2026-12-31T00:00:00Z' }),
    ])
    const { average, groups } = answerTimes(data, now, 7)
    expect(groups.map(({ value }) => value)).toEqual([1, 1, 0, 1])
    expect(average).toBe(4)
    expect(answerTimes(withTickets([]), now, 7).average).toBeNull()
  })

  it('ai đang giữ phiếu: tách riêng khách hàng và phiếu chưa ai nhận, bỏ phiếu đã kết thúc', () => {
    const held = (handler: string | null, assignee: string, status = 'IN_PROGRESS') =>
      mission({ handler, assignee, status })
    const data = withTickets([
      held('Quân', 'manager'),
      held('Quân', 'manager'),
      held(null, 'manager', 'SUBMITTED'),
      held(null, 'customer', 'NEEDS_INFO'),
      held('Quân', 'manager', 'CLOSED'),
    ])
    expect(openByHolder(data)).toEqual([
      { label: 'Quân', value: 2 },
      { label: 'Chưa ai nhận', value: 1 },
      { label: 'Khách hàng', value: 1 },
    ])
  })

  it('cánh đồng có ca gần nhất đứng đầu', () => {
    const at = (fieldId: string, day: string) => mission({ terms: { ...booking(day, 'MORNING'), fieldId } })
    expect(bookedFields(withTickets([at('xa', '2027-01-05'), at('gần', '2027-01-02')]), now)).toEqual(['gần', 'xa'])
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

it('biểu đồ đường chỉ có một loại số liệu nên không có chú giải, vẫn xem được từng ngày', () => {
  const { container } = render(
    <DayColumns
      line
      label="Phiếu chờ kết quả"
      days={[
        { day: '2026-12-31', values: [4] },
        { day: '2027-01-01', values: [2] },
      ]}
      series={[{ name: 'Đang chờ', tone: 'green' }]}
      today="2027-01-01"
    />,
  )
  expect(container.querySelector('.day-chart-legend')).toBeNull()
  expect(container.querySelector('.day-chart-line')!.getAttribute('d')).toBe('M25 0L75 50')
  fireEvent.pointerEnter(container.querySelectorAll('.day-chart-day')[0])
  expect(screen.getByRole('status').textContent).toBe('Thứ Năm, 31/124 đang chờ')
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

  it('đổi khoảng ngày thì các biểu đồ trong khu xu hướng vẽ lại đúng số ngày', async () => {
    const user = userEvent.setup()
    open()
    const rows = () =>
      ['Phiếu theo ngày', 'Phiếu chờ kết quả'].map(
        (name) => within(screen.getByRole('table', { name })).getAllByRole('row').length - 1,
      )
    expect(rows()).toEqual([14, 14])
    await user.click(screen.getByRole('radio', { name: '30 ngày' }))
    expect(rows()).toEqual([30, 30])
  })

  it('bản demo không nhận là đang cập nhật trực tiếp', () => {
    open()
    expect(screen.queryByText(/Đang cập nhật trực tiếp/)).toBeNull()
  })

  it('số phiếu đang mở khớp giữa các biểu đồ', () => {
    open()
    const sum = (name: string) =>
      within(screen.getByRole('list', { name }))
        .getAllByRole('listitem')
        .reduce((total, item) => total + Number(item.querySelector('strong')!.textContent), 0)
    expect(sum('Phiếu đang mở')).toBeGreaterThan(0)
    expect(sum('Ai đang giữ phiếu')).toBe(sum('Phiếu đang mở'))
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
