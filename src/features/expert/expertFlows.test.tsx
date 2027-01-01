import type { ReactNode } from 'react'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useRoutes } from 'react-router-dom'
import { beforeEach, expect, it, vi } from 'vitest'
import { demoAccounts } from '@/auth/demoAccounts'
import type { AppRole } from '@/auth/model'
import { staffRoute } from '@/portals/staff/routes'
import { FleetProvider } from '@/store/FleetProvider'
import { installLocalStorage, installMatchMedia, renderWorkspace } from '@/test/dom'

vi.mock('@/motion/PageTransition', () => ({
  default: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}))

const Router = () => useRoutes([staffRoute])
const open = (route: string, role: AppRole = 'EXPERT') => {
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
const text = () => document.body.textContent

beforeEach(() => {
  installMatchMedia(true)
  installLocalStorage()
})

it('gửi ý kiến rồi phiếu về Manager, Manager đọc được ý kiến', async () => {
  const user = open('/staff/nhiem-vu/S8-030')
  await click(user, 'Gửi ý kiến và trả Manager')
  await user.type(dialog().getByRole('textbox'), 'Giới hạn tốc độ 5 m/s')
  await confirm(user, 'Gửi và trả phiếu')
  expect(screen.queryByRole('button', { name: 'Gửi ý kiến và trả Manager' })).toBeNull()
  expect(text()).toContain('Đã gửi ý kiến cho Manager')
  open('/staff/quan-ly-phieu/S8-030', 'MANAGER')
  expect(text()).toContain('Expert trả phiếu về Manager')
})

it('phiếu cánh đồng giao cho Expert: xem được đề xuất của khách rồi trả về Manager', async () => {
  let user = open('/staff/phieu-canh-dong/FT-2026-0121', 'MANAGER')
  await click(user, 'Giao người xử lý phiếu')
  await user.selectOptions(dialog().getByLabelText(/Người xử lý phiếu/), 'Lê Hoàng Anh')
  await confirm(user, 'Giao phiếu')
  expect(screen.queryByRole('button', { name: 'Hủy phiếu' })).toBeNull()
  expect(screen.getByRole('button', { name: 'Thu hồi về tôi' })).toBeTruthy()

  user = open('/staff/nhiem-vu')
  await user.click(within(screen.getByRole('row', { name: /FT-2026-0121/ })).getByRole('link', { name: 'Cho ý kiến' }))
  expect(text()).toContain('Lý do ngưng')
  await click(user, 'Gửi ý kiến và trả Manager')
  await user.type(dialog().getByRole('textbox'), 'Đồng ý ngưng')
  await confirm(user, 'Gửi và trả phiếu')
  expect(text()).toContain('Đã gửi ý kiến cho Manager')
})

it('phiếu không giao cho mình thì không mở được', () => {
  open('/staff/nhiem-vu/S8-023')
  expect(text()).toContain('Phiếu này không được giao cho bạn')
})

it('thêm luật, chạy thử rồi bật, tất cả trong hộp thoại trên danh sách', { timeout: 12_000 }, async () => {
  const user = open('/staff/luat-an-toan?tim=dist-09')
  await click(user, 'Thêm luật')
  const form = dialog()
  await confirm(user, 'Lưu luật')
  expect(form.getAllByRole('alert')[0].textContent).toContain('Còn 4 chỗ')
  // Kiểm tra trọn luồng trên form. Nhập một lần mỗi ô để tránh render lại sau từng ký tự.
  const fill = (field: HTMLElement, value: string) => fireEvent.change(field, { target: { value } })
  fill(form.getByLabelText(/Mã luật/), 'sr-dist-09')
  fill(form.getByLabelText(/Tên luật/), 'Bay xa')
  await user.selectOptions(form.getByLabelText(/Số liệu cần xét/), 'DISTANCE')
  await user.type(form.getByLabelText(/^Giới hạn(?! lấy)/), '5')
  fill(form.getByLabelText(/Câu hiển thị/), 'Quãng đường quá dài')
  expect(text()).toContain('Quãng đường > 5 km')
  await confirm(user, 'Lưu luật')
  expect(screen.queryByRole('dialog')).toBeNull()
  // Đóng hộp thoại vẫn giữ bộ lọc đang chọn.
  expect(screen.getByPlaceholderText('Tìm theo mã hoặc tên luật')).toHaveProperty('value', 'dist-09')
  expect(screen.getByRole('switch', { name: 'Bật luật SR-DIST-09' }).getAttribute('aria-checked')).toBe('false')

  await click(user, 'Chạy thử SR-DIST-09')
  expect(text()).toContain('Đánh giá trong phạm vi')
  await confirm(user, 'Bật luật')
  expect(dialog().getByRole('alert')).toBeTruthy()
  fill(dialog().getByLabelText(/Lý do bật/), 'Đã chạy thử')
  await confirm(user, 'Bật luật')
  expect(screen.queryByRole('dialog')).toBeNull()

  await user.click(screen.getByRole('link', { name: 'Bay xa' }))
  expect(text()).toContain('Đang bật')
  expect(text()).toContain('Lý do: Đã chạy thử')
  await confirm(user, 'Sửa luật')
  expect(screen.getByRole('dialog', { name: 'Sửa luật SR-DIST-09' })).toBeTruthy()
})

it('chạy thử sai khoảng ngày thì báo lỗi và chưa cho đổi luật', async () => {
  const user = open('/staff/luat-an-toan?thu=HR-WIND-01')
  await user.clear(dialog().getByLabelText(/Từ ngày/))
  await confirm(user, 'Chạy thử')
  expect(dialog().getByRole('alert').textContent).toContain('Vui lòng chọn đủ')
  expect(dialog().getByRole('button', { name: 'Tắt luật' })).toHaveProperty('disabled', true)
  await confirm(user, 'Giữ nguyên')
  expect(screen.queryByRole('dialog')).toBeNull()
})

it('sửa ngưỡng theo đề xuất của Manager thì đề xuất được đánh dấu xong', async () => {
  const user = open('/staff/ra-soat-override/DSS-0031', 'MANAGER')
  await user.click(screen.getByRole('radio', { name: 'Nghi ngưỡng chưa đúng' }))
  await user.type(screen.getByLabelText(/Đề xuất chỉnh/), 'Hạ ngưỡng bay')
  await user.type(screen.getByLabelText(/Ghi chú rà soát/), 'Điểm sát ngưỡng')
  await click(user, 'Lưu kết luận')
  expect(text()).toContain('đang chờ Expert xem')

  const expert = open('/staff/ra-soat-override/DSS-0031')
  await click(expert, 'Sửa bộ ngưỡng TH-SPRAY')
  expect(text()).toContain('Đề xuất từ DSS-0031')
  const fly = screen.getByLabelText(/Có thể bay từ/)
  await expert.clear(fly)
  await expert.type(fly, '0.74')
  await click(expert, 'Lưu thành v3')
  // Lưu xong quay về đúng trường hợp đã đề xuất.
  expect(text()).toContain('Đã sửa bộ ngưỡng TH-SPRAY')
  expect(screen.queryByRole('button', { name: 'Không cần sửa' })).toBeNull()
})

it('thêm hành động bay có điều kiện', async () => {
  const user = open('/staff/bay-co-dieu-kien')
  await click(user, 'Thêm hành động')
  await user.type(dialog().getByLabelText(/Tên hành động/), 'Bay thấp hơn')
  await confirm(user, 'Thêm hành động')
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(text()).toContain('Bay thấp hơn')
})

const headers = () => screen.getAllByRole('columnheader').map((cell) => cell.textContent)

it('danh sách phiếu đủ cột và lọc được theo chặng, loại, trạng thái', async () => {
  const user = open('/staff/nhiem-vu')
  expect(headers()).toEqual([
    'Phiếu yêu cầu',
    'Loại phiếu',
    'Trạng thái',
    'Khách hàng',
    'Manager phụ trách',
    'Người xử lý hiện tại',
    'Cập nhật',
    'Thao tác',
  ])
  expect(text()).toContain('S8-030')
  expect(text()).toContain('S8-029')
  await click(user, /Đang xử lý/)
  expect(text()).not.toContain('S8-030')
  await user.selectOptions(screen.getByLabelText('Lọc theo loại phiếu'), 'SPRAY')
  expect(text()).toContain('Không có phiếu nào khớp')
  await click(user, 'Xóa bộ lọc')
  await user.click(screen.getByRole('checkbox', { name: 'Chờ ý kiến của tôi' }))
  expect(text()).toContain('S8-030')
  expect(text()).not.toContain('S8-029')
})

it('chi tiết phiếu ghi rõ loại, trạng thái, người xử lý và tài liệu', () => {
  open('/staff/nhiem-vu/S8-030')
  for (const label of ['Loại phiếu', 'Người xử lý hiện tại', 'Cập nhật', 'Phiên bản yêu cầu', 'Tài liệu đính kèm'])
    expect(screen.getByText(label)).toBeTruthy()
  expect(screen.getByText('Bạn')).toBeTruthy()
})

it('tắt luật ngay trên bảng phải có lý do', async () => {
  const user = open('/staff/luat-an-toan')
  const card = within(screen.getByRole('region', { name: /^Luật cứng/ })).getByRole('article', { name: 'HR-WIND-01' })
  for (const part of ['Gió vượt giới hạn dòng drone', 'Gió > sức chịu gió của drone', 'Mọi chuyến bay', 'v2'])
    expect(card.textContent).toContain(part)
  await user.click(screen.getByRole('switch', { name: 'Tắt luật HR-WIND-01' }))
  expect(dialog().getByRole('button', { name: 'Chạy thử trước' })).toBeTruthy()
  await confirm(user, 'Tắt luật')
  expect(dialog().getByRole('alert')).toBeTruthy()
  await confirm(user, 'Chạy thử trước')
  expect(screen.getAllByRole('dialog')).toHaveLength(1)
  expect(dialog().getByText('Chạy thử luật HR-WIND-01')).toBeTruthy()
  await user.type(dialog().getByLabelText(/Lý do tắt/), 'Đang đo lại')
  await confirm(user, 'Tắt luật')
  expect(screen.getByRole('switch', { name: 'Bật luật HR-WIND-01' }).getAttribute('aria-checked')).toBe('false')
})

it('thẻ bộ ngưỡng và hành động ghi đủ thông tin', () => {
  open('/staff/bo-nguong')
  const set = screen.getByRole('article', { name: 'TH-SPRAY-T25' })
  for (const part of ['Phun bảo vệ thực vật', 'Agras T25', '0,60', '0,82', 'v1', 'Ưu tiên 1'])
    expect(set.textContent).toContain(part)
  open('/staff/bay-co-dieu-kien')
  const action = screen.getByRole('article', { name: 'Giảm tải trọng mỗi lượt' })
  for (const part of ['Giảm tải trọng', 'Tải tối đa', 'kg']) expect(action.textContent).toContain(part)
  expect(screen.getByRole('article', { name: 'Bay kèm quan sát viên' }).textContent).toContain('Đã ngưng')
})

it('thử một chuyến bay: đổi loại và dòng drone thì đổi bộ áp dụng, kéo điểm thì đổi kết quả', async () => {
  const user = open('/staff/bo-nguong')
  const result = () => screen.getByText(/^Dùng bộ/).textContent
  expect(result()).toContain('TH-DEFAULT')
  await user.selectOptions(screen.getByLabelText('Loại nhiệm vụ của chuyến thử'), 'SPRAY')
  expect(result()).toContain('TH-SPRAY,')
  await user.selectOptions(screen.getByLabelText('Dòng drone của chuyến thử'), 'p-t25')
  expect(result()).toContain('TH-SPRAY-T25')
  expect(result()).toContain('Không bay')
  const score = screen.getByRole('slider', { name: /Điểm khả thi/ })
  fireEvent.change(score, { target: { value: '0.6' } })
  expect(result()).toContain('Bay có điều kiện')
  fireEvent.change(score, { target: { value: '0.82' } })
  expect(result()).toContain('Có thể bay')
  expect(screen.getByText('Đang áp dụng').closest('article')?.getAttribute('aria-label')).toBe('TH-SPRAY-T25')
})

it('bật tắt hành động ngay trên thẻ, không cho tắt hành động cuối cùng', async () => {
  const user = open('/staff/bay-co-dieu-kien')
  const names = ['Giảm tải trọng mỗi lượt', 'Thu hẹp diện tích lượt này', 'Giới hạn tốc độ bay']
  for (const name of names) await user.click(screen.getByRole('switch', { name: `Ngưng ${name}` }))
  await user.click(screen.getByRole('switch', { name: 'Ngưng Quay về sớm hơn khi pin giảm' }))
  expect(text()).toContain('Phải còn ít nhất một hành động đang dùng')
  expect(screen.getByRole('switch', { name: 'Ngưng Quay về sớm hơn khi pin giảm' })).toBeTruthy()
  await user.click(screen.getByRole('switch', { name: `Dùng lại ${names[0]}` }))
  expect(text()).not.toContain('Phải còn ít nhất một hành động đang dùng')
})

it('nghi luật thì gắn thêm được bộ ngưỡng, nút sửa vẫn mở đúng luật', async () => {
  const user = open('/staff/ra-soat-override/DSS-0031')
  await user.click(screen.getByRole('radio', { name: 'Nghi luật chưa đúng' }))
  await user.selectOptions(
    screen.getByLabelText(/Luật liên quan/),
    screen.getAllByRole('option', { name: /HR-|SR-/ })[0],
  )
  await user.selectOptions(screen.getByLabelText(/Bộ ngưỡng liên quan/), 'TH-SPRAY')
  await user.type(screen.getByLabelText(/Đề xuất chỉnh/), 'Nới giới hạn')
  await user.type(screen.getByLabelText(/Ghi chú rà soát/), 'Cần xem lại')
  await click(user, 'Lưu kết luận')
  expect(screen.getByText('Bộ ngưỡng liên quan')).toBeTruthy()
  expect(screen.getByRole('button', { name: /^Sửa luật/ })).toBeTruthy()
})

it.each(['MANAGER', 'OPERATOR', 'TECHNICIAN'] as const)('%s không vào được màn riêng của Expert', (role) => {
  for (const path of [
    'nhiem-vu/S8-030',
    'luat-an-toan',
    'luat-an-toan?sua=moi',
    'bo-nguong?sua=moi',
    'bay-co-dieu-kien',
  ]) {
    open(`/staff/${path}`, role)
    expect(screen.queryByRole('heading', { name: /Luật an toàn|Thêm luật|Bộ ngưỡng|có điều kiện|S8-030/ })).toBeNull()
  }
})

it('sửa và ngưng bộ ngưỡng ngay trên danh sách', async () => {
  const user = open('/staff/bo-nguong')
  await click(user, 'Chỉnh sửa TH-DEFAULT')
  expect(text()).toContain('Bộ mặc định không ngưng được')
  expect(dialog().queryByRole('button', { name: 'Ngưng dùng' })).toBeNull()
  await confirm(user, 'Quay lại')
  await click(user, 'Chỉnh sửa TH-SPRAY')
  await confirm(user, 'Ngưng dùng')
  const nested = within(screen.getByRole('dialog', { name: 'Ngưng dùng bộ TH-SPRAY?' }))
  await user.type(nested.getByLabelText(/Lý do/), 'Gộp về mặc định')
  await user.click(nested.getByRole('button', { name: 'Ngưng dùng' }))
  expect(screen.getAllByRole('dialog')).toHaveLength(1)
  expect(screen.getByRole('button', { name: 'Dùng lại' })).toBeTruthy()
})
