import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { installMatchMedia, renderWorkspace } from '@/test/dom'
import { activateAccount } from '@/auth/activationApi'
import ActivationPage from './ActivationPage'

vi.mock('@/auth/activationApi', () => ({ activateAccount: vi.fn(async () => {}) }))

// GSAP cần layout thật; jsdom không có, nên bỏ phần hiệu ứng của khung đăng nhập.
vi.mock('@/motion/gsap', () => ({
  gsap: { matchMedia: () => ({ add: () => {}, revert: () => {} }), to: () => {} },
  useGSAP: () => {},
}))

const open = (hash: string) => {
  window.history.replaceState(null, '', `/kich-hoat${hash}`)
  render(renderWorkspace(<ActivationPage />))
}

describe('ActivationPage', () => {
  beforeEach(() => {
    installMatchMedia(true)
    vi.mocked(activateAccount).mockClear()
  })

  it('báo lỗi khi link thiếu mã kích hoạt', () => {
    open('')
    expect(screen.getByRole('alert').textContent).toContain('thiếu mã kích hoạt')
    expect(screen.queryByLabelText('Mật khẩu mới')).toBeNull()
  })

  it('xoá mã khỏi thanh địa chỉ ngay khi mở trang', () => {
    open('#token=bi-mat')
    expect(window.location.hash).toBe('')
    expect(screen.getByLabelText('Mật khẩu mới')).toBeTruthy()
  })

  it('chặn mật khẩu ngắn và hai mật khẩu không khớp', async () => {
    const user = userEvent.setup()
    open('#token=bi-mat')
    await user.type(screen.getByLabelText('Mật khẩu mới'), 'ngan')
    await user.type(screen.getByLabelText('Nhập lại mật khẩu'), 'ngan')
    await user.click(screen.getByRole('button', { name: 'Đặt mật khẩu' }))
    expect(screen.getByRole('alert').textContent).toContain('8 ký tự')

    await user.clear(screen.getByLabelText('Mật khẩu mới'))
    await user.type(screen.getByLabelText('Mật khẩu mới'), 'MatKhau@2026')
    await user.click(screen.getByRole('button', { name: 'Đặt mật khẩu' }))
    expect(screen.getByRole('alert').textContent).toContain('chưa khớp')
    expect(activateAccount).not.toHaveBeenCalled()
  })

  it('báo lỗi máy chủ, ví dụ link đã hết hạn', async () => {
    vi.mocked(activateAccount).mockRejectedValueOnce(new Error('Link đã hết hạn. Hãy nhờ quản trị viên gửi link mới.'))
    const user = userEvent.setup()
    open('#token=het-han')
    await user.type(screen.getByLabelText('Mật khẩu mới'), 'MatKhau@2026')
    await user.type(screen.getByLabelText('Nhập lại mật khẩu'), 'MatKhau@2026')
    await user.click(screen.getByRole('button', { name: 'Đặt mật khẩu' }))
    expect((await screen.findByRole('alert')).textContent).toContain('hết hạn')
  })

  it('đặt mật khẩu xong thì dẫn tới trang đăng nhập', async () => {
    const user = userEvent.setup()
    open('#token=bi-mat')
    await user.type(screen.getByLabelText('Mật khẩu mới'), 'MatKhau@2026')
    await user.type(screen.getByLabelText('Nhập lại mật khẩu'), 'MatKhau@2026')
    await user.click(screen.getByRole('button', { name: 'Đặt mật khẩu' }))
    expect(await screen.findByText(/Đã đặt mật khẩu/)).toBeTruthy()
    expect(activateAccount).toHaveBeenCalledWith('bi-mat', 'MatKhau@2026')
    expect(screen.getByRole('link', { name: /Đến trang đăng nhập/ }).getAttribute('href')).toBe('/dang-nhap')
  })
})
