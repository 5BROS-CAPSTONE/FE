import { vnDate } from '@/features/requests/dates'
import type { FleetData } from '@/features/fleet/fleetRules'
import type { Battery, Drone, MaintenanceTicket, ProfileSpecs, StatusChange, UavProfile } from '@/types'

// Dữ liệu mẫu đội drone theo prototype S1, S2; thông số lấy từ "[5BROS] Danh Sach Thong So Drone".
export const COOPERATIVE = 'HTX Nông Nghiệp Tháp Mười'

const dji = (specs: Omit<ProfileSpecs, 'manufacturer' | 'capabilities' | 'sourceUrl' | 'sourceDate' | CommonKey>) => ({
  manufacturer: 'DJI',
  batteriesPerDrone: 1,
  maxWindMs: 6,
  minTempC: 0,
  maxTempC: 45,
  maxSpeedMs: 10,
  ...specs,
})
type CommonKey = 'batteriesPerDrone' | 'maxWindMs' | 'minTempC' | 'maxTempC' | 'maxSpeedMs'

export function seedFleet(now: Date, technician: string): FleetData {
  const day = (ago: number) => vnDate(now, -ago)
  const time = (ago: number, clock: string) => new Date(`${day(ago)}T${clock}:00+07:00`).toISOString()

  const profile = (id: string, ago: number, base: ReturnType<typeof dji>): UavProfile => {
    const specs: ProfileSpecs = {
      ...base,
      capabilities: ['SPRAY', 'FERTILIZE'],
      sourceUrl: '',
      sourceDate: '',
    }
    return {
      ...specs,
      id,
      version: 1,
      status: 'active',
      updatedAt: time(ago, '08:00'),
      versions: [{ version: 1, createdAt: time(ago, '08:00'), createdBy: technician, note: 'Khởi tạo', specs }],
    }
  }
  const t20p = profile(
    'p-t20p',
    200,
    dji({
      model: 'Agras T20P',
      emptyWeightKg: 26,
      mtowKg: 52,
      maxPayloadKg: 20,
      batteryCapacityAh: 13,
      batteryEnergyWh: 679,
      maxFlightTimeMin: 14.5,
    }),
  )
  // Nguồn thông số lấy theo prototype S1-03, S1-07.
  Object.assign(t20p, { sourceUrl: 'https://www.dji.com/t20p/specs', sourceDate: day(95) })
  t20p.version = 2
  t20p.updatedAt = time(95, '09:30')
  const latest: ProfileSpecs = {
    ...t20p.versions[0].specs,
    sourceUrl: t20p.sourceUrl,
    sourceDate: t20p.sourceDate,
  }
  t20p.versions = [
    { ...t20p.versions[0], version: 2, createdAt: time(95, '09:30'), note: 'Cập nhật thời gian bay', specs: latest },
    { ...t20p.versions[0], specs: { ...latest, sourceDate: day(200), maxFlightTimeMin: 15.5 } },
  ]
  const profiles = [
    t20p,
    profile(
      'p-t25',
      90,
      dji({
        model: 'Agras T25',
        emptyWeightKg: 25.4,
        mtowKg: 52,
        maxPayloadKg: 20,
        batteryCapacityAh: 15.5,
        batteryEnergyWh: 809,
        maxFlightTimeMin: 14.5,
      }),
    ),
    profile(
      'p-t30',
      70,
      dji({
        model: 'Agras T30',
        emptyWeightKg: 26.3,
        mtowKg: 66.5,
        maxPayloadKg: 30,
        batteryCapacityAh: 29,
        batteryEnergyWh: null,
        maxFlightTimeMin: 20.5,
      }),
    ),
    profile(
      'p-t50',
      72,
      dji({
        model: 'Agras T50',
        emptyWeightKg: 39.9,
        mtowKg: 92,
        maxPayloadKg: 40,
        batteryCapacityAh: 30,
        batteryEnergyWh: 1567,
        maxFlightTimeMin: 16.5,
      }),
    ),
  ]

  const added = (ago: number): StatusChange => ({
    at: time(ago, '14:00'),
    by: technician,
    from: 'new',
    to: 'unavailable',
    reason: 'Chưa gắn pin',
  })
  const ready = (ago: number): StatusChange => ({
    at: time(ago, '09:30'),
    by: technician,
    from: 'unavailable',
    to: 'available',
    reason: 'Mở lại, đủ pin theo UAV Profile',
  })
  const drone = (id: string, name: string, serial: string, profileId: string, more: Partial<Drone> = {}): Drone => ({
    id,
    name,
    serial,
    profileId,
    status: 'available',
    unavailableKind: null,
    unavailableReason: null,
    addedAt: time(200, '14:00'),
    history: [ready(196), added(200)],
    changes: [],
    ...more,
  })
  const checking = 'Thay cánh quạt, kiểm tra động cơ số 2'
  const drones = [
    drone('d-t20p-1', 'T20P(1)', '1581F6T20P0001', 'p-t20p'),
    drone('d-t20p-2', 'T20P(2)', '1581F6T20P0002', 'p-t20p', {
      changes: [{ at: time(198, '10:15'), by: technician, field: 'Tên drone', from: 'T20P-02', to: 'T20P(2)' }],
    }),
    drone('d-t20p-3', 'T20P(3)', '1581F6T20P0003', 'p-t20p'),
    drone('d-t25-1', 'T25(1)', '1581F6T25A0001', 'p-t25'),
    drone('d-t25-2', 'T25(2)', '1581F6T25A0002', 'p-t25', {
      status: 'unavailable',
      unavailableKind: 'MAINTENANCE',
      unavailableReason: `Bảo trì: ${checking}`,
      history: [
        {
          at: time(2, '10:00'),
          by: technician,
          from: 'available',
          to: 'unavailable',
          reason: `Bảo trì: ${checking}`,
        },
        ready(196),
        added(200),
      ],
    }),
    drone('d-t25-3', 'T25(3)', '1581F6T25A0003', 'p-t25', {
      status: 'retired',
      history: [
        { at: time(60, '16:00'), by: technician, from: 'unavailable', to: 'retired', reason: 'Ngưng sử dụng' },
        added(200),
      ],
    }),
    drone('d-t30-1', 'T30(1)', '1581F6T30A0001', 'p-t30', {
      status: 'unavailable',
      unavailableKind: 'NO_BATTERY',
      unavailableReason: 'Chưa gắn pin',
      addedAt: time(60, '14:00'),
      history: [added(60)],
    }),
  ]

  const battery = (
    code: string,
    profileId: string,
    capacityAh: number,
    droneId: string | null,
    readings: [ago: number, value: number][],
    more: Partial<Battery> = {},
  ): Battery => ({
    code,
    profileId,
    capacityAh,
    droneId,
    slot: droneId ? 1 : null,
    attachedAt: droneId ? time(196, '09:00') : null,
    retiredAt: null,
    addedAt: time(200, '15:00'),
    addedBy: technician,
    soh: readings.map(([ago, value], index) => ({
      date: day(ago),
      value,
      by: technician,
      source: index === readings.length - 1 ? 'INIT' : index ? 'MANUAL' : 'IMPORT',
    })),
    mounts: droneId
      ? [{ droneId, slot: 1, from: time(196, '09:00'), to: null, by: technician, removedBy: '', reason: '' }]
      : [],
    ...more,
  })
  const second = battery('PIN-T20P-02', 'p-t20p', 13, 'd-t20p-2', [
    [6, 96],
    [40, 97],
    [200, 100],
  ])
  second.mounts.push({
    droneId: 'd-t20p-1',
    slot: 1,
    from: time(199, '08:00'),
    to: time(197, '16:00'),
    by: technician,
    removedBy: technician,
    reason: 'Điều chuyển sang T20P(2)',
  })
  const batteries = [
    battery('PIN-T20P-01', 'p-t20p', 13, 'd-t20p-1', [
      [6, 96],
      [200, 100],
    ]),
    second,
    battery('PIN-T20P-03', 'p-t20p', 13, null, [
      [11, 98],
      [200, 100],
    ]),
    battery('PIN-T20P-04', 'p-t20p', 13, 'd-t20p-3', [
      [6, 95],
      [200, 100],
    ]),
    battery('PIN-T25-01', 'p-t25', 15.5, 'd-t25-2', [
      [46, 88],
      [200, 100],
    ]),
    battery('PIN-T25-02', 'p-t25', 15.5, 'd-t25-1', [
      [6, 93],
      [200, 100],
    ]),
    battery(
      'PIN-T30-04',
      'p-t30',
      29,
      null,
      [
        [85, 61],
        [200, 100],
      ],
      { retiredAt: time(80, '10:00') },
    ),
  ]

  const ticket = (value: Pick<MaintenanceTicket, 'id' | 'droneId' | 'content' | 'startDate'>): MaintenanceTicket => ({
    endDate: null,
    openedBy: technician,
    closedBy: '',
    result: null,
    reason: '',
    note: '',
    parts: [],
    batteries: '',
    ...value,
  })
  const maintenance: MaintenanceTicket[] = [
    ticket({ id: 'BT-003', droneId: 'd-t25-2', content: checking, startDate: day(2) }),
    {
      ...ticket({
        id: 'BT-002',
        droneId: 'd-t20p-2',
        content: 'Thay cánh quạt số 3, kiểm tra động cơ',
        startDate: day(55),
      }),
      endDate: day(54),
      closedBy: technician,
      result: 'DONE',
      note: 'Động cơ hoạt động bình thường',
      parts: [{ name: 'Cánh quạt CW', code: 'P-3011', quantity: 1, note: 'Gãy mép' }],
      batteries: '1/1',
    },
    {
      ...ticket({ id: 'BT-001', droneId: 'd-t20p-2', content: 'Kiểm tra cảm biến radar', startDate: day(110) }),
      endDate: day(108),
      closedBy: technician,
      result: 'NOT_DONE',
      reason: 'Chờ hãng gửi cảm biến thay thế',
      batteries: '1/1',
    },
  ]
  return { profiles, drones, batteries, maintenance }
}
