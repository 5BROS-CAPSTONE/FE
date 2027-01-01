import type { ReactNode } from 'react'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useRoutes } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { demoAccounts } from '@/auth/demoAccounts'
import type { FlightLog, FlightStatus, MissionType } from '@/features/requests/types'
import { staffRoute } from '@/portals/staff/routes'
import { FleetProvider } from '@/store/FleetProvider'
import { installLocalStorage, installMatchMedia, renderWorkspace } from '@/test/dom'
import type { FlightItem } from './operatorItems'
import { areaByType, endedFlights, flightAgenda, planAndActual, weeklyEndings } from './operatorOverview'

vi.mock('@/motion/PageTransition', () => ({
  default: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}))

const now = new Date('2027-01-01T03:00:00Z') // 10:00 ở Việt Nam
const flight = (
  date: string,
  status: FlightStatus,
  {
    type = 'SPRAY',
    start = '07:10',
    end = '08:25',
    areaHa = 0,
    minutes = 0,
  }: {
    type?: MissionType
    start?: string
    end?: string
    areaHa?: number
    minutes?: number
  } = {},
) =>
  ({
    key: `${date}-${start}`,
    ticket: { terms: { type } },
    log: { date, start, end, status, ...(minutes && { execution: { areaHa, minutes } }) } as FlightLog,
  }) as FlightItem

it('chỉ tính chuyến đã kết thúc trong khoảng đang xem, chia đúng tuần', () => {
  const ended = endedFlights(
    [
      flight('2027-01-01', 'COMPLETED'),
      flight('2026-12-26', 'ABORTED'),
      flight('2026-12-25', 'CANCELLED'),
      flight('2026-12-05', 'COMPLETED'),
      flight('2026-12-04', 'COMPLETED'), // sớm hơn 4 tuần một ngày
      flight('2027-01-01', 'PLANNED', { start: '09:20' }),
    ],
    now,
    4,
  )
  expect(ended).toHaveLength(4)
  const weeks = weeklyEndings(ended, now, 4)
  expect(weeks.map(({ day }) => day)).toEqual(['2026-12-11', '2026-12-18', '2026-12-25', '2027-01-01'])
  expect(weeks.map(({ values }) => values)).toEqual([
    [1, 0, 0],
    [0, 0, 0],
    [0, 0, 1],
    [1, 1, 0],
  ])
})

it('cộng diện tích theo loại việc và so phút bay với kế hoạch', () => {
  const items = [
    flight('2026-12-20', 'COMPLETED', { areaHa: 6.3, minutes: 70 }),
    flight('2026-12-21', 'ABORTED', { areaHa: 9.4, minutes: 28 }),
    flight('2026-12-22', 'COMPLETED', { type: 'SURVEY', areaHa: 20, minutes: 80 }),
    flight('2026-12-23', 'CANCELLED'),
  ]
  expect(areaByType(items).map(({ type, flights, areaHa }) => [type, flights, areaHa])).toEqual([
    ['SURVEY', 1, 20],
    ['SPRAY', 2, 15.7],
  ])
  expect(planAndActual(items).map(({ planned, actual }) => [planned, actual])).toEqual([
    [75, 80],
    [75, 28],
    [75, 70],
  ])
})

it('lịch 7 ngày đặt chuyến đúng giờ và nới khung khi có chuyến sớm hoặc muộn', () => {
  const agenda = flightAgenda(
    [
      flight('2027-01-01', 'PLANNED', { start: '09:00', end: '12:00' }),
      flight('2027-01-01', 'COMPLETED'),
      flight('2027-01-08', 'PLANNED'),
    ],
    now,
  )
  expect(agenda).toMatchObject({ from: 6, to: 18, count: 1 })
  expect(agenda.days).toHaveLength(7)
  expect(agenda.days[0].flights[0]).toMatchObject({ left: 25, width: 25 })
  expect(flightAgenda([flight('2027-01-02', 'PLANNED', { start: '05:30', end: '18:20' })], now)).toMatchObject({
    from: 5,
    to: 19,
  })
  expect(flightAgenda([], now).count).toBe(0)
})

const Router = () => useRoutes([staffRoute])

beforeEach(() => {
  installMatchMedia(true)
  installLocalStorage()
})
afterEach(cleanup)

it('Tổng quan đưa chuyến cần làm lên đầu, đủ biểu đồ và đổi được khoảng thời gian', async () => {
  render(
    renderWorkspace(
      <FleetProvider>
        <Router />
      </FleetProvider>,
      { portal: 'staff', route: '/staff', user: demoAccounts.find((item) => item.roles.includes('OPERATOR'))! },
    ),
  )
  const user = userEvent.setup()
  for (const name of ['Chuyến tiếp theo', 'Chuyến bay theo tuần', 'Chuyến kết thúc thế nào', 'Diện tích đã làm'])
    expect(screen.getByRole('heading', { name })).toBeTruthy()
  const agenda = within(screen.getByRole('list', { name: 'Lịch bay 7 ngày tới' }))
  expect(agenda.getByRole('link', { name: /09:20/ }).getAttribute('href')).toBe('/staff/chuyen-bay/S8-027/1')

  const total = () => screen.getByText(/^Đã bay .* ha\.$/).textContent
  const before = total()
  await user.click(screen.getByRole('radio', { name: '4 tuần' }))
  expect(total()).not.toBe(before)

  await user.click(screen.getByRole('button', { name: /Kiểm tra|Xem chuyến bay|Bắt đầu/ }))
  expect(screen.getByRole('article').getAttribute('aria-label')).toBe('S8-027, chuyến 1')
})
