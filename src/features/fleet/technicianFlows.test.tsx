import type { ReactNode } from 'react'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useRoutes } from 'react-router-dom'
import { beforeEach, expect, it, vi } from 'vitest'
import { demoAccounts } from '@/auth/demoAccounts'
import type { Permission } from '@/auth/model'
import { formatDay, vnDate } from '@/features/requests/dates'
import { staffRoute } from '@/portals/staff/routes'
import { FleetProvider } from '@/store/FleetProvider'
import { installLocalStorage, installMatchMedia, renderWorkspace } from '@/test/dom'

vi.mock('@/motion/PageTransition', () => ({
  default: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}))

const Router = () => useRoutes([staffRoute])
const open = (route: string, role: 'TECHNICIAN' | 'MANAGER' | 'EXPERT' = 'TECHNICIAN') => {
  cleanup()
  const user = demoAccounts.find((item) => item.roles.includes(role))!
  render(
    renderWorkspace(
      <FleetProvider>
        <Router />
      </FleetProvider>,
      { portal: 'staff', route, user },
    ),
  )
  return userEvent.setup()
}
type User = ReturnType<typeof userEvent.setup>
const click = (user: User, name: string | RegExp) => user.click(screen.getByRole('button', { name }))
const dialog = () => within(screen.getByRole('dialog'))
const confirm = (user: User, name: string) => user.click(dialog().getByRole('button', { name }))
/** jsdom chưa đọc được nội dung File nên tự trả lại. */
const csv = (content: string, name: string) =>
  Object.assign(new File([content], name), { text: () => Promise.resolve(content) })
const text = () => document.body.textContent

beforeEach(() => {
  installMatchMedia(true)
  installLocalStorage()
})

it('thêm drone, thêm pin, gắn pin rồi mở lại', async () => {
  const user = open('/staff/drones/new')
  await click(user, 'Lưu drone')
  expect(screen.getByText('Vui lòng nhập serial')).toBeTruthy()
  await user.type(screen.getByLabelText(/Tên drone/), 'T30(2)')
  await user.type(screen.getByLabelText(/Serial/), '1581F6T30A0002')
  await user.selectOptions(screen.getByLabelText(/UAV Profile/), 'p-t30')
  expect(text()).toContain('30 kg')
  await click(user, 'Lưu drone')
  expect(screen.getByRole('heading', { name: 'T30(2)' })).toBeTruthy()

  await click(user, 'Gắn pin')
  await confirm(user, 'Thêm pin')
  expect((screen.getByLabelText(/Dòng drone/) as HTMLSelectElement).value).toBe('p-t30')
  await user.type(screen.getByLabelText(/Mã pin/), 'PIN-T30-09')
  await click(user, 'Lưu pin')
  expect(screen.getByRole('heading', { name: 'PIN-T30-09' })).toBeTruthy()

  const again = open('/staff/drones/d-1581f6t30a0002?muc=pin')
  await click(again, 'Gắn pin')
  await confirm(again, 'Gắn pin')
  expect(text()).toContain('Chờ mở lại')
  await click(again, 'Mở lại drone')
  await confirm(again, 'Mở lại')
  expect(screen.queryByRole('button', { name: 'Mở lại drone' })).toBeNull()
  expect(text()).toContain('Sẵn sàng')
})

it('báo cả bốn lỗi tại các ô khi thêm pin', async () => {
  const user = open('/staff/pin/moi')
  const capacity = screen.getByLabelText(/Dung lượng danh định/)
  const soh = screen.getByLabelText(/^SoH ban đầu/)
  const date = screen.getByLabelText(/Ngày đo SoH ban đầu/)
  await user.clear(capacity)
  await user.type(capacity, '0')
  await user.clear(soh)
  await user.type(soh, '101')
  await user.clear(date)
  await user.type(date, '2099-01-01')
  await click(user, 'Lưu pin')
  expect(screen.getAllByRole('alert')).toHaveLength(4)
  for (const field of [screen.getByLabelText(/Mã pin/), capacity, soh, date])
    expect(field.getAttribute('aria-invalid')).toBe('true')
  expect(text()).toContain('Ngày đo không được ở tương lai')
})

