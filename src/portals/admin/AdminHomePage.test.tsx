import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { installLocalStorage, installMatchMedia, renderWorkspace } from '@/test/dom'
import { resetDemoStore } from './accountsApi'
import AdminHomePage from './AdminHomePage'
import { recordAuditEvent, resetPreviewStore } from './adminPreview'

const log = (actionCode: string, entityType = 'ACCOUNT', reason?: string) =>
  recordAuditEvent('Trần Minh Quân', { entityType, entityKey: 'demo-manager', actionCode, reason })

beforeEach(() => {
  installMatchMedia(true)
  installLocalStorage()
  resetDemoStore()
  resetPreviewStore()
})

describe('Tổng quan của Admin', () => {
  it('vẽ biểu đồ từ nhật ký, và ô đăng nhập sai dẫn đúng tới nhật ký đã lọc', async () => {
    log('LOGIN')
    log('LOGIN_FAILED', 'ACCOUNT', 'BAD_CREDENTIALS')
    log('LOGIN_FAILED', 'ACCOUNT', 'BAD_CREDENTIALS')
    log('UPDATE', 'MISSION_TYPE')
    render(renderWorkspace(<AdminHomePage />))
    const reasons = await screen.findByRole('list', { name: 'Vì sao bị từ chối' })
    expect(within(reasons).getByText('Sai email hoặc mật khẩu').closest('li')?.textContent).toContain('2')
    const failed = screen.getByText('Đăng nhập sai hôm nay').closest('a') as HTMLElement
    expect(within(failed).getByText('2')).toBeTruthy()
    expect(failed.getAttribute('href')).toMatch(/^\/admin\/nhat-ky\?actionCode=LOGIN_FAILED&from=\d{4}-\d\d-\d\d$/)
    expect(screen.getByRole('table', { name: 'Số hoạt động theo thứ và giờ' })).toBeTruthy()
    expect(
      within(screen.getByRole('list', { name: 'Mọi người làm việc với phần nào' })).getByText('Loại nhiệm vụ'),
    ).toBeTruthy()
  })

  it('đổi khoảng ngày thì biểu đồ theo số ngày mới', async () => {
    const user = userEvent.setup()
    render(renderWorkspace(<AdminHomePage />))
    const rows = async () =>
      within(await screen.findByRole('table', { name: 'Số tài khoản qua từng ngày' })).getAllByRole('row').length - 1
    expect(await rows()).toBe(14)
    expect(screen.getByText('Không có tài khoản mới trong 14 ngày qua.')).toBeTruthy()
    await user.click(screen.getByRole('radio', { name: '30 ngày' }))
    expect(await rows()).toBe(30)
  })

  it('chưa có nhật ký thì nói rõ, không vẽ biểu đồ rỗng', async () => {
    render(renderWorkspace(<AdminHomePage />))
    expect(await screen.findByText(/chưa có gì để vẽ/)).toBeTruthy()
    expect(screen.queryByRole('table', { name: 'Lượt đăng nhập mỗi ngày' })).toBeNull()
    const status = screen.getByRole('list', { name: 'Trạng thái tài khoản' })
    expect(within(status).getByRole('link', { name: 'Đã khóa' }).getAttribute('href')).toBe(
      '/admin/tai-khoan?trangThai=DISABLED',
    )
  })
})
