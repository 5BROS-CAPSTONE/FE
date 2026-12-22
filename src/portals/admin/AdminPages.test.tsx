import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { installMatchMedia, renderWorkspace } from '@/test/dom'
import { createAccount, resetDemoStore } from './accountsApi'
import { createMissionType, resetPreviewStore } from './adminPreview'
import AdminHomePage from './AdminHomePage'
import AuditLogPage from './AuditLogPage'
import MissionTypesPage from './MissionTypesPage'
import OperatingConfigPage from './OperatingConfigPage'
import RolesPage from './RolesPage'
import AccountsPage from './AccountsPage'

describe('cổng Admin', () => {
  beforeEach(() => {
    installMatchMedia(true)
    resetDemoStore()
    resetPreviewStore()
  })

  it('tổng quan đếm tài khoản thật và nhắc việc chưa cấu hình', async () => {
    render(renderWorkspace(<AdminHomePage />))
    expect(await screen.findByText('Chưa có thiết lập vận hành nào được áp dụng.')).toBeTruthy()
    const total = screen.getByText('Tổng tài khoản').closest('a') as HTMLElement
    expect(within(total).queryByText('…')).toBeNull()
  })

  it('tổng quan làm mới lấy được tài khoản vừa tạo, và tạm dừng được tự cập nhật', async () => {
    const user = userEvent.setup()
    render(renderWorkspace(<AdminHomePage />))
    const total = screen.getByText('Tổng tài khoản').closest('a') as HTMLElement
    expect(await within(total).findByText('6')).toBeTruthy()
    expect(screen.getByText(/Chỉ còn 1 quản trị viên đang hoạt động/)).toBeTruthy()

    await createAccount('demo', undefined, {
      email: 'moi@5bros.local',
      fullName: 'Đặng Thu Hà',
      password: 'Matkhau@123',
      roles: ['EXPERT'],
    })
    await user.click(screen.getByRole('button', { name: 'Làm mới' }))
    expect(await within(total).findByText('7')).toBeTruthy()
    expect(within(total).getByText('+1 trong 7 ngày')).toBeTruthy()
    const recent = screen.getByRole('heading', { name: 'Tài khoản mới tạo' }).closest('section') as HTMLElement
    expect(
      within(recent)
        .getByRole('link', { name: /Đặng Thu Hà/ })
        .getAttribute('href'),
    ).toMatch(/^\/admin\/tai-khoan\//)

    await user.click(screen.getByRole('button', { name: /Tự cập nhật mỗi 30 giây/ }))
    expect(screen.getByText(/Đã tạm dừng/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Tiếp tục tự cập nhật' }).getAttribute('aria-pressed')).toBe('true')
  })

  it('thêm loại nhiệm vụ, rồi ngưng sử dụng có lý do và thấy trong nhật ký', async () => {
    const user = userEvent.setup()
    const { unmount } = render(renderWorkspace(<MissionTypesPage />))
    expect(screen.getByRole('note').textContent).toContain('Chưa nối API (CFG-01)')
    await user.click(screen.getByRole('button', { name: 'Thêm loại nhiệm vụ' }))
    const dialog = screen.getByRole('dialog')
    await user.type(within(dialog).getByLabelText('Mã'), 'khao_sat')
    await user.type(within(dialog).getByLabelText('Tên loại nhiệm vụ'), 'Khảo sát')
    await user.click(within(dialog).getByRole('button', { name: 'Thêm' }))
    expect(await screen.findByText('Đã thêm loại nhiệm vụ Khảo sát.')).toBeTruthy()
    expect(screen.getByText('KHAO_SAT')).toBeTruthy()

    await user.click(screen.getByRole('button', { name: 'Ngưng sử dụng' }))
    const confirm = screen.getByRole('dialog')
    await user.click(within(confirm).getByRole('button', { name: 'Ngưng sử dụng' }))
    expect(within(confirm).getByText('Nhập lý do ngưng sử dụng.')).toBeTruthy()
    await user.type(within(confirm).getByLabelText('Lý do'), 'Tạm dừng')
    await user.click(within(confirm).getByRole('button', { name: 'Ngưng sử dụng' }))
    expect(await screen.findByText('Đã ngưng sử dụng Khảo sát.')).toBeTruthy()
    unmount()

    render(renderWorkspace(<AuditLogPage />))
    const row = (await screen.findByText('Tạm dừng')).closest('tr') as HTMLElement
    expect(within(row).getByText('Ngưng sử dụng')).toBeTruthy()
    await user.click(within(row).getByRole('button', { name: 'Chi tiết' }))
    expect(within(screen.getByRole('dialog')).getByText('active')).toBeTruthy()
  })

  it('không cho bỏ trường cánh đồng khỏi phiếu', async () => {
    const user = userEvent.setup()
    render(renderWorkspace(<MissionTypesPage />))
    await user.click(screen.getByRole('button', { name: 'Thêm loại nhiệm vụ' }))
    expect((within(screen.getByRole('dialog')).getByLabelText(/^Cánh đồng/) as HTMLInputElement).disabled).toBe(true)
  })

  it('thiết lập vận hành: lưu nháp chưa có hiệu lực cho tới khi áp dụng', async () => {
    const user = userEvent.setup()
    render(renderWorkspace(<OperatingConfigPage />))
    expect(screen.getByText('Chưa có thiết lập nào được áp dụng')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Tạo phiên bản mới' }))
    const dialog = screen.getByRole('dialog')
    for (const [label, value] of [
      ['TTL thời tiết', '60'],
      ['TTL SoC pin', '30'],
      ['Hạn SoH', '30'],
      ['Dự phòng năng lượng', '20'],
      ['Tốc độ sạc giả lập', '1'],
      ['Mức sạc đầy giả lập', '100'],
    ])
      await user.type(within(dialog).getByLabelText(new RegExp(`^${label} \\(`)), value)
    await user.click(within(dialog).getByRole('button', { name: 'Lưu bản nháp' }))
    expect(within(dialog).getByText('Ghi lý do thay đổi.')).toBeTruthy()
    await user.type(within(dialog).getByLabelText('Lý do thay đổi'), 'Thiết lập ban đầu')
    await user.click(within(dialog).getByRole('button', { name: 'Lưu bản nháp' }))

    const row = (await screen.findByText('Thiết lập ban đầu')).closest('tr') as HTMLElement
    expect(within(row).getByText('Bản nháp')).toBeTruthy()
    expect(screen.getByText('Chưa có thiết lập nào được áp dụng')).toBeTruthy()
    await user.click(within(row).getByRole('button', { name: 'Áp dụng' }))
    expect(await within(row).findByText('Đang áp dụng')).toBeTruthy()
    expect(screen.queryByText('Chưa có thiết lập nào được áp dụng')).toBeNull()
  })

  it('ma trận quyền cho biết vai trò nào có quyền nào', async () => {
    render(renderWorkspace(<RolesPage />))
    expect(await screen.findByRole('img', { name: 'Quản trị hệ thống có quyền user:assign-roles' })).toBeTruthy()
    expect(screen.getByRole('img', { name: 'Điều khiển drone không có quyền user:assign-roles' })).toBeTruthy()
  })

  it('khóa tài khoản phải xác nhận rồi mới đổi trạng thái', async () => {
    const user = userEvent.setup()
    render(renderWorkspace(<AccountsPage />))
    const row = (await screen.findByText('customer@5bros.demo')).closest('tr') as HTMLElement
    await user.click(within(row).getByRole('button', { name: 'Khóa' }))
    const dialog = screen.getByRole('dialog')
    expect(within(row).getByText('Đang hoạt động')).toBeTruthy()
    await user.click(within(dialog).getByRole('button', { name: 'Khóa tài khoản' }))
    expect(within(dialog).getByText('Nhập lý do khóa tài khoản.')).toBeTruthy()
    await user.type(within(dialog).getByLabelText('Lý do khóa'), 'Khách ngưng dịch vụ')
    await user.click(within(dialog).getByRole('button', { name: 'Khóa tài khoản' }))
    expect(await screen.findByText('Đã khóa customer@5bros.demo.')).toBeTruthy()
    await waitFor(() => {
      const updated = screen.getByText('customer@5bros.demo').closest('tr') as HTMLElement
      expect(within(updated).getByText('Đã khóa')).toBeTruthy()
      expect(within(updated).getByRole('button', { name: 'Mở khóa' })).toBeTruthy()
    })
  })

  it('loại nhiệm vụ có sẵn hiện chế độ mặc định và năng lực chưa thiết lập', async () => {
    await createMissionType('Admin', {
      code: 'PHUN',
      name: 'Phun',
      description: '',
      requiredFields: ['field'],
      departureModes: ['ON_SITE', 'FROM_STATION'],
      defaultDepartureMode: 'FROM_STATION',
      operatingParameters: [],
    })
    render(renderWorkspace(<MissionTypesPage />))
    expect(await screen.findByText('Xuất phát từ trạm · mặc định')).toBeTruthy()
    expect(screen.getByText('Expert chưa thiết lập (CFG-02)')).toBeTruthy()
  })
})