it('bảo trì từ lúc mở tới lúc đóng phiếu, có linh kiện', async () => {
  const user = open('/staff/drones/d-t20p-1/bao-tri/moi')
  await click(user, 'Bắt đầu bảo trì')
  expect(screen.getByRole('alert').textContent).toContain('nội dung bảo trì')
  expect(screen.getByLabelText(/Nội dung/).getAttribute('aria-invalid')).toBe('true')
  await user.type(screen.getByLabelText(/Nội dung/), 'Thay cánh quạt')
  await click(user, 'Bắt đầu bảo trì')
  await click(user, 'Ghi kết quả bảo trì')
  await user.click(screen.getByRole('radio', { name: 'Chưa hoàn thành' }))
  const end = screen.getByLabelText(/Ngày kết thúc/)
  await user.clear(end)
  await user.type(end, '2000-01-01')
  await click(user, 'Lưu và đóng phiếu')
  expect(screen.getByText('Vui lòng nhập lý do chưa hoàn thành')).toBeTruthy()
  expect(screen.getByText('Ngày kết thúc không được trước ngày bắt đầu')).toBeTruthy()
  await user.clear(end)
  await user.type(end, '2099-01-01')
  await click(user, 'Lưu và đóng phiếu')
  expect(screen.getByText('Ngày kết thúc không được ở tương lai')).toBeTruthy()
  await user.clear(end)
  await user.type(end, vnDate(new Date()))
  await user.click(screen.getByRole('radio', { name: 'Hoàn thành' }))
  await click(user, 'Thêm linh kiện')
  await user.type(screen.getByLabelText(/Tên linh kiện/), 'Cánh quạt CW')
  await click(user, 'Lưu và đóng phiếu')
  expect(screen.queryByRole('button', { name: 'Ghi kết quả bảo trì' })).toBeNull()
  await user.click(screen.getByRole('link', { name: 'Thay cánh quạt' }))
  expect(text()).toContain('Cánh quạt CW')
  expect(text()).toContain('Phiếu đã đóng, không sửa được')
})

it('sửa UAV Profile thành phiên bản mới và xem lại được bản cũ', async () => {
  const user = open('/staff/uav-profiles/p-t20p/edit')
  expect((screen.getByLabelText(/Tên model/) as HTMLInputElement).disabled).toBe(true)
  await click(user, 'Lưu thành phiên bản mới')
  expect(screen.getByRole('alert').textContent).toContain('Chưa có thay đổi')
  const wind = screen.getByLabelText(/gió/i)
  await user.clear(wind)
  await user.type(wind, '7')
  expect(text()).toContain('Đã thay đổi: 6 → 7 m/s')
  await click(user, 'Lưu thành phiên bản mới')
  expect(dialog().getByText('7 m/s')).toBeTruthy()
  expect(screen.getByRole('dialog').textContent).toContain('Đánh giá bị ảnh hưởng')
  await confirm(user, 'Xác nhận lưu')
  await click(user, 'Xem phiên bản v2')
  expect(screen.getByRole('dialog').textContent).toContain('Khác phiên bản hiện hành: 7 m/s')
})

it('chọn dòng drone ở danh sách UAV Profile thì hiện ngay thông số của dòng đó', async () => {
  const user = open('/staff/uav-profiles')
  await user.click(screen.getByRole('link', { name: /Agras T30/ }))
  const sheet = screen.getByRole('article', { name: 'Agras T30' }).textContent
  expect(sheet).toContain('phiên bản v1')
  expect(sheet).toContain('66.5 kg')
  expect(sheet).not.toContain('Khác phiên bản hiện hành')
})

it('không ngưng được profile còn drone, và chỉ rõ là drone nào', async () => {
  const user = open('/staff/uav-profiles/p-t25')
  await click(user, 'Ngưng sử dụng')
  expect(screen.getByRole('dialog').textContent).toContain('Còn 2 drone')
  expect(screen.getByRole('dialog').textContent).toContain('T25(1)')
})

it('nhập SoH từ file: có lỗi thì không lưu, sửa xong mới lưu', async () => {
  const user = open('/staff/pin/cap-nhat-soh')
  await user.click(screen.getByRole('radio', { name: 'Nhập từ file' }))
  const input = screen.getByLabelText(/Chọn file/)
  await user.upload(input, csv('serial,SoH %,ngày đo\nPIN-T25-01,87,2026-01-05\nPIN-LA,90,2026-01-05', 'a.csv'))
  await waitFor(() => expect(text()).toContain('1 dòng lỗi'))
  expect(text()).toContain('Mã pin không tồn tại')
  expect(screen.queryByRole('button', { name: /^Lưu/ })).toBeNull()
  await user.upload(input, csv('serial,SoH %,ngày đo\nPIN-T25-01,87,2026-01-05', 'b.csv'))
  await user.click(await screen.findByRole('button', { name: 'Lưu 1 bản đo' }))
  expect(text()).toContain('Đã lưu 1 bản đo từ b.csv')
  open('/staff/pin/PIN-T25-01')
  expect(text()).toContain('Nhập từ file')
})

