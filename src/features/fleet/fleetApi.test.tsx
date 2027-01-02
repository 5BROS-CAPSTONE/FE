import type { ReactNode } from 'react'
import { render, screen, waitFor, within, cleanup } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useRoutes } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { FleetProvider } from '@/store/FleetProvider'
import { staffRoute } from '@/portals/staff/routes'
import { installLocalStorage, installMatchMedia, renderWorkspace } from '@/test/dom'
import { profileBody, loadFleet } from './fleetApi'
import { attachBattery, reopenDrone, recordSoh } from './fleetCommands'
import { freeSlots } from './fleetRules'

vi.mock('@/motion/PageTransition', () => ({
  default: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}))
const Routes = () => useRoutes([staffRoute])
const access = ['uav-profile:read', 'drone:read', 'battery:read'] as const
const group = (items: unknown[]) => ({ items, totalPages: 1 })
const profile = {
  id: 'profile-id',
  manufacturer: 'DJI',
  modelName: 'Agras T25',
  version: 0,
  versionNo: 1,
  active: true,
  capabilities: ['SPRAYING'],
  specifications: {
    emptyWeightKg: 25.4,
    maxTakeoffWeightKg: 52,
    maxPayloadKg: 20,
    batteryCapacityAh: 15.5,
    batteryEnergyWh: 809,
    batteryCount: 1,
    maxWindSpeedMps: 6,
    minOperatingTemperatureC: 0,
    maxOperatingTemperatureC: 45,
    maxSpeedMps: 10,
    maxFlightTimeMinutes: 14.5,
  },
}
const drone = {
  id: 'drone-uuid',
  version: 0,
  serial: 'TEST-01',
  name: 'Drone Test',
  status: 'UNAVAILABLE',
  uavProfile: profile,
  createdAt: '2026-01-01T00:00:00Z',
  reservations: [],
  unavailableReasonCode: 'NO_BATTERIES',
}
const battery = {
  id: 'cell-uuid',
  version: 0,
  serial: 'PIN-01',
  uavProfileId: profile.id,
  nominalCapacityAh: 15,
  sohPercent: 95,
  sohMeasuredAt: '2026-01-01T00:00:00Z',
  createdAt: '2026-01-01T00:00:00Z',
  droneId: null,
  slot: null,
  status: 'UNASSIGNED',
}
const route = '/staff/drones/' + drone.id
function mockFleet(cell: typeof battery & { deactivatedAt?: string; createdByName?: string } = battery) {
  const server = vi.fn(async (input: string, options: RequestInit) => {
    const url = new URL(input)
    const endpoint = url.pathname.slice('/api/v1'.length)
    expect(new Headers(options.headers).get('Authorization')).toMatch(/^Bearer /)
    if (options.method === 'POST') return Response.json({})
    switch (endpoint) {
      case '/uav-profiles':
        return Response.json(group([profile]))
      case '/drones':
        return Response.json(group([drone]))
      case '/batteries':
        return Response.json(group([cell]))
      case '/batteries/cell-uuid':
        return Response.json({
          battery: cell,
          sohHistory: [
            { percent: 90, measuredAt: battery.sohMeasuredAt, source: 'MANUAL', measuredByName: 'Kỹ thuật 2' },
          ],
          installationHistory: [
            {
              installedAt: battery.createdAt,
              droneId: drone.id,
              slot: 1,
              installedByName: 'Kỹ thuật 1',
              reason: 'DRONE_RETIRED',
              removedBy: 'actor-id',
              removedByName: 'Kỹ thuật 3',
              removedAt: battery.sohMeasuredAt,
            },
          ],
        })
      case '/drones/drone-uuid/maintenance':
        return Response.json(
          group([
            {
              id: 'period-uuid',
              recordedAt: '2026-01-01T09:12:00Z',
              droneId: drone.id,
              description: 'Kiểm tra cánh quạt',
              startedOn: '2026-01-01',
              endedOn: '2026-01-02',
              status: 'COMPLETED',
              openedBy: 'user-id',
              openedByName: 'Người mở phiếu',
              closedBy: 'another-id',
              closedByName: 'Người đóng phiếu',
              parts: [],
            },
          ]),
        )
      case '/drones/drone-uuid/lifecycle':
        return Response.json({
          installedBatteries: [
            {
              id: battery.id,
              serial: battery.serial,
              uavProfileId: profile.id,
              nominalCapacityAh: 15,
              slot: 1,
              installedAt: drone.createdAt,
              stateOfHealth: 95,
              active: true,
            },
          ],
          history: [
            {
              changedBy: 'hidden-id',
              changedByName: 'Người cập nhật',
              changedAt: drone.createdAt,
              newStatus: 'AVAILABLE',
            },
          ],
          informationChanges: [],
        })
      default:
        throw new Error(endpoint)
    }
  })
  vi.stubGlobal('fetch', server)
  return server
}
beforeEach(() => {
  installMatchMedia(true)
  installLocalStorage()
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

it('đọc tên người thao tác và thời điểm ngưng pin từ API', async () => {
  const deactivatedAt = '2026-02-01T04:00:00Z'
  mockFleet({ ...battery, status: 'RETIRED', deactivatedAt, createdByName: 'Người thêm' })
  const data = await loadFleet('tech', [...access], '/staff/pin/' + battery.serial)
  expect(data.batteries[0]).toMatchObject({
    retired: true,
    retiredAt: deactivatedAt,
    addedBy: 'Người thêm',
    soh: [{ by: 'Kỹ thuật 2' }],
    mounts: [{ by: 'Kỹ thuật 1', removedBy: 'Kỹ thuật 3', reason: 'Drone ngưng sử dụng' }],
  })
  const device = await loadFleet('tech', [...access], route)
  expect(device.drones[0].history[0].by).toBe('Người cập nhật')
  expect(device.maintenance[0]).toMatchObject({
    recordedAt: '2026-01-01T09:12:00Z',
    openedBy: 'Người mở phiếu',
    closedBy: 'Người đóng phiếu',
  })
})

it('hiển thị ngày ngưng và người thêm ở chi tiết pin', async () => {
  mockFleet({ ...battery, status: 'RETIRED', deactivatedAt: '2026-02-01T04:00:00Z', createdByName: 'Người thêm' })
  render(
    renderWorkspace(
      <FleetProvider>
        <Routes />
      </FleetProvider>,
      { portal: 'staff', route: '/staff/pin/PIN-01', mode: 'api', user: { roles: ['TECHNICIAN'] } },
    ),
  )
  expect(await screen.findByText('01/02/2026 11:00')).toBeTruthy()
  expect(document.body.textContent).toContain('Người thêm')
  expect(document.body.textContent).not.toContain('Chưa có ngày')
})

it('chặn form sai trước khi gọi API ghi', async () => {
  const server = mockFleet()
  const user = userEvent.setup()
  function visit(path: string) {
    return render(
      renderWorkspace(
        <FleetProvider>
          <Routes />
        </FleetProvider>,
        { portal: 'staff', route: path, mode: 'api', user: { roles: ['TECHNICIAN'] } },
      ),
    )
  }
  const list = visit('/staff/pin/moi')
  await user.click(await screen.findByRole('button', { name: 'Lưu pin' }))
  expect(screen.getByLabelText(/Mã pin/).getAttribute('aria-invalid')).toBe('true')
  list.unmount()
  visit(route + '/bao-tri/moi')
  await user.click(await screen.findByRole('button', { name: 'Bắt đầu bảo trì' }))
  expect(screen.getByLabelText(/Nội dung bảo trì/).getAttribute('aria-invalid')).toBe('true')
  expect(server.mock.calls.some(([, options]) => options.method === 'POST')).toBe(false)
})

it('hiển thị tên người mở phiếu và ẩn ID tại danh sách lẫn chi tiết', async () => {
  mockFleet()
  const user = userEvent.setup()
  render(
    renderWorkspace(
      <FleetProvider>
        <Routes />
      </FleetProvider>,
      { portal: 'staff', route: '/staff/bao-tri', mode: 'api', user: { roles: ['TECHNICIAN'] } },
    ),
  )
  const link = await screen.findByRole('link', { name: 'Kiểm tra cánh quạt' })
  expect(document.body.textContent).not.toContain('period-uuid')
  expect(document.body.textContent).toContain('Người mở phiếu')
  await user.click(link)
  expect(await screen.findByRole('article', { name: 'Phiếu bảo trì Drone Test' })).toBeTruthy()
  expect(document.body.textContent).not.toContain('period-uuid')
  expect(document.body.textContent).toContain('Người đóng phiếu')
})

it('Tổng quan của Kỹ thuật viên tải cả phiếu bảo trì đã đóng', async () => {
  mockFleet()
  render(
    renderWorkspace(
      <FleetProvider>
        <Routes />
      </FleetProvider>,
      { portal: 'staff', route: '/staff', mode: 'api', user: { roles: ['TECHNICIAN'] } },
    ),
  )
  expect(await screen.findByText('1 lần bảo trì')).toBeTruthy()
})

it('ẩn sửa và ngưng với pin đã ngưng kể cả khi thiếu ngày', async () => {
  mockFleet({ ...battery, status: 'RETIRED' })
  render(
    renderWorkspace(
      <FleetProvider>
        <Routes />
      </FleetProvider>,
      { portal: 'staff', route: '/staff/pin', mode: 'api', user: { roles: ['TECHNICIAN'] } },
    ),
  )
  await userEvent.setup().click(await screen.findByRole('link', { name: /PIN-01/ }))
  expect((await screen.findByRole('article', { name: 'PIN-01' })).textContent).toContain('Chưa có ngày')
  expect(screen.queryByRole('button', { name: 'Chỉnh sửa' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Ngưng sử dụng' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Lưu bản đo' })).toBeNull()
})

it('tra cứu UUID theo serial, gửi đúng slot và version của drone', async () => {
  const server = mockFleet()
  const data = await loadFleet('tech', [...access], route)
  expect(data.profiles[0].version).toBe(1)
  const copy = profileBody(data.profiles[0], data.profileRecords.get(profile.id))
  expect(copy.version).toBe(0)
  expect(copy.specifications).toMatchObject(profile.specifications)
  expect(copy.capabilities).toEqual(profile.capabilities)
  expect(data.profiles[0].mtowKg).toBe(52)
  expect(freeSlots(data, data.drones[0])).toEqual([1])
  const api = { token: 'tech', data }
  await attachBattery(drone.id, battery.serial, 1).send(api)
  expect(server.mock.calls.at(-1)?.[0]).toMatch(/\/drones\/drone-uuid\/batteries$/)
  expect(JSON.parse(String(server.mock.calls.at(-1)?.[1].body))).toEqual({
    assignments: [{ batteryId: battery.id, slot: 1 }],
  })
  server.mockResolvedValueOnce(Response.json({ code: 'VERSION_CONFLICT' }, { status: 409 }))
  await expect(reopenDrone(drone.id).send(api)).rejects.toMatchObject({ status: 409 })
  expect(data.drones[0].status).toBe('unavailable')
  expect(JSON.parse(String(server.mock.calls.at(-1)?.[1].body))).toEqual({ version: 0 })
})

it('Manager xem pin qua lifecycle khi thiếu battery:read', async () => {
  const server = mockFleet()
  const result = await loadFleet('manager', ['uav-profile:read', 'drone:read'], route)
  expect(result.batteries[0]).toMatchObject({ code: 'PIN-01', slot: 1, droneId: drone.id })
  expect(result.drones[0].id).toBe(drone.id)
  expect(server.mock.calls.some(([url]) => url.includes('/batteries'))).toBe(false)
})

it('gửi file SoH đúng multipart và giữ lỗi theo dòng', async () => {
  const server = mockFleet()
  const data = await loadFleet('tech', [...access], route)
  server.mockResolvedValueOnce(
    Response.json({ errors: [{ row: 2, serial: 'PIN-01', code: 'INVALID_SOH' }] }, { status: 400 }),
  )
  await expect(
    recordSoh([], 'IMPORT', new File(['serial,soh_percent,measured_on'], 'pin.csv')).send({ data, token: 'tech' }),
  ).rejects.toThrow('Dòng 2')
  const request = server.mock.calls.at(-1)?.[1]
  expect(request?.body).toBeInstanceOf(FormData)
  expect(new Headers(request?.headers).has('Content-Type')).toBe(false)
})

it('trang thêm drone chế độ api tải profile thật, chờ máy chủ rồi mở chi tiết theo UUID', async () => {
  const server = mockFleet()
  const user = userEvent.setup()
  render(
    renderWorkspace(
      <FleetProvider>
        <Routes />
      </FleetProvider>,
      { portal: 'staff', route: '/staff/drones/new', mode: 'api', user: { roles: ['TECHNICIAN'] } },
    ),
  )
  await user.type(await screen.findByLabelText(/Tên drone/), 'Mới')
  await user.type(screen.getByLabelText(/Serial/), 'TEST-02')
  await user.selectOptions(screen.getByLabelText(/UAV Profile/), profile.id)
  const save = screen.getByRole('button', { name: 'Lưu drone' })
  server.mockResolvedValueOnce(Response.json({ detail: 'Serial trùng' }, { status: 409 }))
  await user.click(save)
  expect(await screen.findByText('Serial trùng')).toBeTruthy()
  const created = { ...drone, id: 'created-id', name: 'Mới', serial: 'TEST-02' }
  server.mockImplementation(async (input, options) => {
    const url = new URL(input).pathname
    if (options.method === 'POST') return Response.json(created, { status: 201 })
    if (url.endsWith('/uav-profiles')) return Response.json(group([profile]))
    if (url.endsWith('/drones')) return Response.json(group([created]))
    if (url.endsWith('/lifecycle'))
      return Response.json({ installedBatteries: [], history: [], informationChanges: [] })
    return Response.json(group([]))
  })
  await user.click(save)
  await waitFor(() => expect(screen.getByRole('heading', { name: 'Mới' })).toBeTruthy())
  expect(server.mock.calls.some(([url]) => url.endsWith('/drones/created-id/lifecycle'))).toBe(true)
})

it('mở lại drone chỉ khi dữ liệu mới trên BE xác nhận đã gắn pin', async () => {
  const server = mockFleet()
  const user = userEvent.setup()
  const writes: string[] = []
  let installed = false
  let available = false
  server.mockImplementation(async (input, options) => {
    const path = new URL(input).pathname.split('/api/v1')[1]
    if (options.method === 'POST') {
      writes.push(path)
      if (path.endsWith('/batteries')) installed = true
      if (path.endsWith('/available')) available = true
      return Response.json({})
    }
    if (path === '/uav-profiles') return Response.json(group([profile]))
    if (path === '/drones') return Response.json(group([{ ...drone, status: available ? 'AVAILABLE' : 'UNAVAILABLE' }]))
    if (path === '/batteries')
      return Response.json(
        group([installed ? { ...battery, status: 'INSTALLED', slot: 1, droneId: drone.id } : battery]),
      )
    if (path.endsWith('/lifecycle'))
      return Response.json({ installedBatteries: [], history: [], informationChanges: [] })
    return Response.json(group([]))
  })
  render(
    renderWorkspace(
      <FleetProvider>
        <Routes />
      </FleetProvider>,
      { portal: 'staff', route: route + '?muc=pin', mode: 'api', user: { roles: ['TECHNICIAN'] } },
    ),
  )
  await user.click(await screen.findByRole('button', { name: 'Gắn pin' }))
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Gắn pin' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  await user.click(screen.getByRole('button', { name: 'Mở lại drone' }))
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Mở lại' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(writes).toEqual(['/drones/drone-uuid/batteries', '/drones/drone-uuid/available'])
  expect(screen.queryByRole('button', { name: 'Mở lại drone' })).toBeNull()
})

it('không dùng dữ liệu mẫu khi kho thật chưa có profile', async () => {
  vi.stubGlobal('fetch', async () => Response.json(group([])))
  render(
    renderWorkspace(
      <FleetProvider>
        <Routes />
      </FleetProvider>,
      { portal: 'staff', route: '/staff/pin/moi', mode: 'api', user: { roles: ['TECHNICIAN'] } },
    ),
  )
  expect(await screen.findByText('Chưa thể thêm pin')).toBeTruthy()
  expect(screen.queryByLabelText(/Mã pin/)).toBeNull()
})

it('Expert đọc nhiều trang profile và giữ thông số ngoài form khi sửa', async () => {
  const server = mockFleet()
  server.mockImplementation(async (input) => {
    const url = new URL(input)
    expect(url.pathname.endsWith('/uav-profiles')).toBe(true)
    const num = Number(url.searchParams.get('page'))
    return Response.json({
      items: [
        {
          ...profile,
          id: 'p' + num,
          activeDroneCount: 0,
          version: 4,
          versionNo: 6,
          specifications: { ...profile.specifications, reserveEnergyWh: 80 },
        },
      ],
      totalPages: 2,
    })
  })
  const snapshot = await loadFleet(
    'expert',
    ['uav-profile:read', 'uav-profile:create', 'uav-profile:update', 'uav-profile:retire'],
    '/staff/uav-profiles',
  )
  expect(snapshot.profiles.map((item) => item.id)).toEqual(['p0', 'p1'])
  const previous = snapshot.profileRecords.get('p1')
  const next = profileBody({ ...snapshot.profiles[1], mtowKg: 54 }, previous, 'Sửa MTOW')
  expect(next).toMatchObject({
    version: 4,
    changeReason: 'Sửa MTOW',
    specifications: { reserveEnergyWh: 80, maxTakeoffWeightKg: 54 },
  })
  expect(server.mock.calls).toHaveLength(2)
})

it('đổi dòng drone ở UAV Profile: danh sách và thông số vẫn hiện trong lúc tải phần riêng', async () => {
  const first = { ...profile, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' }
  const other = { ...first, id: 'profile-b', modelName: 'Agras T50' }
  let release = () => {}
  const held = new Promise<void>((resolve) => (release = resolve))
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string) => {
      const path = new URL(input).pathname.slice('/api/v1'.length)
      if (path === '/uav-profiles/profile-b/versions') await held
      if (path.endsWith('/versions')) return Response.json(group([{ ...first, changeReason: 'Khởi tạo' }]))
      if (path.endsWith('/lifecycle'))
        return Response.json({
          drones: [{ id: 'd1', name: 'Drone ' + path.slice(14, 23), serial: 'S', status: 'AVAILABLE' }],
        })
      if (path === '/uav-profiles') return Response.json(group([first, other]))
      throw new Error(path)
    }),
  )
  render(
    renderWorkspace(
      <FleetProvider>
        <Routes />
      </FleetProvider>,
      {
        portal: 'staff',
        mode: 'api',
        route: '/staff/uav-profiles',
        user: { roles: ['EXPERT'] },
        permissions: ['uav-profile:read'],
      },
    ),
  )
  const user = userEvent.setup()
  expect(await screen.findByText('Drone profile-i')).toBeTruthy()
  await user.click(screen.getByRole('link', { name: /Agras T50/ }))
  const sheet = within(screen.getByRole('article', { name: 'Agras T50' }))
  expect(sheet.getByText('Đang tải lịch sử phiên bản')).toBeTruthy()
  expect(screen.getByRole('link', { name: /Agras T25/ })).toBeTruthy()
  release()
  expect(await sheet.findByText('Drone profile-b')).toBeTruthy()
  expect(sheet.queryByText('Đang tải lịch sử phiên bản')).toBeNull()
})
