import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { installMatchMedia, renderWorkspace } from '@/test/dom'
import { resetDemoStore } from './accountsApi'
import AccountsPage from './AccountsPage'

const openCreateDialog = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(screen.getByRole('button', { name: 'Cấp tài khoản' }))
  return screen.getByRole('dialog')
}

describe('AccountsPage', () => {
  beforeEach(() => {
    installMatchMedia(true)
    resetDemoStore()
  })

  it('hiện cả nhân viên và khách hàng, khách kèm tên khách hàng', async () => {
    render(renderWorkspace(<AccountsPage />))
    expect(await screen.findByText('admin@5bros.demo')).toBeTruthy()
    const row = screen.getByText('customer@5bros.demo').closest('tr') as HTMLElement
    expect(within(row).getByText('Khách hàng')).toBeTruthy()
    expect(within(row).getAllByText('Nguyễn Văn An')).toHaveLength(2)
  })

  it('chỉ hiện ô hồ sơ khách hàng khi chọn vai trò Khách hàng', async () => {
    const user = userEvent.setup()
    render(renderWorkspace(<AccountsPage />))
    await screen.findByText('admin@5bros.demo')

    const dialog = await openCreateDialog(user)
    await user.click(within(dialog).getByLabelText('Điều khiển drone'))
    expect(within(dialog).queryByLabelText('Tên khách hàng')).toBeNull()

    await user.click(within(dialog).getByLabelText('Khách hàng'))
    expect(within(dialog).getByLabelText('Tên khách hàng')).toBeTruthy()
    expect(within(dialog).getByLabelText('Số điện thoại')).toBeTruthy()
  })

  it('cấp tài khoản khách hàng không cần mật khẩu, rồi đưa link kích hoạt để gửi khách', async () => {
    const user = userEvent.setup()
    render(renderWorkspace(<AccountsPage />))
    await screen.findByText('admin@5bros.demo')

    const dialog = await openCreateDialog(user)
    await user.type(within(dialog).getByLabelText('Email'), 'htx@5bros.local')
    await user.type(within(dialog).getByLabelText('Họ và tên'), 'Lê Văn Bình')
    await user.click(within(dialog).getByLabelText('Khách hàng'))
    expect(within(dialog).queryByLabelText('Mật khẩu')).toBeNull()
    await user.type(within(dialog).getByLabelText('Tên khách hàng'), 'HTX Phú Thạnh')
    await user.type(within(dialog).getByLabelText('Số điện thoại'), '0901234567')
    await user.click(within(dialog).getByRole('button', { name: 'Cấp tài khoản' }))

    const linkDialog = await screen.findByRole('dialog', { name: /Link kích hoạt/ })
    const link = within(linkDialog).getByLabelText(/Link gửi cho htx@5bros.local/) as HTMLInputElement
    expect(link.value).toMatch(/\/kich-hoat#token=/)
    await user.click(within(linkDialog).getAllByRole('button', { name: 'Đóng' }).at(-1) as HTMLElement)

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    const row = (await screen.findByText('HTX Phú Thạnh · 0901234567')).closest('tr') as HTMLElement
    expect(within(row).getByText('Chờ kích hoạt')).toBeTruthy()
  })

  it('khách hàng không có nút đặt mật khẩu, chỉ có nút tạo link', async () => {
    const user = userEvent.setup()
    render(renderWorkspace(<AccountsPage />))
    const row = (await screen.findByText('customer@5bros.demo')).closest('tr') as HTMLElement
    expect(within(row).queryByRole('button', { name: 'Mật khẩu' })).toBeNull()

    await user.click(within(row).getByRole('button', { name: /Link/ }))
    const linkDialog = await screen.findByRole('dialog', { name: /Link kích hoạt/ })
    expect(within(linkDialog).getByText(/chỉ dùng một lần/)).toBeTruthy()

    const staffRow = screen.getByText('operator@5bros.demo').closest('tr') as HTMLElement
    expect(within(staffRow).getByRole('button', { name: 'Mật khẩu' })).toBeTruthy()
  })

  it('báo số điện thoại sai trước khi gọi máy chủ', async () => {
    const user = userEvent.setup()
    render(renderWorkspace(<AccountsPage />))
    await screen.findByText('admin@5bros.demo')

    const dialog = await openCreateDialog(user)
    await user.type(within(dialog).getByLabelText('Email'), 'sai-sdt@5bros.local')
    await user.type(within(dialog).getByLabelText('Họ và tên'), 'Sai Số')
    await user.click(within(dialog).getByLabelText('Khách hàng'))
    await user.type(within(dialog).getByLabelText('Số điện thoại'), 'goi-toi')
    await user.click(within(dialog).getByRole('button', { name: 'Cấp tài khoản' }))

    expect(within(dialog).getByText(/Số điện thoại chỉ gồm/)).toBeTruthy()
    expect(screen.getByRole('dialog')).toBeTruthy()
  })

  it('không cho đổi vai trò của tài khoản khách hàng', async () => {
    const user = userEvent.setup()
    render(renderWorkspace(<AccountsPage />))
    const row = (await screen.findByText('customer@5bros.demo')).closest('tr') as HTMLElement

    await user.click(within(row).getByRole('button', { name: 'Vai trò' }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByText(/không đổi sang vai trò nhân viên/)).toBeTruthy()
    expect(within(dialog).queryByRole('button', { name: 'Lưu vai trò' })).toBeNull()
  })

  it('nhân viên không được chọn vai trò Khách hàng khi đổi vai trò', async () => {
    const user = userEvent.setup()
    render(renderWorkspace(<AccountsPage />))
    const row = (await screen.findByText('operator@5bros.demo')).closest('tr') as HTMLElement

    await user.click(within(row).getByRole('button', { name: 'Vai trò' }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).queryByLabelText('Khách hàng')).toBeNull()
    expect(within(dialog).getByLabelText('Kỹ thuật viên bảo trì')).toBeTruthy()
  })

  it('chặn gửi khi chưa chọn vai trò, và không đóng hộp thoại', async () => {
    const user = userEvent.setup()
    render(renderWorkspace(<AccountsPage />))
    await screen.findByText('admin@5bros.demo')

    const dialog = await openCreateDialog(user)
    await user.type(within(dialog).getByLabelText('Email'), 'moi@5bros.local')
    await user.type(within(dialog).getByLabelText('Họ và tên'), 'Người Mới')
    await user.type(within(dialog).getByLabelText('Mật khẩu'), 'MatKhau@123')
    await user.click(within(dialog).getByRole('button', { name: 'Cấp tài khoản' }))

    expect(within(dialog).getByText('Chọn một vai trò.')).toBeTruthy()
    expect(screen.getByRole('dialog')).toBeTruthy()
  })

  it('báo mật khẩu quá ngắn trước khi gọi máy chủ', async () => {
    const user = userEvent.setup()
    render(renderWorkspace(<AccountsPage />))
    await screen.findByText('admin@5bros.demo')

    const dialog = await openCreateDialog(user)
    await user.type(within(dialog).getByLabelText('Email'), 'moi@5bros.local')
    await user.type(within(dialog).getByLabelText('Họ và tên'), 'Người Mới')
    await user.type(within(dialog).getByLabelText('Mật khẩu'), 'ngan')
    await user.click(within(dialog).getByLabelText('Quản lý vận hành'))
    await user.click(within(dialog).getByRole('button', { name: 'Cấp tài khoản' }))

    // Khớp nguyên văn: phần ghi chú phía dưới cũng nhắc tới số 8 ký tự.
    expect(within(dialog).getByText('Mật khẩu cần ít nhất 8 ký tự.')).toBeTruthy()
  })

  it('chỉ giữ một vai trò: chọn vai trò sau thì bỏ vai trò trước', async () => {
    const user = userEvent.setup()
    render(renderWorkspace(<AccountsPage />))
    await screen.findByText('admin@5bros.demo')

    const dialog = await openCreateDialog(user)
    await user.click(within(dialog).getByLabelText('Quản lý vận hành'))
    await user.click(within(dialog).getByLabelText('Điều khiển drone'))

    expect((within(dialog).getByLabelText('Điều khiển drone') as HTMLInputElement).checked).toBe(true)
    expect((within(dialog).getByLabelText('Quản lý vận hành') as HTMLInputElement).checked).toBe(false)
  })

  it('cấp tài khoản xong thì đóng hộp thoại và hiện trong danh sách', async () => {
    const user = userEvent.setup()
    render(renderWorkspace(<AccountsPage />))
    await screen.findByText('admin@5bros.demo')

    const dialog = await openCreateDialog(user)
    await user.type(within(dialog).getByLabelText('Email'), 'phicong@5bros.local')
    await user.type(within(dialog).getByLabelText('Họ và tên'), 'Trần Phi Công')
    await user.type(within(dialog).getByLabelText('Mật khẩu'), 'BayCao@2026')
    await user.click(within(dialog).getByLabelText('Điều khiển drone'))
    await user.click(within(dialog).getByRole('button', { name: 'Cấp tài khoản' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(await screen.findByText(/Đã cấp tài khoản cho phicong@5bros.local/)).toBeTruthy()
    expect(await screen.findByText('phicong@5bros.local')).toBeTruthy()
  })

  it('từ chối email trùng và giữ hộp thoại để sửa lại', async () => {
    const user = userEvent.setup()
    render(renderWorkspace(<AccountsPage />))
    await screen.findByText('admin@5bros.demo')

    const dialog = await openCreateDialog(user)
    await user.type(within(dialog).getByLabelText('Email'), 'admin@5bros.demo')
    await user.type(within(dialog).getByLabelText('Họ và tên'), 'Trùng Email')
    await user.type(within(dialog).getByLabelText('Mật khẩu'), 'MatKhau@123')
    await user.click(within(dialog).getByLabelText('Quản lý vận hành'))
    await user.click(within(dialog).getByRole('button', { name: 'Cấp tài khoản' }))

    expect(await screen.findByText(/đã được cấp cho một tài khoản khác/)).toBeTruthy()
    expect(screen.getByRole('dialog')).toBeTruthy()
  })
})
