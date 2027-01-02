import { beforeEach, describe, expect, it } from 'vitest'
import { droneOptions, isStale, slotOf } from '@/features/manager/planning'
import { vnDate } from '@/features/requests/dates'
import type { RequestsData } from '@/features/requests/types'
import { seedFleet } from '@/mocks/data'
import { seedRequests } from '@/mocks/requests'
import type { Drone, ProfileSpecs } from '@/types'
import { compareProfiles, fleetOrder } from './fleetOrder'
import { plannedFlights, releaseFlights, reviewFlights } from './flightImpact'
import {
  addBattery,
  attachBattery,
  compareMaintenance,
  createDrone,
  createProfile,
  currentSoh,
  detachBattery,
  finishMaintenance,
  isSohExpired,
  markUnavailable,
  recordSoh,
  reopenDrone,
  replaceBattery,
  retireBattery,
  retireDrone,
  retireProfile,
  sohRowErrors,
  startMaintenance,
  updateBattery,
  updateDrone,
  updateProfile,
  type FleetActor,
  type FleetData,
} from './fleetRules'
import { technicianItems } from './technicianItems'

const now = new Date('2026-12-23T02:00:00.000Z')
const today = vnDate(now)
const actor: FleetActor = { name: 'Võ Minh Thành', now: now.toISOString(), flying: ['d-t25-1'] }
let data: FleetData
const drone = (id: string) => data.drones.find((item) => item.id === id) as Drone
const battery = (code: string) => data.batteries.find((item) => item.code === code)!
const specs = (patch: Partial<ProfileSpecs> = {}): ProfileSpecs => ({ ...data.profiles[0].versions[0].specs, ...patch })
const outcome = { result: 'DONE' as const, endDate: today, reason: '', note: '', parts: [] }

beforeEach(() => {
  data = seedFleet(now, actor.name)
})

it('xếp model, tên drone và mã pin theo giá trị số, thiết bị đã ngưng luôn sau cùng', () => {
  const [profile, other] = data.profiles
  const two = { ...profile, model: 'T2' }
  const ten = { ...other, model: 'T10' }
  const retired = { ...profile, id: 'old', model: 'A1', status: 'retired' as const }
  const profiles = [retired, ten, two]
  expect(profiles.toSorted(compareProfiles)).toEqual([two, ten, retired])

  const order = fleetOrder(profiles)
  const base = drone('d-t20p-1')
  const fleet = [
    { ...base, name: 'A', profileId: ten.id },
    { ...base, name: 'T2(10)' },
    { ...base, name: 'T2(2)' },
  ]
  expect(fleet.sort(order.drones).map((d) => d.name)).toEqual(['T2(2)', 'T2(10)', 'A'])

  const cell = battery('PIN-T20P-01')
  const cells = [
    { ...cell, code: 'A', retired: true },
    { ...cell, code: 'B', profileId: ten.id },
    { ...cell, code: 'P10' },
    { ...cell, code: 'P2', droneId: null },
  ]
  expect(cells.sort(order.batteries).map((b) => b.code)).toEqual(['P2', 'P10', 'B', 'A'])
})

describe('UAV Profile', () => {
  it('sửa thông số tạo phiên bản mới và giữ nguyên bản cũ', () => {
    updateProfile(data, actor, 'p-t20p', specs({ maxPayloadKg: 18 }), 'Đo lại tải')
    const [profile] = data.profiles
    expect([profile.version, profile.maxPayloadKg]).toEqual([3, 18])
    expect(profile.versions.map((item) => [item.version, item.specs.maxPayloadKg])).toEqual([
      [3, 18],
      [2, 20],
      [1, 20],
    ])
  })

  it('không đổi gì, đổi model, hoặc đổi số pin khi còn drone thì không lưu', () => {
    expect(() => updateProfile(data, actor, 'p-t20p', specs(), '')).toThrow('Chưa có thay đổi')
    expect(() => updateProfile(data, actor, 'p-t20p', specs({ model: 'Khác' }), '')).toThrow('hãng và tên model')
    expect(() => updateProfile(data, actor, 'p-t20p', specs({ batteriesPerDrone: 2 }), '')).toThrow('số pin')
    expect(data.profiles[0].version).toBe(2)
  })

  it('chỉ ngưng được khi không còn drone, và không tạo trùng model', () => {
    expect(() => retireProfile(data, actor, 'p-t20p')).toThrow('Còn 3 drone')
    retireProfile(data, actor, 'p-t50')
    expect(data.profiles.find((item) => item.id === 'p-t50')?.status).toBe('retired')
    expect(() => createProfile(data, actor, specs({ model: 'agras t20p' }))).toThrow('đã tồn tại')
  })
})

