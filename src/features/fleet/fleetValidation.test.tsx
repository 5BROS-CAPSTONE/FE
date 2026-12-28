import type { ReactNode } from 'react'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useRoutes } from 'react-router-dom'
import { beforeEach, expect, it, vi } from 'vitest'
import { demoAccounts } from '@/auth/demoAccounts'
import { emptyForm, validate } from '@/features/uav-profiles/profileFields'
import { seedFleet } from '@/mocks/data'
import { staffRoute } from '@/portals/staff/routes'
import { FleetProvider } from '@/store/FleetProvider'
import { installLocalStorage, installMatchMedia, renderWorkspace } from '@/test/dom'

vi.mock('@/motion/PageTransition', () => ({
  default: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}))

const Router = () => useRoutes([staffRoute])
const open = (route: string) => {
  cleanup()
  const user = demoAccounts.find((item) => item.roles.includes('TECHNICIAN'))!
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

beforeEach(() => {
  installMatchMedia(true)
  installLocalStorage()
})

it('báo lỗi từng ô linh kiện và chặn chữ trong số lượng', async () => {
  const user = open('/staff/drones/d-t20p-1/bao-tri/moi')
  await user.type(screen.getByLabelText(/Nội dung/), 'Thay cánh quạt')
  await click(user, 'Bắt đầu bảo trì')
  await click(user, 'Ghi kết quả bảo trì')
  await user.click(screen.getByRole('radio', { name: 'Hoàn thành' }))
  await click(user, 'Thêm linh kiện')
  const quantity = screen.getByLabelText(/Số lượng/) as HTMLInputElement
  await user.type(quantity, 'abc')
  expect(quantity.value).toBe('1')
  await user.clear(quantity)
  await click(user, 'Lưu và đóng phiếu')
  expect(screen.getByText('Vui lòng nhập tên linh kiện')).toBeTruthy()
  expect(screen.getByText('Số lượng phải là số nguyên lớn hơn 0')).toBeTruthy()
  await user.type(quantity, '0')
  expect(quantity.getAttribute('aria-invalid')).toBe('true')
  await user.clear(quantity)
  await user.paste('1.5')
  expect(quantity.value).toBe('')
  await user.type(quantity, '2')
  expect(quantity.getAttribute('aria-invalid')).toBe('false')
  await user.type(screen.getByLabelText(/Tên linh kiện/), 'Cánh quạt CW')
  await click(user, 'Lưu và đóng phiếu')
  expect(screen.getByRole('link', { name: 'Thay cánh quạt' })).toBeTruthy()
})

it('MTOW có thể bằng tải trọng nhưng phải lớn hơn khối lượng rỗng', () => {
  const form = { ...emptyForm, emptyWeightKg: '30', maxPayloadKg: '40' }
  expect(validate({ ...form, mtowKg: '35' }, []).mtowKg).toBe('MTOW phải lớn hơn hoặc bằng tải trọng tối đa')
  expect(validate({ ...form, mtowKg: '40' }, []).mtowKg).toBeUndefined()
  expect(validate({ ...form, mtowKg: '30' }, []).mtowKg).toBe('MTOW phải lớn hơn khối lượng rỗng')
})

it('phải chọn pin khi có nhiều pin rảnh', async () => {
  const fleet = seedFleet(new Date(), 'Technician')
  const spare = fleet.batteries.find((b) => b.code === 'PIN-T20P-03')!
  fleet.batteries.push({ ...spare, code: 'PIN-T20P-09' })
  fleet.batteries = fleet.batteries.filter((b) => b.droneId !== 'd-t20p-2')
  localStorage.setItem('smartdronehub-fleet-v1:demo', JSON.stringify(fleet))
  const user = open('/staff/drones/d-t20p-2?muc=pin')
  await click(user, 'Gắn pin')
  const confirm = dialog().getByRole('button', { name: 'Gắn pin' }) as HTMLButtonElement
  expect(confirm.disabled).toBe(true)
  await user.click(dialog().getAllByRole('radio')[0])
  expect(confirm.disabled).toBe(false)
})
