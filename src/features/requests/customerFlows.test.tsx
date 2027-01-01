import type { ReactNode } from 'react'
import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useRoutes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { demoAccounts } from '@/auth/demoAccounts'
import { customerRoute } from '@/portals/customer/routes'
import { installLocalStorage, installMatchMedia, renderWorkspace } from '@/test/dom'
import { vnDate } from './dates'

vi.mock('@/motion/PageTransition', () => ({
  default: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}))

const Router = () => useRoutes([customerRoute])
const customer = demoAccounts.find((account) => account.roles.includes('CUSTOMER'))!
const open = (route: string) => {
  render(renderWorkspace(<Router />, { portal: 'customer', route, user: customer }))
  return userEvent.setup()
}
const click = (user: ReturnType<typeof userEvent.setup>, name: string | RegExp) =>
  user.click(screen.getByRole('button', { name }))

beforeEach(() => {
  installMatchMedia(true)
  installLocalStorage()
})

describe('dữ liệu của khách khác', () => {
  it.each([
    ['/customer/quan-ly-phieu/S8-018'],
    ['/customer/quan-ly-phieu/S8-018/sua'],
    ['/customer/quan-ly-phieu/S8-018/thay-doi'],
    ['/customer/phieu-canh-dong/FT-2026-0126'],
    ['/customer/phieu-canh-dong/FT-2026-0126/sua'],
  ])('mở thẳng %s thì báo không tìm thấy', (route) => {
    open(route)
    expect(screen.getByRole('heading', { name: 'Không tìm thấy phiếu' })).toBeTruthy()
    expect(document.body.textContent).not.toContain('Tân Lập')
  })

  it('không hiện trong danh sách và bản đồ', () => {
    open('/customer/khu-vuc-canh-tac')
    expect(screen.getAllByText('Cánh đồng số 3').length).toBeGreaterThan(0)
    expect(document.body.textContent).not.toContain('Tân Lập')
  })
})

describe('cánh đồng', () => {
  it('chỉ cánh đồng đang dùng có nút Sửa, Ngưng và mở phiếu điền sẵn', async () => {
    const user = open('/customer/khu-vuc-canh-tac')
    expect(screen.queryByRole('button', { name: 'Ngưng Ruộng cũ ven đường' })).toBeNull()
    await click(user, 'Ngưng Cánh đồng số 3')
    expect((screen.getByLabelText(/Tên phiếu/) as HTMLInputElement).value).toBe('Ngưng Cánh đồng số 3')
    await click(user, 'Gửi phiếu')
    expect(screen.getByText('Vui lòng nhập Lý do ngưng')).toBeTruthy()
    await user.type(screen.getByLabelText(/Lý do ngưng/), 'Đã bán đất')
    await click(user, 'Gửi phiếu')
    expect(screen.getByRole('heading', { name: 'Ngưng Cánh đồng số 3' })).toBeTruthy()
    expect(
      screen.getAllByText(new RegExp(`^FT-${new Date().toISOString().slice(0, 4)}-\\d{4}$`)).length,
    ).toBeGreaterThan(0)
  })

  it('đổi hành động thì xóa cánh đồng và đề xuất cũ', async () => {
    const user = open('/customer/phieu-canh-dong/moi?hanhDong=EDIT_FIELD&canhDong=CD-001')
    expect((screen.getByLabelText(/Tên cánh đồng/) as HTMLInputElement).value).toBe('Cánh đồng số 3')
    await user.click(screen.getByRole('radio', { name: 'Thêm cánh đồng' }))
    expect((screen.getByLabelText(/Tên cánh đồng/) as HTMLInputElement).value).toBe('')
    expect((screen.getByLabelText(/Tên phiếu/) as HTMLInputElement).value).toBe('')
  })

  it('không điền sẵn được cánh đồng của khách khác qua địa chỉ', () => {
    open('/customer/phieu-canh-dong/moi?hanhDong=EDIT_FIELD&canhDong=CD-005')
    expect(document.body.textContent).not.toContain('Tân Lập')
  })
})

