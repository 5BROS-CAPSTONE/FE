import type { ReactNode } from 'react'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useRoutes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { demoAccounts } from '@/auth/demoAccounts'
import { customerRoute } from '@/portals/customer/routes'
import { staffRoute } from '@/portals/staff/routes'
import { FleetProvider } from '@/store/FleetProvider'
import { installLocalStorage, installMatchMedia, renderWorkspace } from '@/test/dom'

vi.mock('@/motion/PageTransition', () => ({
  default: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}))

const Router = () => useRoutes([staffRoute, customerRoute])
const account = (role: 'MANAGER' | 'CUSTOMER') => demoAccounts.find((item) => item.roles.includes(role))!
const open = (route: string, role: 'MANAGER' | 'CUSTOMER' = 'MANAGER') => {
  cleanup()
  render(
    renderWorkspace(
      <FleetProvider>
        <Router />
      </FleetProvider>,
      { portal: role === 'MANAGER' ? 'staff' : 'customer', route, user: account(role) },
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

describe('khách và Manager dùng chung phiếu', () => {
  it('Manager yêu cầu bổ sung thì khách thấy ngay, ghi chú nội bộ thì không', async () => {
    let user = open('/staff/quan-ly-phieu/S8-020')
    const review = screen.queryByRole('button', { name: 'Mở xem xét' })
    if (review) {
      await user.click(review)
      await confirm(user, 'Xem xét')
    }
    await click(user, 'Tiếp nhận')
    await confirm(user, 'Tiếp nhận')
    expect(screen.getByRole('heading', { name: 'Lập kế hoạch bay' })).toBeTruthy()

    user = open('/staff/quan-ly-phieu/S8-020')
    await click(user, 'Giao người xử lý phiếu')
    await user.selectOptions(screen.getByLabelText(/Người xử lý phiếu/), 'Nguyễn Minh')
    await user.type(screen.getByLabelText(/Ghi chú bàn giao/), 'Khách khó tính')
    await confirm(user, 'Giao phiếu')
    expect(screen.queryByRole('button', { name: 'Hủy phiếu' })).toBeNull()
    await user.click(screen.getByRole('tab', { name: /Trao đổi/ }))
    expect(document.body.textContent).toContain('Khách khó tính')

    open('/customer/quan-ly-phieu/S8-020', 'CUSTOMER')
    expect(document.body.textContent).not.toContain('Khách khó tính')
    expect(document.body.textContent).not.toContain('Giao phiếu cho')
  })

  it('Manager giao phiếu rồi thu hồi về mình', async () => {
    const user = open('/staff/quan-ly-phieu/S8-029')
    await click(user, 'Giao người xử lý phiếu')
    await user.selectOptions(screen.getByLabelText(/Người xử lý phiếu/), 'Lê Hoàng Anh')
    await confirm(user, 'Giao phiếu')
    expect(document.body.textContent).toContain('không cần người nhận đồng ý')
    await click(user, 'Thu hồi về tôi')
    const dialog = within(screen.getByRole('dialog'))
    expect(dialog.getByText('Người xử lý hiện tại')).toBeTruthy()
    expect(dialog.getByText('Lê Hoàng Anh')).toBeTruthy()
    await confirm(user, 'Thu hồi')
    expect(dialog.getByRole('alert').textContent).toContain('Nhập lý do thu hồi')
    await user.type(dialog.getByLabelText(/Lý do thu hồi/), 'Tôi xử lý tiếp')
    await confirm(user, 'Thu hồi')
    expect(screen.queryByRole('button', { name: 'Thu hồi về tôi' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Giao người xử lý phiếu' })).toBeTruthy()
    expect(document.body.textContent).toContain('Thu hồi giao xử lý từ Lê Hoàng Anh')
  })

  it('phiếu lập thay ở dạng nháp thì khách chưa thấy, gửi rồi mới thấy', async () => {
    const user = open('/staff/phieu-canh-dong/moi')
    const customer = account('CUSTOMER')
    await user.selectOptions(screen.getByLabelText(/Lập phiếu thay cho/), customer.customerId!)
    await user.click(screen.getByRole('radio', { name: 'Ngưng cánh đồng' }))
    await user.selectOptions(screen.getByLabelText(/^Cánh đồng/), 'CD-001')
    const title = screen.getByLabelText(/Tên phiếu/)
    await user.clear(title)
    await user.type(title, 'Ngưng theo cuộc gọi')
    await user.type(screen.getByLabelText(/Lý do ngưng/), 'Đã bán đất')
    await click(user, 'Lưu nháp')
    const saved = localStorage.getItem('smartdronehub-requests-v5:demo')!

    open('/customer/phieu-canh-dong', 'CUSTOMER')
    expect(document.body.textContent).not.toContain('Ngưng theo cuộc gọi')

    localStorage.setItem('smartdronehub-requests-v5:demo', saved)
    const again = open('/staff/phieu-canh-dong')
    await again.click(screen.getByRole('link', { name: /Ngưng theo cuộc gọi/ }))
    await click(again, /^Gửi phiếu/)
    open('/customer/phieu-canh-dong?nhom=all', 'CUSTOMER')
    expect(document.body.textContent).toContain('Ngưng theo cuộc gọi')
  })
})

describe('lập kế hoạch', () => {
  it('đi hết bốn bước rồi đưa lên lịch', async () => {
    let user = open('/staff/quan-ly-phieu/S8-020')
    const review = screen.queryByRole('button', { name: 'Mở xem xét' })
    if (review) {
      await user.click(review)
      await confirm(user, 'Xem xét')
    }
    await click(user, 'Tiếp nhận')
    await confirm(user, 'Tiếp nhận')
    user = open('/staff/lap-ke-hoach/S8-020')
    await user.selectOptions(screen.getByLabelText(/Điểm cất cánh/), 'west')
    await user.selectOptions(screen.getByLabelText(/Điểm hạ cánh/), 'west')
    await click(user, 'Tiếp tục')
    await click(user, 'Tiếp tục')
    expect(screen.getByRole('alert').textContent).toContain('Vui lòng chọn khung giờ')
    await user.click(within(screen.getByRole('radiogroup', { name: 'Khung giờ' })).getAllByRole('radio')[0])
    await click(user, 'Tiếp tục')
    for (const name of ['Drone', 'Operator']) {
      const free = within(screen.getByRole('radiogroup', { name }))
        .getAllByRole('radio')
        .find((item) => !(item as HTMLInputElement).disabled)!
      await user.click(free)
    }
    await click(user, 'Tiếp tục')
    await click(user, 'Đưa lên lịch')
    await confirm(user, 'Xác nhận')
    expect(screen.getByRole('heading', { name: /^Chuyến 1/ })).toBeTruthy()
  })

  it('phiếu chưa tiếp nhận thì không mở được wizard', () => {
    open('/staff/lap-ke-hoach/S8-020')
    expect(document.body.textContent).toContain('Phiếu này không chờ bạn lập kế hoạch')
  })
})

it.each([
  ['/staff', 'Xin chào, Trần Minh Quân'],
  ['/staff/quan-ly-phieu', 'Phiếu nhiệm vụ'],
  ['/staff/phieu-canh-dong', 'Phiếu cánh đồng'],
  ['/staff/lap-ke-hoach', 'Lập kế hoạch bay'],
  ['/staff/log-bay', 'Log bay'],
  ['/staff/khu-vuc-canh-tac', 'Cánh đồng'],
  ['/staff/khu-vuc-canh-tac/CD-001/sua', 'Sửa Cánh đồng số 3'],
  ['/staff/bao-cao', 'Báo cáo vận hành'],
  ['/staff/quyet-dinh-dss', 'Quyết định DSS'],
  ['/staff/ra-soat-override', 'Rà soát override'],
])('mở %s', (route, name) => {
  open(route)
  expect(screen.getByRole('heading', { level: 1, name })).toBeTruthy()
})

it('chuông của Manager mở đúng chuyến bay, có đánh giá trước bay để duyệt', async () => {
  const user = open('/staff')
  await click(user, /^Thông báo/)
  await user.click(screen.getByRole('button', { name: /S8-016/ }))
  expect(screen.getByRole('heading', { name: 'Đánh giá trước bay (mẫu)' })).toBeTruthy()
  await click(user, 'Đồng ý cho bay')
  await user.type(screen.getByLabelText('Lưu ý cho Operator'), 'Bay thấp')
  await confirm(user, 'Đồng ý')
  expect(document.body.textContent).toContain('Phản hồi: Bay thấp')
})

it('chuyến đã bay hiện kết quả và sự cố, phiếu có phần rà soát sau bay', async () => {
  open('/staff/log-bay/S8-014/1')
  expect(screen.getByRole('heading', { name: 'Kết quả chuyến bay' })).toBeTruthy()
  expect(screen.getByRole('heading', { name: 'Sự cố trong chuyến bay' })).toBeTruthy()
  const user = open('/staff/quan-ly-phieu/S8-014')
  await user.click(screen.getByRole('tab', { name: /Kết quả/ }))
  expect(screen.getByRole('heading', { name: 'Rà soát sau bay' })).toBeTruthy()
})