describe('drone', () => {
  it('drone mới chưa bay được, gắn đủ pin vẫn phải mở lại', () => {
    const input = { name: 'T20P(4)', serial: 'SN-0004', profileId: 'p-t20p' }
    const id = createDrone(data, actor, input)
    expect(() => createDrone(data, actor, { ...input, serial: 'sn-0004' })).toThrow('Serial đã có')
    expect(() => reopenDrone(data, actor, id)).toThrow('0/1')
    attachBattery(data, actor, id, 'PIN-T20P-03', 1)
    expect(drone(id).status).toBe('unavailable')
    reopenDrone(data, actor, id)
    expect(drone(id).status).toBe('available')
  })

  it('drone đang bay không đổi trạng thái, không ngưng, không bảo trì, không động vào pin', () => {
    const start = { content: 'Kiểm tra', startDate: today }
    for (const blocked of [
      () => markUnavailable(data, actor, 'd-t25-1', 'Hỏng'),
      () => retireDrone(data, actor, 'd-t25-1'),
      () => startMaintenance(data, actor, 'd-t25-1', start),
      () => detachBattery(data, actor, 'd-t25-1', 'PIN-T25-02', ''),
      () => updateBattery(data, actor, 'PIN-T25-02', { code: 'PIN-T25-02', profileId: 'p-t25', capacityAh: '14' }),
    ])
      expect(blocked).toThrow('đang bay')
  })

  it('đổi UAV Profile phải tháo hết pin, và được ghi vào lịch sử', () => {
    const change = { name: 'T20P(1)', profileId: 'p-t25' }
    expect(() => updateDrone(data, actor, 'd-t20p-1', change)).toThrow('Tháo hết pin')
    markUnavailable(data, actor, 'd-t20p-1', 'Khai nhầm dòng')
    detachBattery(data, actor, 'd-t20p-1', 'PIN-T20P-01', '')
    updateDrone(data, actor, 'd-t20p-1', change)
    expect(drone('d-t20p-1').changes[0]).toMatchObject({ field: 'UAV Profile', to: 'Agras T25 – v1' })
  })

  it('ngưng sử dụng thì pin về Chưa gán', () => {
    retireDrone(data, actor, 'd-t20p-1')
    expect(drone('d-t20p-1').status).toBe('retired')
    expect(battery('PIN-T20P-01')).toMatchObject({ droneId: null, slot: null })
    expect(battery('PIN-T20P-01').mounts[0].to).toBe(actor.now)
  })
})