describe('phiếu nhiệm vụ', () => {
  it('việc cần khách làm đứng đầu; lọc và tìm kiếm thu hẹp đúng, xóa lọc trả lại đủ', async () => {
    const user = open('/customer/quan-ly-phieu')
    const rows = () =>
      screen.queryAllByRole('link', { name: /S8-0/ }).map((row) => row.textContent?.match(/S8-\d+/)?.[0])
    expect(rows()).toEqual(['S8-023', 'S8-024', 'S8-022', 'S8-019', 'S8-025', 'S8-026', 'S8-021'])
    await click(user, 'Cần bạn xử lý 3')
    expect(rows()).toEqual(['S8-023', 'S8-024', 'S8-022'])
    await user.type(screen.getByRole('searchbox', { name: 'Tìm phiếu' }), 'ruộng sau nhà')
    expect(rows()).toEqual(['S8-022'])
    await user.type(screen.getByRole('searchbox', { name: 'Tìm phiếu' }), ' không có')
    expect(screen.getByText('Không có phiếu nào khớp')).toBeTruthy()
    await click(user, 'Xem tất cả phiếu')
    expect(rows()).toHaveLength(7)
  })

  it('sửa một ô chỉ gỡ báo lỗi của ô đó, và con trỏ về ô sai đầu tiên', async () => {
    const user = open('/customer/quan-ly-phieu/moi')
    await click(user, 'Rà soát và gửi')
    expect(screen.getByText('Vui lòng chọn Khung giờ')).toBeTruthy()
    expect(document.activeElement).toBe(screen.getByLabelText(/Tên phiếu/))
    await user.selectOptions(screen.getByLabelText(/^Loại nhiệm vụ/), 'Tưới cây')
    expect(screen.queryByText('Vui lòng chọn Loại nhiệm vụ')).toBeNull()
    expect(screen.getByText('Vui lòng chọn Khung giờ')).toBeTruthy()
  })

  it('mở từ một cánh đồng thì chọn sẵn và tự đặt tên; khách tự gõ tên thì giữ nguyên', async () => {
    const user = open('/customer/quan-ly-phieu/moi?canhDong=CD-001')
    const title = () => (screen.getByLabelText(/Tên phiếu/) as HTMLInputElement).value
    await user.selectOptions(screen.getByLabelText(/^Loại nhiệm vụ/), 'Tưới cây')
    expect(title()).toBe('Tưới cây Cánh đồng số 3')
    await user.clear(screen.getByLabelText(/Tên phiếu/))
    await user.type(screen.getByLabelText(/Tên phiếu/), 'Tên của tôi')
    await user.selectOptions(screen.getByLabelText(/^Loại nhiệm vụ/), 'Khảo sát cánh đồng')
    expect(title()).toBe('Tên của tôi')
  })

  it('không chọn sẵn được cánh đồng của khách khác qua địa chỉ', () => {
    open('/customer/quan-ly-phieu/moi?canhDong=CD-005')
    expect((screen.getByLabelText(/^Cánh đồng/) as HTMLSelectElement).value).toBe('')
  })

  it('tạo phiếu: báo thiếu, rà soát, quay lại sửa rồi gửi', async () => {
    const user = open('/customer/quan-ly-phieu/moi')
    await click(user, 'Rà soát và gửi')
    expect(screen.getByText('Vui lòng chọn Loại nhiệm vụ')).toBeTruthy()
    await user.selectOptions(screen.getByLabelText(/^Loại nhiệm vụ/), 'Tưới cây')
    await user.selectOptions(screen.getByLabelText(/^Cánh đồng/), 'CD-001')
    await user.clear(screen.getByLabelText(/Tên phiếu/))
    await user.type(screen.getByLabelText(/Tên phiếu/), 'Tưới đợt 2')
    fireEvent.change(screen.getByLabelText(/Ngày mong muốn/), { target: { value: vnDate(new Date(), 1) } })
    await user.click(screen.getByRole('radio', { name: /Ca sáng/ }))
    await user.type(screen.getByLabelText(/Cây trồng/), 'Lúa')
    await user.type(screen.getByLabelText(/Mục đích/), 'Giữ ẩm')
    await user.type(screen.getByLabelText(/Lượng nước/), '150')
    await user.type(screen.getByLabelText(/Nội dung yêu cầu/), 'Tưới đều')
    await click(user, 'Rà soát và gửi')
    expect(screen.getByRole('heading', { name: 'Rà soát trước khi gửi' })).toBeTruthy()
    expect(screen.getByText('150 lít')).toBeTruthy()
    await click(user, 'Quay lại chỉnh sửa')
    expect((screen.getByLabelText(/Tên phiếu/) as HTMLInputElement).value).toBe('Tưới đợt 2')
    await click(user, 'Rà soát và gửi')
    await click(user, 'Xác nhận gửi')
    expect(screen.getByRole('heading', { name: 'Tưới đợt 2' })).toBeTruthy()
    expect(screen.getAllByText('Đã gửi').length).toBeGreaterThan(0)
  })

  it('đồng ý thay đổi trên màn so sánh', async () => {
    const user = open('/customer/quan-ly-phieu/S8-024/thay-doi')
    expect(screen.getAllByText('Đề xuất đổi')).toHaveLength(1)
    await click(user, 'Đồng ý thay đổi')
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Đồng ý thay đổi' }))
    expect(screen.getByText(/Phiên bản 2 đang có hiệu lực/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Đồng ý thay đổi' })).toBeNull()
    expect(screen.getAllByText('Đề xuất đổi')).toHaveLength(1)
  })

  it('yêu cầu hủy phiếu đã tiếp nhận giữ nguyên trạng thái', async () => {
    const user = open('/customer/quan-ly-phieu/S8-025')
    await click(user, 'Yêu cầu hủy')
    await click(user, 'Gửi yêu cầu hủy')
    expect(screen.getByText('Vui lòng nhập lý do hủy')).toBeTruthy()
    await user.type(screen.getByLabelText(/Lý do hủy/), 'Đổi kế hoạch')
    await click(user, 'Gửi yêu cầu hủy')
    expect(screen.getByText(/Đang chờ Manager duyệt yêu cầu hủy/)).toBeTruthy()
    expect(screen.getByText('Đang xử lý', { selector: 'span' })).toBeTruthy()
  })
})

it('chuông mở phiếu với sẵn ô bổ sung ở đầu trang và giảm số chưa đọc', async () => {
  const user = open('/customer')
  await click(user, 'Thông báo, 3 chưa đọc')
  await click(user, /S8-022/)
  const step = within(screen.getByRole('region', { name: 'Bước tiếp theo' }))
  expect(step.getByText('Cần bạn bổ sung thông tin')).toBeTruthy()
  await user.type(step.getByLabelText(/Nội dung bổ sung/), 'Vào từ đường QL51')
  await user.click(step.getByRole('button', { name: 'Gửi bổ sung' }))
  expect(step.getByText('Đang chờ tiếp nhận')).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Thông báo, 2 chưa đọc' })).toBeTruthy()
})

it('trang chủ nêu đúng số việc cần làm và dẫn thẳng tới chỗ làm', () => {
  open('/customer')
  expect(screen.getByText('Bạn có 4 việc cần xử lý.')).toBeTruthy()
  expect(screen.getByRole('link', { name: /S8-024/ }).getAttribute('href')).toBe(
    '/customer/quan-ly-phieu/S8-024/thay-doi',
  )
})

it('số liệu nhanh khớp dữ liệu và dẫn tới đúng danh sách', () => {
  open('/customer')
  const metrics = within(screen.getByRole('region', { name: 'Số liệu nhanh' }))
  const links = metrics.getAllByRole('link').map((link) => [link.textContent, link.getAttribute('href')])
  expect(links).toEqual([
    ['Cần bạn xử lý4', '/customer#home-action'],
    ['Đang xử lý4', '/customer#home-working'],
    ['Nhiệm vụ đã kết thúc0', '/customer/quan-ly-phieu?nhom=done'],
    ['Diện tích đang sử dụng14.7 ha', '/customer/khu-vuc-canh-tac'],
  ])
})

it('menu dưới đáy sáng đúng mục đang xem', () => {
  open('/customer/phieu-canh-dong')
  const nav = within(screen.getByRole('navigation', { name: 'Điều hướng nhanh' }))
  expect(nav.getByRole('link', { name: /Phiếu cánh đồng/ }).getAttribute('aria-current')).toBe('page')
  expect(nav.getByRole('link', { name: /Tổng quan/ }).getAttribute('aria-current')).toBeNull()
})

it('khách dùng chung khung thanh bên và có đủ sáu mục', () => {
  open('/customer/khu-vuc-canh-tac')
  const sidebar = within(document.getElementById('workspace-navigation') as HTMLElement)
  const links = sidebar.getAllByRole('link', { hidden: true }).slice(1)
  expect(links.map((link) => link.getAttribute('href'))).toEqual([
    '/customer',
    '/customer/quan-ly-phieu',
    '/customer/phieu-canh-dong',
    '/customer/khu-vuc-canh-tac',
    '/customer/thoi-tiet',
    '/customer/ho-so',
  ])
  expect(links.filter((link) => link.getAttribute('aria-current') === 'page')).toHaveLength(1)
  expect(sidebar.getByRole('button', { name: /Đăng xuất/, hidden: true })).toBeTruthy()
})
