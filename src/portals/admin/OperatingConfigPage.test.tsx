import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { BackendRole } from '@/auth/model'
import { demoPermissionsFor } from '@/mocks/rolePermissions'
import { installMatchMedia, renderWorkspace } from '@/test/dom'
import { listAuditEvents, listConfigVersions, resetPreviewStore, saveConfigVersion } from './adminPreview'
import OperatingConfigPage from './OperatingConfigPage'
import { operatingErrors, operatingProblem, saveOperatingConfig, toOperatingDraft } from './operatingConfigApi'

/** Số chỉ để kiểm thử, không phải giá trị nghiệp vụ. */
const config = {
  weatherTtlMinutes: 5,
  socTtlMinutes: 7,
  sohMaxAgeDays: 9,
  energyReservePercent: 11,
  chargeRatePercentPerMinute: 2,
  chargeTargetPercent: 90,
}
const inputs: [string, string][] = [
  ['Hạn dùng dữ liệu thời tiết (phút)', '45'],
  ['Hạn dùng số đo mức pin (phút)', '7'],
  ['Hạn dùng số đo độ chai pin (ngày)', '9'],
  ['Pin luôn chừa lại (%)', '11'],
  ['Mỗi phút sạc được (%)', '2'],
  ['Sạc tới mức này thì dừng (%)', '90'],
]
const staff = (role: BackendRole, options = {}) =>
  renderWorkspace(<OperatingConfigPage />, {
    portal: 'staff',
    user: { roles: [role] },
    permissions: demoPermissionsFor([role]),
    ...options,
  })

beforeEach(() => {
  installMatchMedia(true)
  resetPreviewStore()
})
afterEach(() => vi.unstubAllGlobals())

