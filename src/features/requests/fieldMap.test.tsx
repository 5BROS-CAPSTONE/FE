import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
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

it('mỗi thẻ vẽ đúng ranh giới của ruộng mình, ruộng chưa có ranh giới thì chỉ có điểm', async () => {
  // jsdom không tính kích thước, mà Leaflet cần khung thật mới vẽ được hình.
  const width = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(400)
  const height = vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(320)
  render(renderWorkspace(<Router />, { portal: 'customer', route: '/customer/khu-vuc-canh-tac', user: customer }))
  const shape = async (name: string) => {
    const map = await screen.findByRole('region', { name: `Bản đồ ${name}` })
    const paths = () => map.querySelectorAll('.leaflet-overlay-pane path')
    // Khung bản đồ vào DOM trước, Leaflet vẽ ranh giới sau đó trong useEffect.
    await waitFor(() => expect(paths()).toHaveLength(1))
    return paths()[0].getAttribute('d') ?? ''
  }
  const first = await shape('Cánh đồng số 3')
  const second = await shape('Cánh đồng số 5')
  // Đa giác khép kín bằng "z"; điểm tham chiếu là hình tròn nên không có.
  expect(first).toMatch(/z$/)
  expect(second).toMatch(/z$/)
  expect(first).not.toBe(second)
  expect(await shape('Ruộng sau nhà')).not.toMatch(/z$/)
  width.mockRestore()
  height.mockRestore()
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
