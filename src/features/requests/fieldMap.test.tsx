import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useRoutes } from 'react-router-dom'
import { beforeEach, expect, it, vi } from 'vitest'
import { demoAccounts } from '@/auth/demoAccounts'
import { addBoundaryPoint, type Point } from '@/features/operations/geometry'
import { customerRoute } from '@/portals/customer/routes'
import { installLocalStorage, installMatchMedia, renderWorkspace } from '@/test/dom'

vi.mock('@/motion/PageTransition', () => ({ default: ({ children }: React.PropsWithChildren) => children }))
const Router = () => useRoutes([customerRoute])
const customer = demoAccounts.find((account) => account.roles.includes('CUSTOMER'))!
beforeEach(() => {
  installMatchMedia(true)
  installLocalStorage()
})

it('chỉ hiện ranh giới của cánh đồng đang mở, ẩn khi bỏ chọn', async () => {
  const user = userEvent.setup()
  render(renderWorkspace(<Router />, { portal: 'customer', route: '/customer/khu-vuc-canh-tac', user: customer }))
  const map = screen.getByRole('img', { name: 'Bản đồ các cánh đồng của tôi' })
  const list = within(screen.getByRole('list', { name: 'Danh sách cánh đồng' }))
  expect(map.querySelectorAll('polygon')).toHaveLength(1)
  expect(within(map).getByText('Cánh đồng số 3', { selector: 'text' })).toBeTruthy()
  const second = list.getByRole('button', { name: /^Cánh đồng số 5/ })
  await user.click(second)
  expect(within(map).getByText('Cánh đồng số 5', { selector: 'text' })).toBeTruthy()
  expect(within(map).queryByText('Cánh đồng số 3')).toBeNull()
  await user.click(second)
  expect(map.querySelectorAll('polygon')).toHaveLength(0)
  await user.click(list.getByRole('button', { name: /^Ruộng sau nhà/ }))
  expect(screen.getByText('Cánh đồng này chưa có ranh giới.')).toBeTruthy()
  expect(map.querySelectorAll('polygon')).toHaveLength(0)
})

it('gỡ giao điểm giữa cạnh đầu và cạnh thứ ba, giữ nguyên hình lõm hợp lệ', () => {
  const a: Point = [105.73, 10.61]
  const b: Point = [105.739, 10.61]
  const c: Point = [105.739, 10.619]
  const d: Point = [105.73, 10.619]
  expect(addBoundaryPoint([a, c, b], d)).toEqual([a, b, c, d])
  const inside: Point = [105.736, 10.612]
  expect(addBoundaryPoint([a, b, inside], d)).toEqual([a, b, inside, d])
})

it('nối bốn góc theo chu vi khi chấm chéo và bỏ đúng đỉnh vừa chấm', async () => {
  const user = userEvent.setup()
  render(
    renderWorkspace(<Router />, {
      portal: 'customer',
      route: '/customer/phieu-canh-dong/moi?hanhDong=ADD_FIELD',
      user: customer,
    }),
  )
  const map = screen.getByRole('img', { name: /Bấm lên bản đồ/ })
  vi.spyOn(map, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 640, 320))
  const add = (clientX: number, clientY: number) => fireEvent.click(map, { clientX, clientY })
  add(120, 60)
  add(350, 60)
  add(120, 180)
  const line = () => map.querySelector('polyline')?.getAttribute('points')?.split(' ')
  await user.click(screen.getByRole('button', { name: 'Lưu nháp' }))
  expect(screen.getByText(/Bấm điểm 1 để khép ranh giới trước khi lưu/)).toBeTruthy()
  const triangle = line()
  expect(triangle).toHaveLength(3)
  const labels = () =>
    Array.from(map.querySelectorAll('text'))
      .map((node) => node.textContent)
      .filter((label) => /^\d+$/.test(label ?? ''))
  expect(labels()).toEqual(['1', '2', '3'])
  add(350, 180)
  expect(line()?.slice(0, 3)).toEqual(triangle)
  expect(labels()).toEqual(['1', '2', '3', '4'])
  fireEvent.click(within(map).getByText('1'))
  expect(line()).toBeUndefined()
  expect(labels()).toEqual([])
  expect(map.querySelector(':scope > polygon')?.getAttribute('points')?.split(' ')).toHaveLength(4)
  expect(screen.queryByText(/Đường ranh tự cắt/)).toBeNull()
  add(400, 200)
  expect(labels()).toEqual([])
  await user.click(screen.getByRole('button', { name: 'Bỏ đỉnh cuối' }))
  expect(line()?.sort()).toEqual(triangle?.sort())
  expect(labels()).toEqual(['1', '2', '3'])
  await user.click(screen.getByRole('button', { name: 'Vẽ lại' }))
  expect(labels()).toEqual([])
  add(100, 50)
  add(250, 50)
  fireEvent.click(within(map).getByText('1'))
  expect(labels()).toEqual(['1', '2'])
  add(310, 120)
  add(200, 190)
  add(80, 130)
  expect(labels()).toEqual(['1', '2', '3', '4', '5'])
  const outline = line()
  expect(outline).toHaveLength(5)
  fireEvent.click(within(map).getByText('1'))
  expect(labels()).toEqual([])
  expect(map.querySelector(':scope > polygon')?.getAttribute('points')?.split(' ')).toEqual(outline)
})
