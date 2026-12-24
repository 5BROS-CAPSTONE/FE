import type { ReactNode } from 'react'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useRoutes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { demoAccounts } from '@/auth/demoAccounts'
import { dssGroups } from '@/mocks/dss'
import { seedRequests } from '@/mocks/requests'
import { staffRoute } from '@/portals/staff/routes'
import { FleetProvider } from '@/store/FleetProvider'
import { installLocalStorage, installMatchMedia, renderWorkspace } from '@/test/dom'
import { staffPaths } from './paths'
import { dssInRange, dssReport, inReportSet, missionSummary, reportMissions } from './reports'

vi.mock('@/motion/PageTransition', () => ({
  default: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}))

const Router = () => useRoutes([staffRoute])
const open = (route: string, role: 'MANAGER' | 'OPERATOR' = 'MANAGER') => {
  cleanup()
  const user = demoAccounts.find((item) => item.roles.includes(role))!
  render(
    renderWorkspace(
      <FleetProvider>
        <Router />
      </FleetProvider>,
      { portal: 'staff', route, user },
    ),
  )
  return userEvent.setup()
}
const headers = (name: string) =>
  within(screen.getByRole('table', { name }))
    .getAllByRole('columnheader')
    .map((cell) => cell.textContent)

const now = new Date('2026-12-23T02:00:00.000Z')
const actor = { customerId: '', name: 'Trần Minh Quân', now: now.toISOString() }
const seed = () => seedRequests('KH-0381', 'Nguyễn Văn An', now, actor.name)

beforeEach(() => {
  installMatchMedia(true)
  installLocalStorage()
})

describe('bảng danh sách có đủ cột như prototype', () => {
  it.each([
    [staffPaths.logs, 'Danh sách log bay', ['Ngày và khung giờ', 'Drone', 'Operator', 'Trạng thái']],
    [staffPaths.overrides, 'Danh sách trường hợp', ['Ngày', 'DSS khuyến nghị', 'Quyết định', 'Kết luận']],
  ])('%s', (route, name, columns) => {
    open(route)
    expect(headers(name)).toEqual(expect.arrayContaining(columns))
  })

  it('role khác không vào được', () => {
    open(staffPaths.logs, 'OPERATOR')
    expect(screen.queryByRole('table', { name: 'Danh sách log bay' })).toBeNull()
  })
})

describe('báo cáo nhiệm vụ', () => {
  it('lọc theo khoảng ngày, và mỗi con số khớp danh sách của nó', () => {
    const data = seed()
    const filter = { type: '', customerId: '', fieldId: '', droneId: '', operator: '', from: '', to: '' } as const
    const all = reportMissions(data, filter)
    const summary = missionSummary(data, all)
    for (const set of ['total', 'completed', 'aborted', 'cancelled', 'blocked', 'incidents'] as const)
      expect(all.filter((ticket) => inReportSet(set, ticket))).toHaveLength(summary[set])
    expect(reportMissions(data, { ...filter, from: '2027-01-01' })).toHaveLength(0)
    expect(reportMissions(data, { ...filter, to: '2020-01-01' })).toHaveLength(0)
  })

  it('bấm vào thẻ thì hiện bảng nhiệm vụ', async () => {
    const user = open(staffPaths.reports)
    await user.click(screen.getByRole('button', { name: /Tổng nhiệm vụ/ }))
    expect(headers('Tổng nhiệm vụ')).toEqual(['Mã', 'Loại', 'Cánh đồng', 'Drone', 'Ngày tạo', 'Trạng thái'])
  })
})

describe('báo cáo quyết định DSS', () => {
  const none = { type: '', model: '', phase: '', from: '', to: '' } as const

  it('hai giai đoạn cộng lại bằng tổng; số override theo chiều khớp tổng override', () => {
    const total = dssReport(dssInRange(dssGroups, none, now))
    const parts = (['PLAN', 'PREFLIGHT'] as const).map(
      (phase) => dssReport(dssInRange(dssGroups, { ...none, phase }, now)).total,
    )
    expect(parts[0] + parts[1]).toBe(total.total)
    expect(total.directions.reduce((sum, row) => sum + row.count, 0)).toBe(total.overrides)
    const { fly, stop } = total.matrix
    expect(fly.good + fly.bad + stop.good + stop.bad + total.unlabelled).toBe(total.total)
  })

  it('có đủ bộ lọc và báo trống khi không có lượt nào', async () => {
    const user = open(staffPaths.dssReport)
    expect(screen.getByLabelText('UAV Profile')).toBeTruthy()
    expect(screen.getByLabelText('Giai đoạn')).toBeTruthy()
    await user.type(screen.getByLabelText('Đến ngày'), '2020-01-01')
    expect(document.body.textContent).toContain('Không có lượt đánh giá nào khớp bộ lọc')
  })
})

it('không còn khái niệm trạm drone ở menu, đội drone và lập kế hoạch', () => {
  for (const route of [
    staffPaths.home,
    '/staff/drones',
    '/staff/drones/d-t20p-1',
    '/staff/drones/d-t20p-1?muc=lich-su',
    staffPaths.logs,
    staffPaths.log('S8-014', 1),
    staffPaths.missionTicket('S8-014'),
  ]) {
    open(route)
    expect(document.body.textContent).not.toMatch(/trạm/i)
  }
  open('/staff/tram-drone')
  expect(screen.queryByRole('heading', { name: 'Trạm drone' })).toBeNull()
})
