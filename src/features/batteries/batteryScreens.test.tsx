import type { ReactNode } from 'react'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useRoutes } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { demoAccounts } from '@/auth/demoAccounts'
import type { Permission } from '@/auth/model'
import { demoPermissionsFor } from '@/mocks/rolePermissions'
import { staffRoute } from '@/portals/staff/routes'
import { FleetProvider } from '@/store/FleetProvider'
import { installLocalStorage, installMatchMedia, renderWorkspace } from '@/test/dom'
import { SohTrend } from './components/SohVisuals'

vi.mock('@/motion/PageTransition', () => ({
  default: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}))

const Router = () => useRoutes([staffRoute])
const open = (route: string, role: 'TECHNICIAN' | 'MANAGER' = 'TECHNICIAN', extra: Permission[] = []) => {
  cleanup()
  render(
    renderWorkspace(
      <FleetProvider>
        <Router />
      </FleetProvider>,
      {
        portal: 'staff',
        route: `/staff/pin${route}`,
        user: demoAccounts.find((item) => item.roles.includes(role))!,
        permissions: [...demoPermissionsFor([role]), ...extra],
      },
    ),
  )
  return userEvent.setup()
}
const list = () => within(screen.getByRole('region', { name: 'Danh sách pin' }))

beforeEach(() => {
  installMatchMedia(true)
  installLocalStorage()
})
afterEach(cleanup)

it('lưới xếp pin theo dòng rồi mã, giữ cảnh báo cần đo lại; bấm thì mở khung, đóng thì về lưới', async () => {
  const user = open('')
  expect(screen.queryByRole('article')).toBeNull()
  const tiles = list().getAllByRole('link')
  expect(tiles).toHaveLength(7)
  expect(tiles.map((tile) => tile.querySelector('strong')?.textContent)).toEqual([
    'PIN-T20P-01',
    'PIN-T20P-02',
    'PIN-T20P-03',
    'PIN-T20P-04',
    'PIN-T25-01',
    'PIN-T25-02',
    'PIN-T30-04',
  ])
  expect(tiles[4].textContent).toBe('88%PIN-T25-01T25(2) · vị trí 1Agras T25Cần đo lại')
  await user.click(list().getByRole('link', { name: /PIN-T20P-03/ }))
  const sheet = screen.getByRole('article', { name: 'PIN-T20P-03' }).textContent
  expect(sheet).toContain('Chưa gắn')
  expect(sheet).not.toContain('SoH quá hạn')
  await user.click(screen.getByRole('button', { name: 'Đóng' }))
  expect(screen.queryByRole('article')).toBeNull()
})

it('đo lại SoH ngay tại chỗ: vòng chạy theo số đang nhập, lưu xong thì hết quá hạn', async () => {
  const user = open('/PIN-T25-01')
  await user.click(screen.getByRole('button', { name: 'Lưu bản đo' }))
  expect(screen.getByRole('alert')).toBeTruthy()
  fireEvent.change(screen.getByLabelText(/SoH \(%\)/), { target: { value: '86' } })
  expect(screen.getByRole('article').textContent).toContain('88% → 86%')
  await user.click(screen.getByRole('button', { name: 'Lưu bản đo' }))
  const sheet = screen.getByRole('article').textContent
  expect(sheet).toContain('Đã lưu SoH 86% cho PIN-T25-01.')
  expect(sheet).not.toContain('SoH quá hạn')
  expect(list().queryByText('Cần đo lại')).toBeNull()
})

it('bộ lọc trên địa chỉ vẫn dùng được và giữ nguyên khi chọn pin', async () => {
  const user = open('?tinhTrang=can-do')
  expect(list().getAllByRole('link')).toHaveLength(1)
  await user.click(list().getByRole('button', { name: /^Đang gắn/ }))
  const links = list().getAllByRole('link')
  expect(links).toHaveLength(5)
  await user.click(links[1])
  expect(list().getAllByRole('link')).toHaveLength(5)
  await user.type(list().getByRole('searchbox'), 'không có')
  await user.click(screen.getByRole('button', { name: 'Xem tất cả pin' }))
  expect(list().getAllByRole('link')).toHaveLength(7)
})

it('Manager được cấp quyền xem: thấy SoH và lịch sử, không có ô nhập hay nút thao tác', () => {
  open('/PIN-T25-01', 'MANAGER', ['battery:read'])
  expect(screen.getByRole('figure', { name: 'SoH theo thời gian' })).toBeTruthy()
  for (const name of ['Lưu bản đo', 'Chỉnh sửa', 'Ngưng sử dụng', 'Thêm pin', 'Cập nhật SoH'])
    expect(screen.queryByRole('button', { name })).toBeNull()
})

it('đang sửa pin thì khoá danh sách, hủy thì về đúng pin đó', async () => {
  const user = open('/PIN-T20P-01/sua')
  expect(list().queryAllByRole('link')).toEqual([])
  await user.click(screen.getByRole('button', { name: 'Hủy' }))
  expect(screen.getByRole('article', { name: 'PIN-T20P-01' })).toBeTruthy()
})

it('biểu đồ SoH: các bản đo cùng ngày không chồng lên nhau', () => {
  const reading = { date: '2026-12-01', source: 'MANUAL' as const, by: 'KTV' }
  const { container } = render(
    <SohTrend
      readings={[
        { ...reading, value: 90 },
        { ...reading, value: 92 },
        { ...reading, value: 95 },
      ]}
    />,
  )
  const places = [...container.querySelectorAll<HTMLElement>('i')].map((dot) => dot.style.left)
  expect(places).toEqual(['0%', '50%', '100%'])
})
