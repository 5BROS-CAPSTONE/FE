import type { ReactNode } from 'react'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useRoutes } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { demoAccounts } from '@/auth/demoAccounts'
import { staffRoute } from '@/portals/staff/routes'
import { FleetProvider } from '@/store/FleetProvider'
import { poseOf } from './dronePose'
import { installLocalStorage, installMatchMedia, renderWorkspace } from '@/test/dom'

vi.mock('@/motion/PageTransition', () => ({
  default: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}))

const Router = () => useRoutes([staffRoute])
const open = (route = '', role: 'TECHNICIAN' | 'MANAGER' = 'TECHNICIAN') => {
  cleanup()
  render(
    renderWorkspace(
      <FleetProvider>
        <Router />
      </FleetProvider>,
      {
        portal: 'staff',
        route: `/staff/drones${route}`,
        user: demoAccounts.find((item) => item.roles.includes(role))!,
      },
    ),
  )
  return userEvent.setup()
}
const list = () => within(screen.getByRole('region', { name: 'Danh sách drone' }))

beforeEach(() => {
  installMatchMedia(true)
  installLocalStorage()
})
afterEach(cleanup)

it('mở drone đầu theo dòng và tên, drone ngưng sử dụng đứng cuối', () => {
  open()
  const cards = list().getAllByRole('link')
  expect(cards.map((card) => card.querySelector('strong')?.textContent)).toEqual([
    'T20P(1)',
    'T20P(2)',
    'T20P(3)',
    'T25(1)',
    'T25(2)',
    'T30(1)',
    'T25(3)',
  ])
  expect(cards.at(-1)?.textContent).toContain('Ngưng sử dụng')
  expect(screen.getByRole('article', { name: 'T20P(1)' })).toBeTruthy()
})

it('đổi drone bằng thẻ hoặc mũi tên, bộ lọc vẫn giữ', async () => {
  const user = open('?tinhTrang=available')
  expect(list().getAllByRole('link')).toHaveLength(3)
  await user.click(list().getByRole('link', { name: /T20P\(3\)/ }))
  expect(screen.getByRole('article', { name: 'T20P(3)' })).toBeTruthy()
  // Hết danh sách thì mũi tên quay về drone đầu.
  await user.click(screen.getByRole('button', { name: 'Drone sau' }))
  expect(screen.getByRole('article', { name: 'T20P(1)' })).toBeTruthy()
  await user.click(screen.getByRole('button', { name: 'Drone trước' }))
  expect(screen.getByRole('article', { name: 'T20P(3)' })).toBeTruthy()
  expect(list().getAllByRole('link')).toHaveLength(3)
})

it('máy không vẽ được 3D thì báo và vẫn thao tác được với bộ pin', () => {
  open('/d-t20p-1')
  expect(document.body.textContent).toContain('Trình duyệt này không hiện được hình 3D.')
  expect(screen.getByRole('button', { name: 'Thay' })).toBeTruthy()
})

it.each([
  ['available', null, 'ready'],
  ['in-mission', null, 'flying'],
  ['unavailable', 'MAINTENANCE', 'repair'],
  ['unavailable', 'NO_BATTERY', 'waiting'],
  ['retired', null, 'retired'],
] as const)('dáng 3D của drone %s (%s) là %s', (status, unavailableKind, pose) => {
  expect(poseOf({ status, unavailableKind })).toBe(pose)
})

it('drone đã ngưng chỉ còn xem', () => {
  open('/d-t25-3')
  expect(screen.getByRole('article').textContent).toContain('Ngưng sử dụng')
  for (const name of ['Chỉnh sửa', 'Ngưng sử dụng', 'Gắn pin', 'Bắt đầu bảo trì', 'Chuyển Không khả dụng'])
    expect(screen.queryByRole('button', { name })).toBeNull()
})

it('Manager xem đủ thông tin, mở được nhiệm vụ, không có nút thao tác', () => {
  open('/d-t20p-1', 'MANAGER')
  const sheet = within(screen.getByRole('article', { name: 'T20P(1)' }))
  expect(sheet.getByRole('link', { name: 'S8-016' })).toBeTruthy()
  const buttons = sheet.getAllByRole('button').map((button) => button.getAttribute('aria-label') ?? button.textContent)
  expect(buttons).toEqual(['Drone trước', 'Drone sau'])
  expect(screen.queryByRole('button', { name: 'Thêm drone' })).toBeNull()
})

it('vị trí chưa có pin hiện ô trống để biết còn thiếu', () => {
  open('/d-t30-1')
  const slots = within(screen.getByRole('list', { name: 'Bộ pin' })).getAllByRole('listitem')
  expect(slots.map((slot) => slot.textContent)).toEqual(['Vị trí 1Chưa có pin'])
})

it('đang sửa drone thì khoá hàng drone, hủy thì về đúng drone đó', async () => {
  const user = open('/d-t20p-1/edit')
  expect(list().queryAllByRole('link')).toEqual([])
  await user.click(screen.getByRole('button', { name: 'Hủy' }))
  expect(screen.getByRole('article', { name: 'T20P(1)' })).toBeTruthy()
})