describe('Thiết lập vận hành', () => {
  it('ban đầu để trống, không tự điền số; thiếu ô thì không lưu được', async () => {
    const user = userEvent.setup()
    render(staff('EXPERT'))
    expect(await screen.findByText(/Chưa có con số nào/)).toBeTruthy()
    for (const [label] of inputs) expect((screen.getByLabelText(label) as HTMLInputElement).value).toBe('')
    expect(screen.queryByRole('button', { name: 'Lưu thay đổi' })).toBeNull()

    await user.type(screen.getByLabelText(inputs[0][0]), '45')
    expect(screen.getByText('08:45')).toBeTruthy()
    expect(screen.getByText('Còn 5 ô chưa nhập')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }))
    expect(screen.getAllByText('Chưa nhập số.')).toHaveLength(5)
    expect(document.activeElement).toBe(screen.getByLabelText(inputs[1][0]))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('Expert nhập đủ, ghi lý do thì áp dụng ngay và có trong lịch sử, nhật ký', async () => {
    const user = userEvent.setup()
    render(staff('EXPERT'))
    await screen.findByText(/Chưa có con số nào/)
    for (const [label, value] of inputs) await user.type(screen.getByLabelText(label), value)
    expect(screen.getByText('45 phút', { selector: 'strong' })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }))
    const dialog = screen.getByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Lưu' }))
    expect(within(dialog).getByText('Nhập lý do thay đổi.')).toBeTruthy()
    await user.type(within(dialog).getByLabelText(/^Lý do/), 'Lần đầu')
    await user.click(within(dialog).getByRole('button', { name: 'Lưu' }))
    expect(await screen.findByText(/Đã lưu/)).toBeTruthy()
    expect(screen.getByText('Nhập lần đầu')).toBeTruthy()
    expect((await listConfigVersions())[0]).toMatchObject({
      versionNo: 1,
      values: { ...config, weatherTtlMinutes: 45 },
    })
    const audit = await listAuditEvents({
      search: '',
      entityType: 'OPERATING_CONFIG',
      actionCode: '',
      from: '',
      to: '',
    })
    expect(audit[0]).toMatchObject({ actionCode: 'CREATE', reason: 'Lần đầu' })
  })

  it('kéo thanh thì ví dụ đổi theo, thấy số cũ và hoàn tác được', async () => {
    const user = userEvent.setup()
    await saveConfigVersion('Expert', config, 'Lần đầu')
    render(staff('EXPERT'))
    const slider = await screen.findByRole('slider', { name: 'Kéo để chọn pin luôn chừa lại' })
    fireEvent.change(slider, { target: { value: '29' } })
    expect(screen.getByText('70%', { selector: 'strong' })).toBeTruthy()
    expect(screen.getByText('Trước: 11%')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Hoàn tác' }))
    expect((screen.getByLabelText('Pin luôn chừa lại (%)') as HTMLInputElement).value).toBe('11')
  })

  it.each(['ADMIN', 'MANAGER', 'OPERATOR', 'TECHNICIAN'] as BackendRole[])('%s chỉ xem', async (role) => {
    await saveConfigVersion('Expert', config, 'Lần đầu')
    render(staff(role, role === 'ADMIN' ? { portal: 'admin' } : {}))
    expect(await screen.findByText('5 phút')).toBeTruthy()
    expect(screen.queryByRole('slider')).toBeNull()
    expect(screen.queryByRole('spinbutton')).toBeNull()
  })

  it('người chỉ xem thấy lời nhắn khi Expert chưa nhập', async () => {
    render(staff('MANAGER'))
    expect(await screen.findByText('Expert chưa nhập con số nào')).toBeTruthy()
  })

  it('chặn số ngoài mức, số lẻ sai chỗ và nhiều hơn một chữ số thập phân', () => {
    expect(operatingErrors(toOperatingDraft(config))).toEqual({})
    expect(operatingProblem('weatherTtlMinutes', '0')).toMatch(/từ 1 đến 1440/)
    expect(operatingProblem('sohMaxAgeDays', '1.5')).toMatch(/số nguyên/)
    expect(operatingProblem('energyReservePercent', '100')).toMatch(/từ 1 đến 99/)
    expect(operatingProblem('chargeRatePercentPerMinute', '1.25')).toMatch(/một chữ số/)
    expect(operatingProblem('chargeRatePercentPerMinute', '0.3')).toBeNull()
  })

  it('không đè lên bản người khác vừa lưu', async () => {
    await saveConfigVersion('Expert', config, 'Lần đầu')
    await expect(saveOperatingConfig({ mode: 'demo', actor: 'Expert' }, config, 'Đè', 0)).rejects.toThrow(/người khác/)
  })

  it('gõ số ngoài mức thì báo ngay, không đợi bấm Lưu', async () => {
    const user = userEvent.setup()
    render(staff('EXPERT'))
    await user.type(await screen.findByLabelText('Hạn dùng số đo độ chai pin (ngày)'), '999')
    expect(screen.getByText('Nhập từ 1 đến 365 ngày.')).toBeTruthy()
    expect(screen.queryByText('Chưa nhập số.')).toBeNull()
  })

  it('viên pin đổi theo số đang chọn, chưa đủ số sạc thì chưa tính giờ', async () => {
    const user = userEvent.setup()
    render(staff('EXPERT'))
    await user.type(await screen.findByLabelText('Pin luôn chừa lại (%)'), '25')
    expect(screen.getByText('75%', { selector: 'strong' })).toBeTruthy()
    expect(screen.getByText('25%')).toBeTruthy()
    expect(screen.getByText('Nhập cả hai ô để biết sạc mất bao lâu.')).toBeTruthy()
    expect(screen.getByText('Đã nhập 1/6')).toBeTruthy()
  })

  it('máy không giảm chuyển động thì có nút bay thử, bấm là pin chạy rồi dừng', async () => {
    installMatchMedia(false)
    const user = userEvent.setup()
    await saveConfigVersion('Expert', config, 'Lần đầu')
    render(staff('EXPERT'))
    await user.click(await screen.findByRole('button', { name: 'Bay thử' }))
    expect(((await screen.findByRole('button', { name: 'Đang chạy…' })) as HTMLButtonElement).disabled).toBe(true)
    expect(await screen.findByRole('button', { name: 'Bay thử' }, { timeout: 4_000 })).toBeTruthy()
  })

  it('lịch sử hiện 3 lần mới nhất, bấm thì xem đủ', async () => {
    const user = userEvent.setup()
    for (const minutes of [5, 6, 8, 9])
      await saveConfigVersion('Expert', { ...config, weatherTtlMinutes: minutes }, `Hạn ${minutes}`)
    render(staff('MANAGER'))
    const history = within(await screen.findByRole('list', { name: 'Lịch sử thay đổi' }))
    expect(history.getByText('Hạn 9')).toBeTruthy()
    expect(history.queryByText('Nhập lần đầu')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Xem cả 4 lần' }))
    expect(history.getByText('Nhập lần đầu')).toBeTruthy()
  })

  it('chế độ API gửi đủ số, lý do và phiên bản đang xem', async () => {
    const user = userEvent.setup()
    const version = {
      id: '1',
      versionNo: 3,
      values: config,
      reason: 'Cũ',
      createdByName: 'Expert',
      activatedAt: '2026-12-23T01:00:00Z',
      retiredAt: null,
    }
    const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(async () =>
      Response.json({ current: version, versions: [version] }),
    )
    vi.stubGlobal('fetch', fetchMock)
    render(staff('EXPERT', { mode: 'api' }))
    await user.click(await screen.findByRole('button', { name: 'Tăng hạn dùng số đo mức pin' }))
    await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }))
    await user.type(within(screen.getByRole('dialog')).getByLabelText(/^Lý do/), 'Nới hạn')
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Lưu' }))
    expect(await screen.findByText(/Đã lưu/)).toBeTruthy()
    const [url, init] = fetchMock.mock.calls.find((call) => call[1]?.method === 'PUT')!
    expect(url).toMatch(/\/operating-config$/)
    expect(JSON.parse(String(init?.body))).toEqual({
      values: { ...config, socTtlMinutes: 10 },
      reason: 'Nới hạn',
      baseVersionNo: 3,
    })
  })
})