it('drone không khả dụng thì chuyến đã xếp báo Manager chọn drone khác', async () => {
  const user = open('/staff')
  const flight = document.querySelector<HTMLAnchorElement>('a[href*="/staff/drones/d-t20p"]')!
  await user.click(flight)
  await click(user, 'Chuyển Không khả dụng')
  const [code] = /S8-\d+/.exec(screen.getByRole('dialog').textContent ?? '')!
  await user.type(dialog().getByLabelText(/Lý do/), 'Gãy cánh quạt')
  await confirm(user, 'Chuyển sang Không khả dụng')
  expect(text()).toContain('Chưa có nhiệm vụ nào đang giữ chỗ')
  open(`/staff/quan-ly-phieu/${code}`, 'MANAGER')
  expect(text()).toContain('Cần chọn drone khác')
})

it('Manager xem được drone nhưng không có nút thao tác nào', () => {
  open('/staff/drones/d-t25-2?muc=pin', 'MANAGER')
  expect(text()).toContain('PIN-T25-01')
  for (const name of [/^Tháo$/, /^Thay$/, /Gắn pin/, /Ghi kết quả/, /Ngưng sử dụng/, /Chỉnh sửa/])
    expect(screen.queryByRole('button', { name })).toBeNull()
})

it('mục Bảo trì ở menu: xem phiếu cả đội, lọc và mở phiếu mới', async () => {
  const user = open('/staff')
  await user.click(screen.getByRole('link', { name: 'Bảo trì' }))
  expect(screen.getByRole('heading', { name: 'Bảo trì' })).toBeTruthy()
  const bars = () => screen.getAllByRole('link').filter((link) => link.classList.contains('repair-bar'))
  expect(bars()).toHaveLength(3)
  expect(text()).toContain('Kiểm tra cảm biến radar')
  expect(text()).not.toContain('BT-001')
  await click(user, /^Đang bảo trì/)
  expect(bars()).toHaveLength(1)
  expect(text()).not.toContain('Kiểm tra cảm biến radar')

  await click(user, 'Bắt đầu bảo trì')
  const drones = () => screen.getByLabelText(/^Drone/) as HTMLSelectElement
  const options = [...drones().options].map((item) => item.value)
  expect(options).toContain('d-t20p-1')
  expect(options).not.toContain('d-t25-2')
  await click(user, 'Bắt đầu bảo trì')
  expect(text()).toContain('Vui lòng chọn drone')
  await user.selectOptions(drones(), 'd-t20p-1')
  await user.type(screen.getByLabelText(/Nội dung/), 'Kiểm tra vòi phun')
  await click(user, 'Bắt đầu bảo trì')
  open('/staff/bao-tri')
  expect(text()).toContain('Kiểm tra vòi phun')
})

it('các danh sách đủ thông tin như prototype', () => {
  open('/staff/uav-profiles')
  expect(within(screen.getByRole('navigation', { name: 'Các dòng drone' })).getAllByRole('link')).toHaveLength(4)
  const profile = screen.getByRole('article', { name: 'Agras T20P' }).textContent
  for (const part of ['DJI', 'v2', '20 kg', '6 m/s', '1 cái', '3 drone', 'Đang hoạt động'])
    expect(profile).toContain(part)
  open('/staff/drones')
  const drones = within(screen.getByRole('region', { name: 'Danh sách drone' })).getAllByRole('link')
  expect(drones).toHaveLength(7)
  const card = drones.find((item) => item.textContent?.includes('T20P(1)'))!.textContent
  for (const part of ['Pin 1/1', '96%', 'Sẵn sàng', 'S8-016 · Lần 1']) expect(card).toContain(part)
  open('/staff/drones/d-t20p-1')
  const drone = screen.getByRole('article', { name: 'T20P(1)' }).textContent
  for (const part of ['1581F6T20P0001', 'Agras T20P – v2', 'PIN-T20P-01', 'S8-016 · Lần 1', 'Đã lên lịch'])
    expect(drone).toContain(part)
  open('/staff/pin')
  const pins = within(screen.getByRole('region', { name: 'Danh sách pin' }))
  expect(pins.getAllByRole('link')).toHaveLength(7)
  open('/staff/pin/PIN-T25-01')
  const pin = screen.getByRole('article', { name: 'PIN-T25-01' }).textContent
  for (const part of ['Agras T25', '15.5 Ah', 'Đang gắn', 'T25(2) · vị trí 1', '88%']) expect(pin).toContain(part)
  // Drone và pin đã ngưng chỉ còn xem.
  open('/staff/pin/PIN-T30-04')
  expect(screen.getByRole('article', { name: 'PIN-T30-04' }).textContent).toContain('Ngưng sử dụng')
  expect(screen.queryByRole('button', { name: 'Chỉnh sửa' })).toBeNull()
})

