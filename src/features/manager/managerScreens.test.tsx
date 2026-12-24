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
import { droneLock, moveDrones, stationErrors, stationInput } from './stationRules'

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
const dialog = () => within(screen.getByRole('dialog'))

const now = new Date('2026-12-23T02:00:00.000Z')
const actor = { customerId: '', name: 'Trần Minh Quân', now: now.toISOString() }
const seed = () => seedRequests('KH-0381', 'Nguyễn Văn An', now, actor.name)

beforeEach(() => {
  installMatchMedia(true)
  installLocalStorage()
})

describe('bảng danh sách có đủ cột như prototype', () => {
  it.each([
    [staffPaths.stations, 'Danh sách trạm', ['Bán kính', 'Drone / sức chứa', 'Sẵn sàng', 'Điểm hạ', 'Trạng thái']],
    [staffPaths.logs, 'Danh sách log bay', ['Ngày và khung giờ', 'Drone', 'Operator', 'Trạng thái']],
    [staffPaths.overrides, 'Danh sách trường hợp', ['Ngày', 'DSS khuyến nghị', 'Quyết định', 'Kết luận']],
  ])('%s', (route, name, columns) => {
    open(route)
    expect(headers(name)).toEqual(expect.arrayContaining(columns))
  })

  it('role khác không vào được', () => {
    open(staffPaths.stations, 'OPERATOR')
    expect(screen.queryByRole('table', { name: 'Danh sách trạm' })).toBeNull()
  })
})

describe('gán, gỡ, chuyển drone', () => {
  it('chưa chọn gì thì chưa xác nhận được; gán xong thì drone nằm ở trạm', async () => {
    const user = open(staffPaths.station('ST-001'))
    await user.click(screen.getByRole('button', { name: 'Gán / gỡ drone' }))
    expect(dialog().getByText('Chưa chọn thao tác nào.')).toBeTruthy()
    const save = dialog().getByRole<HTMLButtonElement>('button', { name: 'Xác nhận' })
    expect(save.disabled).toBe(true)
    await user.click(dialog().getAllByRole('button', { name: /^Gán / })[0])
    expect(save.disabled).toBe(false)
    await user.click(save)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.body.textContent).toContain('Đã cập nhật 1 drone')
  })

  it('gỡ trước rồi mới gán nên trạm đang đầy vẫn đổi được', () => {
    const data = seed()
    const here = Object.keys(data.droneStations).filter((id) => data.droneStations[id] === 'ST-002')
    const leaving = here.find((id) => !droneLock(data, id))!
    data.stations.find((station) => station.id === 'ST-002')!.capacity = here.length
    const drone = (id: string) => ({ id, name: id })
    moveDrones(data, actor, [
      { drone: drone('d-t30-1'), to: 'ST-002' },
      { drone: drone(leaving), to: null },
    ])
    expect(data.droneStations['d-t30-1']).toBe('ST-002')
    expect(data.droneStations[leaving]).toBeNull()
    expect(() => moveDrones(data, actor, [])).toThrow('Chưa chọn')
  })
})

it('giờ hoạt động của trạm phải đủ hai đầu và đúng thứ tự', () => {
  const data = seed()
  const input = stationInput(data.stations[0])
  const hours = (value: string) => stationErrors(data, 'ST-001', { ...input, hours: value }).hours
  expect(hours('05:30–18:30')).toBeUndefined()
  expect(hours('')).toBeUndefined()
  expect(hours('05:30–')).toContain('đủ')
  expect(hours('18:00–06:00')).toContain('sau giờ mở')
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
