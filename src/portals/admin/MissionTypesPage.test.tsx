import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { demoPermissionsFor } from '@/mocks/rolePermissions'
import type { BackendRole } from '@/auth/model'
import { installMatchMedia, renderWorkspace } from '@/test/dom'
import { createMissionType, listAuditEvents, listMissionTypes, resetPreviewStore } from './adminPreview'
import { codeFromName } from './missionTypeText'
import MissionTypesPage from './MissionTypesPage'

const spray = {
  code: 'PHUN_THUOC',
  name: 'Phun thuốc',
  description: '',
  requiredFields: [],
  departureModes: ['ON_SITE' as const],
  defaultDepartureMode: 'ON_SITE' as const,
  operatingParameters: [],
}
const staff = (role: BackendRole) =>
  renderWorkspace(<MissionTypesPage />, {
    portal: 'staff',
    user: { roles: [role] },
    permissions: demoPermissionsFor([role]),
  })

beforeEach(() => {
  installMatchMedia(true)
  resetPreviewStore()
})
afterEach(() => vi.unstubAllGlobals())

describe('Loại nhiệm vụ', () => {
  it('Admin chọn thông tin khách phải khai, phần xem trước đổi theo ngay, và sửa phải có lý do', async () => {
    const user = userEvent.setup()
    await createMissionType('Admin', spray)
    render(renderWorkspace(<MissionTypesPage />))
    await user.click(await screen.findByRole('button', { name: 'Sửa' }))
    const dialog = screen.getByRole('dialog')
    const preview = within(dialog).getByRole('region', { name: 'Xem trước phiếu của khách' })
    expect(within(preview).queryByText(/Loại cây trồng/)).toBeNull()
    await user.click(within(dialog).getByRole('checkbox', { name: 'Loại cây trồng' }))
    expect(within(preview).getByText(/Loại cây trồng/)).toBeTruthy()

    await user.click(within(dialog).getByRole('button', { name: 'Lưu thay đổi' }))
    expect(within(dialog).getByText('Nhập lý do sửa.')).toBeTruthy()
    await user.type(within(dialog).getByLabelText(/^Lý do/), 'Cần biết cây trồng')
    await user.click(within(dialog).getByRole('button', { name: 'Lưu thay đổi' }))
    expect(await screen.findByText('Đã lưu Phun thuốc.')).toBeTruthy()
    expect((await listMissionTypes())[0]).toMatchObject({ requiredFields: ['cropType'], version: 1 })
  })

  it('Admin thấy năng lực drone nhưng không có nút chọn', async () => {
    await createMissionType('Admin', spray)
    render(renderWorkspace(<MissionTypesPage />))
    expect(await screen.findByText('Expert chưa chọn')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Chọn năng lực drone' })).toBeNull()
  })

  it('Expert chỉ chọn được năng lực drone, có lý do và ghi nhật ký', async () => {
    const user = userEvent.setup()
    await createMissionType('Admin', spray)
    render(staff('EXPERT'))
    await user.click(await screen.findByRole('button', { name: 'Chọn năng lực drone' }))
    for (const name of ['Thêm loại nhiệm vụ', 'Sửa', 'Ngưng sử dụng'])
      expect(screen.queryByRole('button', { name })).toBeNull()
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByRole('status').textContent).toMatch(/drone nào cũng nhận được/)
    await user.click(within(dialog).getByRole('checkbox', { name: 'Phun thuốc' }))
    expect(within(dialog).getByRole('status').textContent).toMatch(/phải làm được: Phun thuốc/)
    await user.click(within(dialog).getByRole('button', { name: 'Lưu' }))
    expect(within(dialog).getByText('Nhập lý do chọn.')).toBeTruthy()
    await user.type(within(dialog).getByLabelText(/^Lý do/), 'Cần bình phun')
    await user.click(within(dialog).getByRole('button', { name: 'Lưu' }))
    expect(await screen.findByText('Đã lưu năng lực drone cho Phun thuốc.')).toBeTruthy()
    expect((await listMissionTypes())[0].capabilities).toEqual(['SPRAY'])
    const [event] = await listAuditEvents({ search: '', entityType: '', actionCode: '', from: '', to: '' })
    expect(event).toMatchObject({ entityKey: 'PHUN_THUOC', reason: 'Cần bình phun' })
  })

  it('Manager chỉ xem', async () => {
    await createMissionType('Admin', spray)
    render(staff('MANAGER'))
    expect(await screen.findByRole('heading', { name: 'Phun thuốc' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Thêm|Sửa|Ngưng|Chọn/ })).toBeNull()
  })

  it('chế độ api gửi đúng dữ liệu kèm version và giữ hộp thoại khi bị người khác sửa trước', async () => {
    const calls: { url: string; init: RequestInit }[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init: RequestInit = {}) => {
        calls.push({ url, init })
        if (init.method === 'PUT') return Response.json({ code: 'VERSION_CONFLICT' }, { status: 409 })
        return Response.json([{ ...spray, id: 'm1', description: null, capabilities: [], active: true, version: 4 }])
      }),
    )
    const user = userEvent.setup()
    render(renderWorkspace(<MissionTypesPage />, { mode: 'api' }))
    await user.click(await screen.findByRole('button', { name: 'Sửa' }))
    const dialog = screen.getByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Thêm thông số' }))
    await user.type(within(dialog).getByLabelText('Tên thông số 1'), 'Độ cao bay')
    await user.type(within(dialog).getByLabelText('Giá trị thông số 1'), '3')
    await user.type(within(dialog).getByLabelText(/^Lý do/), 'Bổ sung')
    await user.click(within(dialog).getByRole('button', { name: 'Lưu thay đổi' }))
    expect(await within(dialog).findByText(/vừa được người khác sửa/)).toBeTruthy()

    const put = calls.find((call) => call.init.method === 'PUT')!
    expect(put.url).toMatch(/\/mission-types\/m1$/)
    expect(JSON.parse(put.init.body as string)).toEqual({
      name: 'Phun thuốc',
      description: '',
      requiredFields: [],
      departureModes: ['ON_SITE'],
      defaultDepartureMode: 'ON_SITE',
      operatingParameters: [{ key: 'do_cao_bay', label: 'Độ cao bay', unit: '', value: 3 }],
      reason: 'Bổ sung',
      version: 4,
    })
  })

  it('tự đặt mã theo tên', () => {
    expect(codeFromName('Rải phân đạm')).toBe('RAI_PHAN_DAM')
    expect(codeFromName('  2 lần phun! ')).toBe('LAN_PHUN')
  })
})
