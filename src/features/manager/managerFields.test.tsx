import type { ReactNode } from 'react'
import { act, cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useLocation, useRoutes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { demoAccounts } from '@/auth/demoAccounts'
import type { Point } from '@/features/operations/geometry'
import LiveFieldMap from '@/features/requests/components/LiveFieldMap'
import { staffRoute } from '@/portals/staff/routes'
import { FleetProvider } from '@/store/FleetProvider'
import { installLocalStorage, installMatchMedia, renderWorkspace } from '@/test/dom'

vi.mock('@/motion/PageTransition', () => ({
  default: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}))

const Router = () => {
  const { pathname, search } = useLocation()
  return (
    <>
      <output aria-label="địa chỉ trang">{pathname + search}</output>
      {useRoutes([staffRoute])}
    </>
  )
}
const manager = demoAccounts.find((item) => item.roles.includes('MANAGER'))!
const open = (query = '', permissions?: string[]) => {
  render(
    renderWorkspace(
      <FleetProvider>
        <Router />
      </FleetProvider>,
      {
        portal: 'staff',
        route: `/staff/khu-vuc-canh-tac${query}`,
        user: manager,
        ...(permissions && { permissions: permissions as never }),
      },
    ),
  )
  return userEvent.setup()
}
const list = () => within(screen.getByRole('list', { name: 'Danh sách cánh đồng' }))
const names = () =>
  list()
    .getAllByRole('button')
    .map((row) => row.querySelector('strong')!.textContent)
const at = () => screen.getByLabelText('địa chỉ trang').textContent

beforeEach(() => {
  installMatchMedia(true)
  installLocalStorage()
  vi.stubGlobal('scrollTo', vi.fn())
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('trang Cánh đồng của Manager', () => {
  it('chọn ở danh sách thì thông tin và phiếu của đúng cánh đồng đó hiện bên cạnh', async () => {
    const user = open()
    expect(screen.getByRole('region', { name: 'Cánh đồng số 3' })).toBeTruthy()
    await user.click(list().getByRole('button', { name: /Cánh đồng Tân Lập A/ }))
    const detail = within(screen.getByRole('region', { name: 'Cánh đồng Tân Lập A' }))
    expect(detail.getByText('6,3 ha')).toBeTruthy()
    expect(detail.getByRole('link', { name: /S8-029/ })).toBeTruthy()
    expect(detail.queryByRole('link', { name: /S8-019/ })).toBeNull()
    expect(list().getByRole('button', { current: true }).textContent).toContain('Cánh đồng Tân Lập A')
    expect(at()).toBe('/staff/khu-vuc-canh-tac?canhDong=CD-005')
  })

  it('tìm không cần gõ dấu, lọc được theo tình trạng, không khớp thì có nút xem tất cả', async () => {
    const user = open()
    const search = screen.getByRole('searchbox')
    await user.type(search, 'tan lap')
    expect(names()).toEqual(['Cánh đồng Tân Lập A'])
    await user.clear(search)
    await user.click(screen.getByRole('button', { name: /^Đã ngưng/ }))
    expect(names()).toEqual(['Lô 1 Phước Thiền', 'Ruộng cũ ven đường'])
    for (const name of [/^Sửa/, /^Ngưng/, 'Thời tiết']) expect(screen.queryByRole('button', { name })).toBeNull()
    await user.type(search, 'không có đâu')
    await user.click(screen.getByRole('button', { name: 'Xem tất cả cánh đồng' }))
    expect(names()).toHaveLength(7)
  })

  it('bấm sửa rồi hủy thì quay lại đúng cánh đồng đang xem', async () => {
    const user = open('?canhDong=CD-007')
    await user.click(screen.getByRole('button', { name: 'Sửa Lô 2 Phước Thiền' }))
    expect(at()).toBe('/staff/khu-vuc-canh-tac/CD-007/sua')
    await user.click(screen.getByRole('button', { name: 'Hủy' }))
    expect(screen.getByRole('region', { name: 'Lô 2 Phước Thiền' })).toBeTruthy()
  })

  it('ngưng cánh đồng mở hộp xác nhận của đúng cánh đồng', async () => {
    const user = open('?canhDong=CD-007')
    await user.click(screen.getByRole('button', { name: 'Ngưng Lô 2 Phước Thiền' }))
    expect(screen.getByRole('dialog', { name: /Ngưng Lô 2 Phước Thiền/ })).toBeTruthy()
  })

  it('chỉ có quyền xem thì không có nút thêm, sửa, ngưng, thời tiết', () => {
    open('', ['area:read'])
    expect(names()).toHaveLength(5)
    for (const name of [/^Thêm cánh đồng/, /^Sửa/, /^Ngưng/, 'Thời tiết'])
      expect(screen.queryByRole('button', { name })).toBeNull()
  })
})

describe('bản đồ nhiều cánh đồng', () => {
  const square = (x: number): Point[] => [
    [x, 10.79],
    [x + 0.001, 10.79],
    [x + 0.001, 10.791],
  ]
  const shapes = [
    { id: 'a', label: 'Ruộng A', polygon: square(106.95) },
    { id: 'b', label: 'Ruộng B', polygon: square(106.96) },
  ]

  it('hiện tên mọi cánh đồng, tên đè nhau thì ưu tiên cánh đồng đang chọn, bấm tên cũng chọn được', () => {
    const onSelect = vi.fn()
    const { container } = render(
      <LiveFieldMap
        card
        browse
        title="Bản đồ"
        center={[106.95, 10.79]}
        layer="street"
        shapes={shapes}
        selectedId="b"
        onSelect={onSelect}
      />,
    )
    const label = (name: string) =>
      [...container.querySelectorAll<HTMLElement>('.field-map-label')].find((item) => item.textContent === name)!
    expect(label('Ruộng A')).toBeTruthy()
    expect(label('Ruộng B').style.visibility).toBe('')
    act(() => label('Ruộng A').click())
    expect(onSelect).toHaveBeenCalledWith('a')
    expect(screen.getByRole('button', { name: 'Xem tất cả' })).toBeTruthy()
  })

  it('tên bị đè thì ẩn đi', () => {
    const box = vi
      .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
      .mockReturnValue({ left: 0, right: 50, top: 0, bottom: 20 } as DOMRect)
    const { container } = render(
      <LiveFieldMap
        card
        browse
        title="Bản đồ"
        center={[106.95, 10.79]}
        layer="street"
        shapes={shapes}
        selectedId="b"
      />,
    )
    const hidden = [...container.querySelectorAll<HTMLElement>('.field-map-label')].filter(
      (item) => item.style.visibility === 'hidden',
    )
    expect(hidden.map((item) => item.textContent)).toEqual(['Ruộng A'])
    box.mockRestore()
  })
})
