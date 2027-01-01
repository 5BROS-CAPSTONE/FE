import type { ReactNode } from 'react'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import AppLayout from '@/components/layout/AppLayout'
import LoginForm from '@/auth/LoginForm'
import PublicSettingsProvider from '@/settings/PublicSettingsProvider'
import { readDemoSettings, writeDemoSettings } from '@/settings/demoSettings'
import { installLocalStorage, installMatchMedia, renderWorkspace } from '@/test/dom'
import { resetPreviewStore } from './adminPreview'
import AuditLogPage from './AuditLogPage'
import SystemSettingsPage from './SystemSettingsPage'
import { draftErrors, toDraft } from './systemSettingsApi'

// GSAP cần layout thật; jsdom không có nên bỏ qua hiệu ứng chuyển trang.
vi.mock('@/motion/PageTransition', () => ({
  default: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}))

const slide = (label: string, value: string) =>
  fireEvent.change(screen.getByRole('slider', { name: label }), { target: { value } })

beforeEach(() => {
  installMatchMedia(true)
  installLocalStorage()
  resetPreviewStore()
})
afterEach(() => vi.unstubAllGlobals())

describe('Cấu hình hệ thống', () => {
  it('lưu khi có lý do, hiện trước và sau, rồi ghi vào nhật ký', async () => {
    const user = userEvent.setup()
    const { unmount } = render(renderWorkspace(<SystemSettingsPage />))
    await screen.findByRole('slider', { name: 'Thời gian giữ đăng nhập' })
    expect(screen.queryByRole('button', { name: 'Lưu thay đổi' })).toBeNull()

    slide('Thời gian giữ đăng nhập', '8')
    expect(screen.getByText('1 thay đổi chưa lưu')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByText('12 giờ')).toBeTruthy()
    expect(within(dialog).getByText('8 giờ')).toBeTruthy()

    await user.click(within(dialog).getByRole('button', { name: 'Lưu' }))
    expect(within(dialog).getByText('Nhập lý do thay đổi.')).toBeTruthy()
    expect(readDemoSettings().sessionHours).toBe(12)

    await user.type(within(dialog).getByLabelText(/^Lý do thay đổi/), 'Rút ngắn phiên')
    await user.click(within(dialog).getByRole('button', { name: 'Lưu' }))
    expect(await screen.findByText(/Đã lưu cấu hình/)).toBeTruthy()
    expect(readDemoSettings()).toMatchObject({ sessionHours: 8, version: 1 })
    unmount()

    render(renderWorkspace(<AuditLogPage />))
    const row = (await screen.findByRole('button', { name: /đổi cấu hình hệ thống/ })).closest('li') as HTMLElement
    await user.click(within(row).getByRole('button', { name: /đổi cấu hình hệ thống/ }))
    expect(within(row).getByText('Rút ngắn phiên')).toBeTruthy()
  })

  it('không chỉnh được số ra ngoài mức cho phép, và hoàn tác trả lại giá trị đang dùng', async () => {
    const user = userEvent.setup()
    render(renderWorkspace(<SystemSettingsPage />))
    const slider = (await screen.findByRole('slider', { name: 'Số lần sai mật khẩu cho phép' })) as HTMLInputElement
    expect([slider.min, slider.max]).toEqual(['3', '10'])
    const less = screen.getByRole('button', { name: 'Giảm số lần sai mật khẩu cho phép' }) as HTMLButtonElement
    await user.click(less)
    await user.click(less)
    expect(slider.value).toBe('3')
    expect(less.disabled).toBe(true)
    expect(screen.getByText('Trước: 5 lần')).toBeTruthy()

    await user.click(screen.getByRole('button', { name: 'Hoàn tác' }))
    expect(slider.value).toBe('5')
    expect(screen.queryByText('Trước: 5 lần')).toBeNull()
  })

  it('gõ thẳng được con số, sai mức thì báo ngay và không cho lưu', async () => {
    const user = userEvent.setup()
    render(renderWorkspace(<SystemSettingsPage />))
    const input = (await screen.findByRole('textbox', { name: 'Hạn của link kích hoạt, gõ số' })) as HTMLInputElement
    await user.clear(input)
    await user.type(input, '200')
    expect(screen.getByText('Nhập số nguyên từ 1 đến 168 giờ.')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(input)

    await user.clear(input)
    await user.type(input, '4a8')
    expect(input.value).toBe('48')
    expect((screen.getByRole('slider', { name: 'Hạn của link kích hoạt' }) as HTMLInputElement).value).toBe('48')
    await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }))
    expect(within(screen.getByRole('dialog')).getByText('48 giờ')).toBeTruthy()
  })

  it('nhắc nhập liên hệ khi còn trống, đủ rồi thì thôi', async () => {
    const user = userEvent.setup()
    render(renderWorkspace(<SystemSettingsPage />))
    expect(await screen.findByText('Chưa nhập số điện thoại liên hệ và email liên hệ.')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Nhập ngay' }))
    expect(document.activeElement).toBe(screen.getByLabelText('Số điện thoại liên hệ'))
    await user.type(screen.getByLabelText('Số điện thoại liên hệ'), '0277 382 4567')
    await user.type(screen.getByLabelText('Email liên hệ'), 'lienhe@htx.vn')
    expect(screen.queryByRole('button', { name: 'Nhập ngay' })).toBeNull()
  })

  it('khung xem trước đổi ngay khi đang nhập, và bắt nhập nội dung khi bật bảo trì', async () => {
    const user = userEvent.setup()
    render(renderWorkspace(<SystemSettingsPage />))
    const preview = await screen.findByRole('region', { name: 'Xem trước trang đăng nhập' })
    await user.type(screen.getByLabelText('Số điện thoại liên hệ'), '0277 382 4567')
    expect(within(preview).getByText('Liên hệ: 0277 382 4567')).toBeTruthy()

    await user.click(screen.getByRole('switch', { name: 'Thông báo bảo trì' }))
    await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }))
    expect(screen.getByText('Nhập nội dung để mọi người biết.')).toBeTruthy()
    expect(screen.queryByRole('dialog')).toBeNull()
    await user.type(screen.getByLabelText(/^Nội dung thông báo/), 'Bảo trì tối nay')
    expect(within(preview).getByText('Bảo trì tối nay')).toBeTruthy()
    expect(readDemoSettings().maintenanceEnabled).toBe(false)
  })

  it('kiểm mọi ô: bắt buộc, số nguyên, email, số điện thoại, nội dung bảo trì', () => {
    const draft = toDraft(readDemoSettings())
    expect(draftErrors(draft)).toEqual({})
    expect(
      Object.keys(
        draftErrors({
          organizationName: ' ',
          contactPhone: 'abc',
          contactEmail: 'sai',
          sessionHours: '',
          loginMaxFailures: '2',
          loginBlockMinutes: '121',
          activationLinkHours: '1.5',
          pdfMaxMb: '0',
          maintenanceEnabled: true,
          maintenanceMessage: '',
        }),
      ).sort(),
    ).toEqual(
      Object.keys(draft)
        .filter((key) => key !== 'maintenanceEnabled')
        .sort(),
    )
  })

  it('gửi đúng dữ liệu lên API và giữ phần đang gõ khi người khác vừa sửa', async () => {
    const user = userEvent.setup()
    const calls: { url: string; init: RequestInit }[] = []
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      calls.push({ url, init })
      return init.method === 'PUT'
        ? new Response(JSON.stringify({ code: 'VERSION_CONFLICT' }), { status: 409 })
        : new Response(JSON.stringify({ ...readDemoSettings(), version: 7 }))
    })
    render(renderWorkspace(<SystemSettingsPage />, { mode: 'api' }))
    await screen.findByRole('slider', { name: 'Dung lượng tối đa mỗi file PDF' })
    slide('Dung lượng tối đa mỗi file PDF', '30')
    await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }))
    await user.type(screen.getByLabelText(/^Lý do thay đổi/), 'Ảnh lớn')
    await user.click(screen.getByRole('button', { name: 'Lưu' }))

    expect(await screen.findByText(/vừa được người khác sửa/)).toBeTruthy()
    expect((screen.getByRole('slider', { name: 'Dung lượng tối đa mỗi file PDF' }) as HTMLInputElement).value).toBe(
      '30',
    )
    const put = calls.find((call) => call.init.method === 'PUT')!
    expect(put.url).toMatch(/\/system-settings$/)
    expect(JSON.parse(put.init.body as string)).toMatchObject({ pdfMaxMb: 30, version: 7, reason: 'Ảnh lớn' })
  })
})