it('lọc drone theo trạng thái rồi đặt lại bộ lọc', async () => {
  const user = open('/staff/drones')
  const drones = () => within(screen.getByRole('region', { name: 'Danh sách drone' })).getAllByRole('link')
  await user.selectOptions(screen.getByLabelText('Lọc trạng thái'), 'Ngưng sử dụng (1)')
  expect(drones()).toHaveLength(1)
  expect(screen.queryByRole('link', { name: /T20P\(1\)/ })).toBeNull()
  await click(user, 'Đặt lại bộ lọc')
  expect(drones()).toHaveLength(7)
})

it('tạo UAV Profile không điền sẵn, đếm đủ 12 trường bắt buộc', async () => {
  const user = open('/staff/uav-profiles/new')
  expect(text()).toContain('0/12 trường bắt buộc đã nhập')
  await user.type(screen.getByLabelText(/Hãng sản xuất/), 'XAG')
  expect(text()).toContain('1/12 trường bắt buộc đã nhập')
  await click(user, 'Lưu UAV Profile')
  expect(screen.getAllByRole('alert').length).toBeGreaterThan(10)
})

it('chi tiết drone có thông tin chung, lịch sử trạng thái và lịch sử thay đổi', async () => {
  const user = open('/staff/drones/d-t20p-2')
  const sheet = () => screen.getByRole('article', { name: 'T20P(2)' }).textContent
  for (const part of [
    '1581F6T20P0002',
    'Agras T20P – v2',
    'PIN-T20P-02',
    'Vị trí 1 · 13 Ah',
    `Gắn ${formatDay(vnDate(new Date(), -196))}`,
    '96%',
  ])
    expect(sheet()).toContain(part)
  const more = screen.queryByRole('button', { name: /^Xem cả \d+ lần$/ })
  if (more) await user.click(more)
  const history = within(screen.getByRole('list', { name: 'Lịch sử drone' }))
  expect(history.getByText('Không khả dụng → Sẵn sàng')).toBeTruthy()
  expect(history.getByText('T20P-02 → T20P(2)')).toBeTruthy()
  expect(history.getByText('Sửa Tên drone')).toBeTruthy()
  expect(history.getAllByText(/Võ Minh Thành/).length).toBeGreaterThan(0)
})

it('sửa drone phải xác nhận thay đổi, không đổi gì thì không lưu', async () => {
  const user = open('/staff/drones/d-t20p-1/edit')
  await click(user, 'Lưu thay đổi')
  expect(screen.getByRole('alert').textContent).toContain('Chưa có thay đổi')
  const name = screen.getByLabelText(/Tên drone/)
  await user.clear(name)
  await user.type(name, 'T20P(1A)')
  await click(user, 'Lưu thay đổi')
  expect(screen.getByRole('dialog').textContent).toContain('T20P(1) → T20P(1A)')
  await confirm(user, 'Xác nhận lưu')
  expect(screen.getByRole('heading', { name: 'T20P(1A)' })).toBeTruthy()
})

it('chuông báo việc đang chờ Kỹ thuật viên và mở đúng chỗ xử lý, Manager không thấy việc này', async () => {
  const user = open('/staff/uav-profiles')
  await click(user, /^Thông báo, \d+ chưa đọc$/)
  const panel = within(screen.getByRole('region', { name: 'Danh sách thông báo' }))
  await user.click(panel.getByRole('button', { name: /T30\(1\).*Thiếu 1 pin/ }))
  expect(screen.getByRole('article', { name: 'T30(1)' })).toBeTruthy()
  expect(document.querySelector('[data-target]')?.textContent).toContain('Bộ pin 0/1')
  const manager = open('/staff', 'MANAGER')
  await click(manager, /^Thông báo/)
  expect(screen.getByRole('region', { name: 'Danh sách thông báo' }).textContent).not.toContain('Thiếu 1 pin')
})

