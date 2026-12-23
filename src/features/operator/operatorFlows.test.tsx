import type { ReactNode } from 'react'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useRoutes } from 'react-router-dom'
import { beforeEach, expect, it, vi } from 'vitest'
import { demoAccounts } from '@/auth/demoAccounts'
import { staffRoute } from '@/portals/staff/routes'
import { FleetProvider } from '@/store/FleetProvider'
import { installLocalStorage, installMatchMedia, renderWorkspace } from '@/test/dom'

vi.mock('@/motion/PageTransition', () => ({
  default: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}))

const Router = () => useRoutes([staffRoute])
const open = (route: string, role: 'OPERATOR' | 'MANAGER' = 'OPERATOR') => {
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
const confirm = (user: User, name: string) =>
  user.click(within(screen.getByRole('dialog')).getByRole('button', { name }))

beforeEach(() => {
  installMatchMedia(true)
  installLocalStorage()
})

it('Operator không mở được chuyến của người khác bằng cách gõ địa chỉ', () => {
  open('/staff/chuyen-bay/S8-017/1')
  expect(screen.getByText('Không có chuyến bay này')).toBeTruthy()
  open('/staff/chuyen-bay')
  expect(document.body.textContent).not.toContain('S8-017')
})

it('đi trọn một chuyến từ kiểm tra đến giao kết quả, Manager nhận được', async () => {
  const user = open('/staff/chuyen-bay/S8-027/1')
  await user.type(screen.getByLabelText(/^Mức pin/), '100')
  await click(user, 'Điền thời tiết mẫu')
  await click(user, 'Lưu và đánh giá')
  expect(screen.getByRole('alert').textContent).toContain('hai mục kiểm tra')
  for (const box of screen.getAllByRole('checkbox')) await user.click(box)
  await click(user, 'Lưu và đánh giá')

  await click(user, 'Xác nhận cất cánh')
  await confirm(user, 'Cất cánh')
  await click(user, 'Báo sự cố')
  await user.selectOptions(screen.getByLabelText(/Loại sự cố/), 'Thời tiết')
  await user.click(screen.getByRole('radio', { name: 'Nhẹ' }))
  await user.type(screen.getByLabelText(/Diễn biến/), 'Gió giật nhẹ')
  await confirm(user, 'Lưu sự cố')
  await click(user, 'Đã hạ cánh an toàn')
  await confirm(user, 'Đã hạ cánh')

  await user.click(screen.getByRole('radio', { name: 'Hoàn thành' }))
  await user.type(screen.getByLabelText(/Diện tích đã làm/), '1')
  await user.type(screen.getByLabelText(/Phần việc và kết quả khảo sát/), 'Quét hết ruộng')
  await click(user, 'Lưu kết quả')
  await click(user, /^Giao kết quả cho/)
  expect(screen.getByRole('heading', { name: 'Đã xong' })).toBeTruthy()

  open('/staff/log-bay/S8-027/1', 'MANAGER')
  expect(document.body.textContent).toContain('Quét hết ruộng')
  expect(document.body.textContent).toContain('Gió giật nhẹ')
})