describe('pin', () => {
  it('chỉ tháo khi drone không khả dụng, thay thì làm được ngay', () => {
    expect(() => detachBattery(data, actor, 'd-t20p-1', 'PIN-T20P-01', '')).toThrow('Không khả dụng')
    replaceBattery(data, actor, 'd-t20p-1', 'PIN-T20P-01', 'PIN-T20P-03', 'Pin phồng')
    expect(battery('PIN-T20P-03')).toMatchObject({ droneId: 'd-t20p-1', slot: 1 })
    expect(battery('PIN-T20P-01').mounts[0]).toMatchObject({ reason: 'Pin phồng', removedBy: actor.name })
    expect(drone('d-t20p-1').status).toBe('available')
  })

  it('không gắn pin khác dòng, đang gắn chỗ khác hoặc đã ngưng', () => {
    for (const code of ['PIN-T20P-03', 'PIN-T25-01', 'PIN-T30-04'])
      expect(() => attachBattery(data, actor, 'd-t30-1', code, 1)).toThrow('pin rảnh cùng dòng')
  })

  it('kiểm tra mã trùng, dung lượng, SoH, ngày đo khi thêm', () => {
    const input = { code: 'PIN-T30-05', profileId: 'p-t30', capacityAh: '29', soh: '100', sohDate: today }
    expect(() => addBattery(data, actor, { ...input, code: 'pin-t20p-01' })).toThrow('đã tồn tại')
    expect(() => addBattery(data, actor, { ...input, code: 'moi' })).toThrow('ít nhất một số')
    expect(() => addBattery(data, actor, { ...input, capacityAh: '0' })).toThrow('lớn hơn 0')
    expect(() => addBattery(data, actor, { ...input, soh: '101' })).toThrow('0 đến 100')
    expect(() => addBattery(data, actor, { ...input, sohDate: vnDate(now, 1) })).toThrow('tương lai')
    addBattery(data, actor, input)
    attachBattery(data, actor, 'd-t30-1', 'PIN-T30-05', 1)
  })

  it('pin đang gắn không ngưng và không đổi dòng được', () => {
    expect(() => retireBattery(data, actor, 'PIN-T20P-01')).toThrow('Tháo hoặc thay')
    expect(() =>
      updateBattery(data, actor, 'PIN-T20P-01', { code: 'PIN-T20P-01', profileId: 'p-t25', capacityAh: '13' }),
    ).toThrow('dòng drone')
    retireBattery(data, actor, 'PIN-T20P-03')
    expect(battery('PIN-T20P-03').retiredAt).toBe(actor.now)
  })

  it('bản đo cũ hơn không thay SoH hiện hành', () => {
    const row = { line: 1, serial: 'pin-t20p-01', value: 80 }
    expect(recordSoh(data, actor, [{ ...row, date: vnDate(now, -20) }], 'MANUAL')).toEqual([])
    expect(currentSoh(battery('PIN-T20P-01')).value).toBe(96)
    expect(recordSoh(data, actor, [{ ...row, date: today }], 'MANUAL')).toEqual(['d-t20p-1'])
    expect(currentSoh(battery('PIN-T20P-01')).value).toBe(80)
  })

  it('một dòng lỗi thì cả file không lưu', () => {
    const rows = [
      { line: 2, serial: 'PIN-T20P-01', value: 90, date: today },
      { line: 3, serial: 'PIN-LA', value: 90, date: today },
      { line: 4, serial: 'PIN-T20P-02', value: NaN, date: today },
      { line: 5, serial: 'PIN-T20P-01', value: 91, date: today },
      { line: 6, serial: 'PIN-T30-04', value: 91, date: today },
    ]
    expect(sohRowErrors(data, rows, today).map((item) => item.line)).toEqual([3, 4, 5, 6])
    expect(() => recordSoh(data, actor, rows, 'IMPORT')).toThrow('4 dòng lỗi')
    expect(currentSoh(battery('PIN-T20P-01')).value).toBe(96)
  })

  it('SoH quá 30 ngày thì cần đo lại', () => {
    expect(isSohExpired(battery('PIN-T25-01'), now)).toBe(true)
    expect(isSohExpired(battery('PIN-T20P-01'), now)).toBe(false)
  })
})

