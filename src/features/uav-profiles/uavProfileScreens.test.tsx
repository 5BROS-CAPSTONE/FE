import type { ReactNode } from 'react'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useRoutes } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { demoAccounts } from '@/auth/demoAccounts'
import { demoPermissionsFor } from '@/mocks/rolePermissions'
import { seedFleet } from '@/mocks/data'
import { staffRoute } from '@/portals/staff/routes'
import { FleetProvider } from '@/store/FleetProvider'
import { installLocalStorage, installMatchMedia, renderWorkspace } from '@/test/dom'
import { WeightBar } from './components/SpecVisuals'
import { specChanges } from './profileFields'

vi.mock('@/motion/PageTransition', () => ({
  default: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}))

type Role = 'EXPERT' | 'TECHNICIAN' | 'MANAGER'
const Router = () => useRoutes([staffRoute])
const open = (route: string, role: Role = 'EXPERT') => {
  cleanup()
  render(
    renderWorkspace(
      <FleetProvider>
        <Router />
      </FleetProvider>,
      {
        portal: 'staff',
        route: `/staff/uav-profiles${route}`,
        user: demoAccounts.find((item) => item.roles.includes(role))!,
        permissions: demoPermissionsFor([role]),
      },
    ),
  )
  return userEvent.setup()
}
const change = (label: RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })

beforeEach(() => {
  installMatchMedia(true)
  installLocalStorage()
})
afterEach(cleanup)

it.each<[Role, boolean]>([
  ['EXPERT', true],
  ['TECHNICIAN', true],
  ['MANAGER', false],
])('%s: cùng một trang chi tiết, nút sửa và ngưng theo quyền', (role, edits) => {
  open('/p-t25', role)
  expect(screen.getByRole('list', { name: 'Khối lượng khi cất cánh' })).toBeTruthy()
  expect(!!screen.queryByRole('button', { name: 'Chỉnh sửa' })).toBe(edits)
  expect(!!screen.queryByRole('button', { name: 'Ngưng sử dụng' })).toBe(edits)
  // Xem drone là quyền riêng, Expert không có.
  expect(!!screen.queryByRole('link', { name: 'T25(1)' })).toBe(role !== 'EXPERT')
})

it('chọn dòng bên trái thì thông số bên phải đổi theo, tìm được theo tên', async () => {
  const user = open('')
  const picker = within(screen.getByRole('navigation', { name: 'Các dòng drone' }))
  expect(screen.getByRole('article', { name: 'Agras T20P' })).toBeTruthy()
  await user.click(picker.getByRole('link', { name: /Agras T30/ }))
  expect(screen.getByRole('article').textContent).toContain('Hãng không công bố')
  expect(picker.getByRole('link', { name: /Agras T30/ }).getAttribute('aria-current')).toBe('true')
  await user.type(picker.getByRole('searchbox'), 't50')
  expect(picker.getAllByRole('link')).toHaveLength(1)
})

it('lịch sử ghi rõ từng bản đã đổi gì', () => {
  open('/p-t20p')
  expect(document.body.textContent).toContain('Thời gian bay tối đa: 15.5 phút → 14.5 phút')
  const [{ specs }] = seedFleet(new Date(), 'KTV').profiles[0].versions
  expect(specChanges(specs, specs)).toEqual([])
  expect(specChanges(specs, { ...specs, batteryEnergyWh: null, capabilities: ['SURVEY'] })).toEqual([
    { label: 'Năng lượng pin', from: '679 Wh', to: 'Hãng không công bố' },
    { label: 'Năng lực', from: 'Phun thuốc, Rải hạt/phân', to: 'Khảo sát/chụp ảnh' },
  ])
})

it('form tạo mới: hình xem trước chỉ hiện khi số hợp lệ', () => {
  open('/new')
  const preview = () => document.querySelector('.weight-bar')
  change(/Khối lượng rỗng/, '25')
  change(/Tải trọng tối đa/, '20')
  change(/MTOW/, '20')
  expect(preview()).toBeNull()
  change(/MTOW/, '52')
  expect(preview()!.textContent).toContain('Còn lại đến MTOW7 kg')
  expect(document.body.textContent).toContain('3/12 trường bắt buộc đã nhập')
})

it('form sửa: đếm mục đã đổi, khoá danh sách để không mất phần đang nhập, có nút quay lại', async () => {
  const user = open('/p-t25/edit')
  const picker = within(screen.getByRole('navigation', { name: 'Các dòng drone' }))
  expect(picker.queryAllByRole('link')).toEqual([])
  expect(document.body.textContent).toContain('Chưa đổi mục nào')
  change(/Tải trọng tối đa/, '18')
  expect(document.body.textContent).toContain('Đã đổi 1 mục')
  await user.click(screen.getByRole('button', { name: 'Hủy' }))
  expect(screen.getByRole('article', { name: 'Agras T25' }).textContent).toContain('20 kg')
})

it('rỗng cộng tải lớn hơn MTOW thì báo phần vượt', () => {
  render(<WeightBar emptyWeightKg={30} maxPayloadKg={25.5} mtowKg={50} />)
  expect(document.body.textContent).toContain('vượt MTOW 5.5 kg')
})
