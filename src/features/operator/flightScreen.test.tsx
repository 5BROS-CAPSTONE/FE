import type { ReactNode } from 'react'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useRoutes } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { demoAccounts } from '@/auth/demoAccounts'
import type { FlightLog, PreflightCheck } from '@/features/requests/types'
import { staffRoute } from '@/portals/staff/routes'
import { FleetProvider } from '@/store/FleetProvider'
import { installLocalStorage, installMatchMedia, renderWorkspace } from '@/test/dom'
import { dayName, flightClock, readingLeft } from './flightClock'

vi.mock('@/motion/PageTransition', () => ({
  default: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}))

const Router = () => useRoutes([staffRoute])
const open = (route: string) => {
  render(
    renderWorkspace(
      <FleetProvider>
        <Router />
      </FleetProvider>,
      { portal: 'staff', route, user: demoAccounts.find((item) => item.roles.includes('OPERATOR'))! },
    ),
  )
  return userEvent.setup()
}
const strip = () => within(screen.getByRole('region', { name: 'Danh sách chuyến bay' }))
const shown = () => screen.getByRole('article').getAttribute('aria-label')

beforeEach(() => {
  installMatchMedia(true)
  installLocalStorage()
})
afterEach(cleanup)

it('vào tab là mở sẵn chuyến cần làm đầu tiên, bấm thẻ khác thì đổi chuyến tại chỗ', async () => {
  const user = open('/staff/chuyen-bay')
  expect(shown()).toBe('S8-027, chuyến 1')
  await user.click(strip().getByRole('link', { name: /Ngày mai/ }))
  expect(shown()).toBe('S8-028, chuyến 1')
  expect(strip().getByRole('link', { current: true }).textContent).toContain('Ngày mai')
})

it('số đang nhập vẫn còn khi bấm sang chuyến khác rồi quay lại', async () => {
  const user = open('/staff/chuyen-bay/S8-027/1')
  await user.type(screen.getByLabelText(/^Mức pin/), '92')
  await user.click(strip().getByRole('link', { name: /Ngày mai/ }))
  expect((screen.getByLabelText(/^Mức pin/) as HTMLInputElement).value).toBe('')
  await user.click(strip().getByRole('link', { name: /Hôm nay · 09:20/ }))
  expect((screen.getByLabelText(/^Mức pin/) as HTMLInputElement).value).toBe('92')
})

it('đổi bộ lọc thì giữ chuyến còn khớp, không khớp thì sang chuyến đầu tiên của nhóm', async () => {
  const user = open('/staff/chuyen-bay/S8-027/1')
  await user.click(screen.getByRole('button', { name: /^Cần tôi làm/ }))
  expect(shown()).toBe('S8-027, chuyến 1')
  await user.click(screen.getByRole('button', { name: /^Sắp bay và đang chờ/ }))
  expect(shown()).not.toBe('S8-027, chuyến 1')
  expect(strip().getAllByRole('link')[0].getAttribute('aria-current')).toBe('true')
})

it('phần nào nhập đủ thì được đánh dấu xong', async () => {
  const user = open('/staff/chuyen-bay/S8-027/1')
  expect(screen.getByText('Đã xong 0/3 phần')).toBeTruthy()
  await user.type(screen.getByLabelText(/^Mức pin/), '92')
  await user.click(screen.getByRole('button', { name: 'Điền thời tiết mẫu' }))
  expect(screen.getByText('Đã xong 2/3 phần')).toBeTruthy()
})

const now = new Date('2026-12-31T20:00:00Z') // 03:00 ngày 01/01/2027 ở Việt Nam
const log = (patch: Partial<FlightLog>) =>
  ({ status: 'PLANNED', date: '2027-01-01', start: '07:10', end: '08:00', ...patch }) as FlightLog

it('đồng hồ và tên ngày tính theo giờ Việt Nam, qua năm vẫn đúng', () => {
  expect(['2026-12-31', '2027-01-01', '2027-01-02', '2027-01-05'].map((day) => dayName(day, now))).toEqual([
    'Hôm qua',
    'Hôm nay',
    'Ngày mai',
    '05/01',
  ])
  expect(flightClock(log({}), now)).toEqual({ label: 'Đến giờ cất cánh', value: '4 giờ 10 phút' })
  expect(flightClock(log({ start: '02:30' }), now)).toEqual({ label: 'Quá giờ cất cánh', value: '30 phút' })
  expect(flightClock(log({ date: '2027-01-03' }), now)?.value).toBe('2 ngày')
  const takeoffAt = '2026-12-31T18:58:55Z'
  expect(flightClock(log({ status: 'IN_FLIGHT', takeoffAt }), now)?.value).toBe('01:01:05')
  // Đã hạ cánh thì đồng hồ đứng lại.
  const safeAt = '2026-12-31T19:08:55Z'
  expect(flightClock(log({ status: 'IN_FLIGHT', takeoffAt, safeAt }), now)?.value).toBe('00:10:00')
  expect(flightClock(log({ status: 'CANCELLED' }), now)).toBeNull()
})

it('số đo cạn dần, hết hạn thì về 0', () => {
  const check = (validUntil: string) => ({ validUntil }) as PreflightCheck
  expect(readingLeft(check('2026-12-31T20:15:00Z'), now)).toEqual({ minutes: 15, share: 50 })
  expect(readingLeft(check('2026-12-31T19:00:00Z'), now)).toEqual({ minutes: 0, share: 0 })
})
