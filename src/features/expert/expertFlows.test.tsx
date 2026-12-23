import type { ReactNode } from 'react'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useRoutes } from 'react-router-dom'
import { beforeEach, expect, it, vi } from 'vitest'
import { demoAccounts } from '@/auth/demoAccounts'
import type { AppRole } from '@/auth/model'
import { staffRoute } from '@/portals/staff/routes'
import { FleetProvider } from '@/store/FleetProvider'
import { installLocalStorage, installMatchMedia, renderWorkspace } from '@/test/dom'

vi.mock('@/motion/PageTransition', () => ({
  default: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}))

const Router = () => useRoutes([staffRoute])
const open = (route: string, role: AppRole = 'EXPERT') => {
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
type User = ReturnType<typeof userEvent.setup>
const click = (user: User, name: string | RegExp) => user.click(screen.getByRole('button', { name }))
const dialog = () => within(screen.getByRole('dialog'))
const confirm = (user: User, name: string) => user.click(dialog().getByRole('button', { name }))
const text = () => document.body.textContent

beforeEach(() => {
  installMatchMedia(true)
  installLocalStorage()
})

it('gửi ý kiến rồi phiếu về Manager, Manager đọc được ý kiến', async () => {
  const user = open('/staff/nhiem-vu/S8-030')
  await click(user, 'Gửi ý kiến và trả Manager')
  await user.type(dialog().getByRole('textbox'), 'Giới hạn tốc độ 5 m/s')
  await confirm(user, 'Gửi và trả phiếu')
  expect(screen.queryByRole('button', { name: 'Gửi ý kiến và trả Manager' })).toBeNull()
  expect(text()).toContain('Đã gửi ý kiến cho Manager')
  open('/staff/quan-ly-phieu/S8-030', 'MANAGER')
  expect(text()).toContain('Expert gửi ý kiến và trả Manager')
})

it('phiếu không giao cho mình thì không mở được', () => {
  open('/staff/nhiem-vu/S8-023')
  expect(text()).toContain('Phiếu này không được giao cho bạn')
})

it('thêm luật, chạy thử rồi bật', async () => {
  const user = open('/staff/luat-an-toan/moi')
  await click(user, 'Lưu luật')
  expect(screen.getAllByRole('alert')[0].textContent).toContain('Còn 4 chỗ')
  await user.type(screen.getByLabelText(/Mã luật/), 'sr-dist-09')
  await user.type(screen.getByLabelText(/Tên luật/), 'Bay xa')
  await user.selectOptions(screen.getByLabelText(/Số liệu cần xét/), 'DISTANCE')
  await user.type(screen.getByLabelText(/^Giới hạn(?! lấy)/), '5')
  await user.type(screen.getByLabelText(/Câu hiển thị/), 'Quãng đường quá dài')
  expect(text()).toContain('Quãng đường > 5 km')
  await click(user, 'Lưu luật')
  expect(screen.getByRole('heading', { name: 'Bay xa' })).toBeTruthy()
  expect(text()).toContain('Đang tắt')

  await click(user, 'Chạy thử')
  await click(user, 'Chạy thử')
  expect(text()).toContain('Đánh giá đã xét')
  await click(user, 'Bật luật')
  await user.type(dialog().getByLabelText(/Lý do bật/), 'Đã chạy thử')
  await confirm(user, 'Bật luật')
  open('/staff/luat-an-toan/SR-DIST-09')
  expect(text()).toContain('Đang bật')
  expect(text()).toContain('Lý do: Đã chạy thử')
})

it('sửa ngưỡng theo đề xuất của Manager thì đề xuất được đánh dấu xong', async () => {
  const user = open('/staff/ra-soat-override/DSS-0031', 'MANAGER')
  await user.selectOptions(screen.getByLabelText(/^Kết luận/), 'THRESHOLD_ISSUE')
  await user.type(screen.getByLabelText(/Đề xuất chỉnh/), 'Hạ ngưỡng bay')
  await user.type(screen.getByLabelText(/Ghi chú rà soát/), 'Điểm sát ngưỡng')
  await click(user, 'Lưu kết luận')
  expect(text()).toContain('đang chờ Expert xem')

  const expert = open('/staff/ra-soat-override/DSS-0031')
  await click(expert, 'Sửa bộ ngưỡng TH-SPRAY')
  expect(text()).toContain('Đề xuất từ DSS-0031')
  const fly = screen.getByLabelText(/Có thể bay từ/)
  await expert.clear(fly)
  await expert.type(fly, '0.74')
  await click(expert, 'Lưu thành v3')
  open('/staff/ra-soat-override/DSS-0031')
  expect(text()).toContain('Đã sửa bộ ngưỡng TH-SPRAY')
  expect(screen.queryByRole('button', { name: 'Không cần sửa' })).toBeNull()
})

it('thêm hành động bay có điều kiện', async () => {
  const user = open('/staff/bay-co-dieu-kien')
  await click(user, 'Thêm hành động')
  await user.type(dialog().getByLabelText(/Tên hành động/), 'Bay thấp hơn')
  await confirm(user, 'Thêm hành động')
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(text()).toContain('Bay thấp hơn')
})
