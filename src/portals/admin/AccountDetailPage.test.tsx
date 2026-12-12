import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import { installMatchMedia, renderWorkspace } from '@/test/dom'
import { resetDemoStore } from './accountsApi'
import AccountDetailPage from './AccountDetailPage'
import AccountsPage from './AccountsPage'

const openDetail = (id: string) =>
  render(
    renderWorkspace(
      <Routes>
        <Route path="/admin/tai-khoan" element={<AccountsPage />} />
        <Route path="/admin/tai-khoan/:id" element={<AccountDetailPage />} />
      </Routes>,
      { route: `/admin/tai-khoan/${id}` },
    ),
  )

describe('AccountDetailPage', () => {
  beforeEach(() => {
    installMatchMedia(true)
    resetDemoStore()
  })

  it('hiện thông tin, quyền theo vai trò và cổng được vào của nhân viên', async () => {
    openDetail('demo-technician')
    expect(await screen.findByRole('heading', { name: 'Võ Minh Thành' })).toBeTruthy()
    expect(screen.getByText('technician@5bros.demo', { selector: 'p' })).toBeTruthy()
    expect(screen.getByText('demo-technician')).toBeTruthy()
    expect(screen.getByText('4 quyền')).toBeTruthy()
    const portals = screen.getByRole('heading', { name: 'Cổng được vào' }).closest('section') as HTMLElement
    const staff = within(portals).getByText('Cổng nhân viên').closest('li') as HTMLElement
    expect(within(staff).getByText('Được vào')).toBeTruthy()
    const admin = within(portals).getByText('Cổng quản trị').closest('li') as HTMLElement
    expect(within(admin).getByText('Không')).toBeTruthy()
  })

  it('khách hàng có hồ sơ khách và nút link thay cho nút mật khẩu', async () => {
    openDetail('demo-customer')
    expect(await screen.findByRole('heading', { name: 'Hồ sơ khách hàng' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Mật khẩu' })).toBeNull()
    expect(screen.getByRole('button', { name: /Link/ })).toBeTruthy()
    expect(screen.getByText(/Khách hàng không có quyền nội bộ/)).toBeTruthy()
  })

  it('khóa tài khoản ngay trên màn chi tiết', async () => {
    const user = userEvent.setup()
    openDetail('demo-operator')
    await screen.findByRole('heading', { name: 'Phạm Quốc Huy' })
    await user.click(screen.getByRole('button', { name: 'Khóa' }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Khóa tài khoản' }))
    expect(await screen.findByText('Đã khóa operator@5bros.demo.')).toBeTruthy()
    expect(await screen.findByRole('button', { name: 'Mở khóa' })).toBeTruthy()
    expect(screen.getByText('Tài khoản đang khóa nên không vào được cổng nào.')).toBeTruthy()
  })

  it('báo không tìm thấy khi mã tài khoản sai', async () => {
    openDetail('khong-co')
    expect(await screen.findByText('Không tìm thấy tài khoản')).toBeTruthy()
    expect(screen.getByRole('link', { name: /Danh sách tài khoản/ })).toBeTruthy()
  })

  it('từ danh sách bấm Xem để mở chi tiết', async () => {
    const user = userEvent.setup()
    render(
      renderWorkspace(
        <Routes>
          <Route path="/admin/tai-khoan" element={<AccountsPage />} />
          <Route path="/admin/tai-khoan/:id" element={<AccountDetailPage />} />
        </Routes>,
        { route: '/admin/tai-khoan' },
      ),
    )
    const row = (await screen.findByText('expert@5bros.demo')).closest('tr') as HTMLElement
    await user.click(within(row).getByRole('button', { name: 'Xem' }))
    expect(await screen.findByRole('heading', { name: 'Lê Hoàng Anh' })).toBeTruthy()
  })
})