describe('Phần cấu hình mọi người cùng thấy', () => {
  it('thông báo bảo trì, tên đơn vị và liên hệ hiện ở các cổng và trang đăng nhập', async () => {
    writeDemoSettings({
      ...readDemoSettings(),
      organizationName: 'HTX Thử Nghiệm',
      contactPhone: '0277 382 4567',
      maintenanceEnabled: true,
      maintenanceMessage: 'Bảo trì lúc 22:00',
    })
    const layout = render(
      renderWorkspace(
        <PublicSettingsProvider>
          <AppLayout portal="staff" />
        </PublicSettingsProvider>,
        { portal: 'staff', user: { roles: ['OPERATOR'] } },
      ),
    )
    expect(await screen.findByText('Bảo trì lúc 22:00')).toBeTruthy()
    expect(screen.getByText('HTX Thử Nghiệm')).toBeTruthy()
    layout.unmount()

    render(
      renderWorkspace(
        <PublicSettingsProvider>
          <LoginForm portal="customer" />
        </PublicSettingsProvider>,
        { portal: 'customer', session: null },
      ),
    )
    expect(await screen.findByText('Bảo trì lúc 22:00')).toBeTruthy()
    expect(screen.getByRole('link', { name: '0277 382 4567' }).getAttribute('href')).toBe('tel:02773824567')
  })

  it('không hiện gì khi Admin chưa bật bảo trì, dù đã soạn sẵn nội dung', async () => {
    writeDemoSettings({ ...readDemoSettings(), organizationName: 'HTX Đã Tải', maintenanceMessage: 'Soạn sẵn' })
    render(
      renderWorkspace(
        <PublicSettingsProvider>
          <AppLayout portal="admin" />
        </PublicSettingsProvider>,
      ),
    )
    await waitFor(() => expect(screen.getByText('HTX Đã Tải')).toBeTruthy())
    expect(screen.queryByText('Soạn sẵn')).toBeNull()
  })
})
