import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useRoutes } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import { FleetProvider } from '@/store/FleetProvider'
import { staffRoute } from '@/portals/staff/routes'
import { installLocalStorage, installMatchMedia, renderWorkspace } from '@/test/dom'

vi.mock('@/motion/PageTransition', () => ({
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}))
const Routes = () => useRoutes([staffRoute])
const changedAt = '2026-01-01T00:00:00Z'
const profile = {
  id: 'profile-id',
  manufacturer: 'DJI',
  modelName: 'Agras T25',
  active: true,
  capabilities: [],
  specifications: { batteryCount: 1 },
}
const drone = {
  id: 'drone-id',
  serial: 'TEST-01',
  name: 'Drone Test',
  status: 'AVAILABLE',
  version: 0,
  uavProfile: profile,
  createdAt: changedAt,
}
const group = (items: unknown[]) => ({ items, totalPages: 1 })
const event = (reasonCode: string, newStatus: string, reasonDetail: string | null = null) => ({
  changedAt,
  reasonCode,
  newStatus,
  reasonDetail,
})
const change = (field: string) => ({ field, previousValue: 'A', newValue: 'B', changedAt })
function visit(tab = '', route = '/staff/drones/' + drone.id) {
  installMatchMedia(true)
  installLocalStorage()
  const post = vi.fn(async (body: unknown) => Response.json(body))
  vi.stubGlobal('fetch', async (input: string, options: RequestInit) => {
    const url = new URL(input)
    const path = url.pathname.slice('/api/v1'.length)
    if (options.method === 'POST') return post(JSON.parse(String(options.body)))
    if (path === '/drones') return Response.json(group([drone]))
    if (path === '/uav-profiles') return Response.json(group([profile]))
    if (path.endsWith('/lifecycle'))
      return Response.json({
        installedBatteries: [],
        history: [
          event('NO_BATTERIES', 'UNAVAILABLE'),
          event('REOPENED', 'AVAILABLE'),
          event('RETIRED', 'RETIRED'),
          event('OTHER', 'UNAVAILABLE', 'Gãy cánh quạt'),
          event('MAINTENANCE', 'UNAVAILABLE'),
          event('MAINTENANCE_COMPLETED', 'AVAILABLE'),
        ],
        informationChanges: [change('name'), change('uavProfile')],
      })
    return Response.json(group([]))
  })
  render(
    renderWorkspace(
      <FleetProvider>
        <Routes />
      </FleetProvider>,
      { portal: 'staff', route: route + tab, mode: 'api', user: { roles: ['TECHNICIAN'] } },
    ),
  )
  return post
}
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

it('dịch mã lịch sử drone và tên trường, giữ lý do kỹ thuật viên nhập', async () => {
  visit('?muc=lich-su')
  const events = within(await screen.findByRole('list', { name: 'Lịch sử drone' }))
  for (const reason of [
    'Chưa đủ pin',
    'Mở lại drone',
    'Ngưng sử dụng',
    'Gãy cánh quạt',
    'Đang bảo trì',
    'Hoàn thành bảo trì',
  ])
    expect(events.getByText(reason)).toBeTruthy()
  expect(events.getByText('Sửa Tên drone')).toBeTruthy()
  expect(events.getByText('Sửa UAV Profile')).toBeTruthy()
})
it('báo ngay dưới ô lý do, không gửi chuỗi trắng và cho gửi lại sau khi nhập', async () => {
  const post = visit()
  const user = userEvent.setup()
  await user.click(await screen.findByRole('button', { name: 'Chuyển Không khả dụng' }))
  const dialog = within(screen.getByRole('dialog'))
  const reason = dialog.getByRole('textbox', { name: /Lý do/ })
  const confirm = dialog.getByRole('button', { name: 'Chuyển sang Không khả dụng' })
  await user.type(reason, '   ')
  await user.click(confirm)
  expect(post).not.toHaveBeenCalled()
  const alert = dialog.getByRole('alert')
  expect(alert.textContent).toContain('Vui lòng nhập lý do')
  expect(reason.getAttribute('aria-describedby')).toBe(alert.id)
  await user.type(reason, 'Gãy cánh quạt')
  expect(dialog.queryByRole('alert')).toBeNull()
  await user.click(confirm)
  await waitFor(() => expect(post).toHaveBeenCalledWith(expect.objectContaining({ reason: 'Gãy cánh quạt' })))
})

it('vào tab Danh sách drone thì mở sẵn drone đầu tiên và tải đủ chi tiết của drone đó', async () => {
  visit('', '/staff/drones')
  expect(await screen.findByRole('article', { name: 'Drone Test' })).toBeTruthy()
  expect(await screen.findByRole('list', { name: 'Lịch sử drone' })).toBeTruthy()
  expect(screen.getByRole('link', { name: /Drone Test/ })).toBeTruthy()
})