it('Expert cũng tạo, sửa, ngưng được UAV Profile; Manager chỉ xem', async () => {
  const user = open('/staff/uav-profiles', 'EXPERT')
  expect(screen.getByRole('button', { name: /Tạo UAV Profile/ })).toBeTruthy()
  await user.click(screen.getByRole('link', { name: /Agras T50/ }))
  expect(screen.getByRole('button', { name: 'Chỉnh sửa' })).toBeTruthy()
  await click(user, 'Ngưng sử dụng')
  await confirm(user, 'Xác nhận ngưng')
  expect(screen.getByRole('article', { name: 'Agras T50' }).textContent).toContain('Ngưng sử dụng')
  expect(screen.queryByRole('button', { name: 'Chỉnh sửa' })).toBeNull()
  open('/staff/uav-profiles', 'MANAGER')
  expect(screen.getByRole('article', { name: 'Agras T20P' })).toBeTruthy()
  expect(screen.queryByRole('button', { name: /Tạo UAV Profile|Chỉnh sửa|Ngưng sử dụng/ })).toBeNull()
})

it('nút ngưng UAV Profile theo đúng quyền uav-profile:retire, không theo quyền sửa', () => {
  const profileWith = (permissions: Permission[], route: string) => {
    cleanup()
    render(
      renderWorkspace(
        <FleetProvider>
          <Router />
        </FleetProvider>,
        { portal: 'staff', route, user: { roles: ['EXPERT'] }, permissions },
      ),
    )
  }
  profileWith(['uav-profile:read', 'uav-profile:update'], '/staff/uav-profiles/p-t20p')
  expect(screen.getByRole('button', { name: 'Chỉnh sửa' })).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Ngưng sử dụng' })).toBeNull()
  profileWith(['uav-profile:read', 'uav-profile:retire'], '/staff/uav-profiles/p-t20p')
  expect(screen.queryByRole('button', { name: 'Chỉnh sửa' })).toBeNull()
  expect(screen.getByRole('button', { name: 'Ngưng sử dụng' })).toBeTruthy()
})

it('Expert được hướng dẫn liên hệ kỹ thuật viên còn kỹ thuật viên có thể đi tới danh sách drone', async () => {
  const expert = open('/staff/uav-profiles/p-t25', 'EXPERT')
  await click(expert, 'Ngưng sử dụng')
  expect(dialog().getByText(/Liên hệ Kỹ thuật viên/)).toBeTruthy()
  expect(dialog().queryByRole('button', { name: /Đi tới danh sách drone/ })).toBeNull()
  const technician = open('/staff/uav-profiles/p-t25')
  await click(technician, 'Ngưng sử dụng')
  expect(dialog().getByText(/Hãy ngưng sử dụng các drone/)).toBeTruthy()
  expect(dialog().getByRole('button', { name: /Đi tới danh sách drone/ })).toBeTruthy()
})

it.each([
  ['d-t25-2', /chờ Kỹ thuật viên ghi kết quả bảo trì/],
  ['d-t30-1', /thiếu 1 pin.*Kỹ thuật viên gắn pin/],
])('Manager thấy hướng dẫn khi xem %s và không có nút thao tác', (id, hint) => {
  open('/staff/drones/' + id, 'MANAGER')
  expect(screen.getByText(hint)).toBeTruthy()
  expect(screen.queryByRole('button', { name: /Ghi kết quả bảo trì|Đi tới gắn pin|Mở lại drone/ })).toBeNull()
})

it('Manager thấy lý do riêng và biết cần chờ ai mở lại drone', async () => {
  const user = open('/staff/drones/d-t20p-1')
  await click(user, 'Chuyển Không khả dụng')
  await user.type(dialog().getByLabelText(/Lý do/), 'Chờ thay cánh quạt')
  await confirm(user, 'Chuyển sang Không khả dụng')
  await screen.findByRole('button', { name: 'Mở lại drone' })
  open('/staff/drones/d-t20p-1', 'MANAGER')
  expect(text()).toContain('Chờ thay cánh quạt')
  expect(screen.getByText(/cho đến khi Kỹ thuật viên mở lại/)).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Mở lại drone' })).toBeNull()
})