describe('bảo trì', () => {
  it('ưu tiên phiếu mở rồi đến giờ mở gần nhất dù cùng ngày bảo trì', () => {
    const base = data.maintenance[0]
    const older = { ...base, result: 'DONE' as const, recordedAt: '2026-12-30T02:00:00Z' }
    const newer = { ...older, recordedAt: '2026-12-30T03:00:00Z' }
    const open = { ...older, result: null, endDate: null, recordedAt: '2026-12-29T02:00:00Z' }
    expect([older, newer, open].sort(compareMaintenance)).toEqual([open, newer, older])
  })

  it('mỗi drone chỉ một phiếu mở; hoàn thành và đủ pin thì về Sẵn sàng', () => {
    const start = { content: 'Kiểm tra', startDate: today }
    expect(() => startMaintenance(data, actor, 'd-t25-2', start)).toThrow('chưa đóng')
    expect(() => reopenDrone(data, actor, 'd-t25-2')).toThrow('phiếu bảo trì')
    expect(finishMaintenance(data, actor, 'BT-003', outcome)).toBe('available')
    expect(() => finishMaintenance(data, actor, 'BT-003', outcome)).toThrow('Phiếu đã đóng')
  })

  it('chưa hoàn thành hoặc thiếu pin thì vẫn không khả dụng', () => {
    expect(() => finishMaintenance(data, actor, 'BT-003', { ...outcome, result: 'NOT_DONE' })).toThrow('lý do')
    const waiting = { ...outcome, result: 'NOT_DONE' as const, reason: 'Chờ linh kiện' }
    expect(finishMaintenance(data, actor, 'BT-003', waiting)).toBe('unavailable')
    const id = startMaintenance(data, actor, 'd-t30-1', { content: 'Kiểm tra', startDate: today })
    expect(finishMaintenance(data, actor, id, outcome)).toBe('unavailable')
    expect(drone('d-t30-1').unavailableKind).toBe('NO_BATTERY')
  })

  it('kiểm tra ngày và linh kiện', () => {
    const part = { name: 'Cánh quạt', code: '', quantity: '0', note: '' }
    expect(() => finishMaintenance(data, actor, 'BT-003', { ...outcome, endDate: vnDate(now, -9) })).toThrow('từ')
    expect(() => finishMaintenance(data, actor, 'BT-003', { ...outcome, parts: [part] })).toThrow('số nguyên')
    expect(() =>
      finishMaintenance(data, actor, 'BT-003', { ...outcome, parts: [{ ...part, name: '', quantity: '1' }] }),
    ).toThrow('nhập tên')
  })
})

describe('ảnh hưởng tới lịch bay', () => {
  const person = { customerId: '', name: actor.name, now: actor.now }
  let requests: RequestsData
  let droneId: string
  beforeEach(() => {
    requests = seedRequests('KH-01', 'Nguyễn Văn An', now, 'Trần Minh Quân', 'Lê Hoàng Nam')
    droneId = requests.missionTickets.flatMap((ticket) => ticket.logs).find((log) => log.status === 'PLANNED')!.droneId
  })

  it('đổi thông số thì chuyến giữ drone nhưng phải xem lại', () => {
    const [{ ticket, log }] = plannedFlights(requests, [droneId])
    reviewFlights(requests, person, [droneId], 'Vừa thay pin.')
    expect(log.review).toContain('Vừa thay pin.')
    expect(log.released).toBeFalsy()
    expect(isStale(ticket, log)).toBe(true)
  })

  it('drone hỏng thì trả chỗ, chuyến phải chọn drone khác', () => {
    const [flight] = plannedFlights(requests, [droneId])
    releaseFlights(requests, person, droneId, 'Hỏng cánh quạt.')
    expect(flight.log.review).toContain('Cần chọn drone khác')
    expect(plannedFlights(requests, [droneId])).toEqual([])
  })

  it('drone đã trả chỗ thì chuyến khác cùng giờ chọn được', () => {
    const [{ ticket, log }] = plannedFlights(requests, [droneId])
    const other = requests.missionTickets.find((item) => item.code !== ticket.code)!
    const resource = { id: droneId, name: 'X', model: 'T20P', problem: '', maxFlightTimeMin: 15 }
    const problem = () => droneOptions(requests, other, slotOf(log), [resource], null)[0].problem
    expect(problem()).toBe('Trùng lịch')
    releaseFlights(requests, person, droneId, 'Hỏng cánh quạt.')
    expect(problem()).toBe('')
  })
})

it('việc cần làm gồm phiếu bảo trì chưa đóng, drone thiếu pin và pin cần đo lại', () => {
  expect(technicianItems(data, now).map((item) => [item.title, item.step.cta])).toEqual([
    ['T25(2)', 'Ghi kết quả'],
    ['T30(1)', 'Gắn pin'],
    ['PIN-T25-01', 'Cập nhật SoH'],
  ])
})
