import { apiRequest } from '@/auth/api'
import type { Permission } from '@/auth/model'
import { compareMaintenance } from './fleetRules'
import type { Battery, Drone, MaintenanceTicket, ProfileSpecs, UavProfile } from '@/types'
import type { FleetData } from './fleetRules'
import { droneStatusLabels, unavailableLabels } from './labels'

type Page<T> = { items: T[]; totalPages: number }
type Specifications = {
  emptyWeightKg: number
  maxTakeoffWeightKg: number
  maxPayloadKg: number
  batteryCapacityAh: number
  batteryEnergyWh: number | null
  batteryCount: number
  maxWindSpeedMps: number
  minOperatingTemperatureC: number
  maxOperatingTemperatureC: number
  maxSpeedMps: number
  maxFlightTimeMinutes: number
  reserveEnergyWh?: number | null
  energyConsumptionWhPerKm?: number | null
}
interface Revision {
  versionNo: number
  createdByName?: string | null
  createdAt: string
  changeReason?: string
  specifications: Specifications
  capabilities: string[]
  sourceUrl: string | null
  sourceAccessedOn: string | null
}
export interface ProfileDto extends Revision {
  activeDroneCount?: number | null
  id: string
  manufacturer: string
  modelName: string
  active: boolean
  updatedAt: string
  version: number
  notes?: string
  dataStatus?: string
}
interface DroneDto {
  id: string
  serial: string
  name: string
  status: string
  uavProfile: ProfileDto
  version: number
  createdAt: string
  unavailableReasonCode: string | null
  unavailableReasonDetail: string | null
  batteryInstallation?: { batteryIds: string[] }
  reservations: NonNullable<Drone['reservations']>
}
interface Lifecycle {
  installedBatteries: {
    id: string
    serial: string
    uavProfileId: string
    nominalCapacityAh: number
    slot: number
    installedAt: string
    stateOfHealth: number
  }[]
  history: {
    previousStatus: string | null
    newStatus: string
    reasonDetail: string | null
    reasonCode: string | null
    changedAt: string
    changedByName?: string | null
  }[]
  informationChanges: {
    field: string
    previousValue: string
    newValue: string
    changedAt: string
    changedByName?: string | null
  }[]
}
interface BatteryDto {
  deactivatedAt?: string | null
  id: string
  version: number
  serial: string
  uavProfileId: string
  nominalCapacityAh: number
  status: string
  droneId: string | null
  slot: number | null
  sohPercent: number
  sohMeasuredAt: string
  sohExpired: boolean
  createdAt: string
  createdByName?: string | null
}
interface BatteryDetails {
  battery: BatteryDto
  sohHistory: { percent: number; source: string; measuredAt: string; measuredByName?: string | null }[]
  installationHistory: {
    droneId: string
    slot: number
    installedAt: string
    installedByName?: string | null
    removedAt: string | null
    removedBy: string | null
    removedByName?: string | null
    reason: string
  }[]
}
interface MaintenanceDto {
  id: string
  droneId: string
  status: string
  description: string
  recordedAt?: string
  startedOn: string
  endedOn: string | null
  openedByName?: string | null
  closedBy: string | null
  closedByName?: string | null
  notes: string
  closeReason: string
  requiredBatteryCountAtClose: number
  installedBatteryCountAtClose: number
  parts: { name: string; partNumber: string; quantity: number; notes: string }[]
}
export interface FleetSnapshot extends FleetData {
  profileRecords: Map<string, ProfileDto>
  droneRecords: Map<string, DroneDto>
  batteryRecords: Map<string, BatteryDto>
}
// Một số bản ghi cũ dùng mã năng lực dài. Giữ mã cũ khi người dùng chỉ sửa thông số.
function toCapability(code: string): ProfileSpecs['capabilities'][number] | undefined {
  switch (code.toUpperCase()) {
    case 'SPRAYING':
    case 'SPRAY':
      return 'SPRAY'
    case 'FERTILIZING':
    case 'FERTILIZE':
      return 'FERTILIZE'
    case 'SURVEYING':
    case 'SURVEY':
      return 'SURVEY'
  }
}
function capabilityCodes(selected: ProfileSpecs['capabilities'], previous: string[] = []) {
  const kept = previous.filter((code) => {
    const known = toCapability(code)
    return !known || selected.includes(known)
  })
  return [...kept, ...selected.filter((item) => !kept.some((code) => toCapability(code) === item))]
}
function specs(p: ProfileDto, r: Revision): ProfileSpecs {
  const s = r.specifications
  return {
    manufacturer: p.manufacturer,
    model: p.modelName,
    emptyWeightKg: s.emptyWeightKg,
    mtowKg: s.maxTakeoffWeightKg,
    maxPayloadKg: s.maxPayloadKg,
    batteryCapacityAh: s.batteryCapacityAh,
    batteryEnergyWh: s.batteryEnergyWh ?? null,
    batteriesPerDrone: s.batteryCount,
    maxWindMs: s.maxWindSpeedMps,
    minTempC: s.minOperatingTemperatureC,
    maxTempC: s.maxOperatingTemperatureC,
    maxSpeedMs: s.maxSpeedMps,
    maxFlightTimeMin: s.maxFlightTimeMinutes,
    capabilities: [...new Set(r.capabilities.map(toCapability).filter((item) => item !== undefined))],
    sourceUrl: r.sourceUrl ?? '',
    sourceDate: r.sourceAccessedOn ?? '',
  }
}
export function profileBody(input: ProfileSpecs, previous?: ProfileDto, changeReason?: string) {
  return {
    manufacturer: input.manufacturer,
    modelName: input.model,
    specifications: {
      ...previous?.specifications,
      emptyWeightKg: input.emptyWeightKg,
      maxTakeoffWeightKg: input.mtowKg,
      maxPayloadKg: input.maxPayloadKg,
      batteryCapacityAh: input.batteryCapacityAh,
      batteryEnergyWh: input.batteryEnergyWh,
      batteryCount: input.batteriesPerDrone,
      maxWindSpeedMps: input.maxWindMs,
      minOperatingTemperatureC: input.minTempC,
      maxOperatingTemperatureC: input.maxTempC,
      maxSpeedMps: input.maxSpeedMs,
      maxFlightTimeMinutes: input.maxFlightTimeMin,
    },
    capabilities: capabilityCodes(input.capabilities, previous?.capabilities),
    sourceUrl: input.sourceUrl.trim() || null,
    sourceAccessedOn: input.sourceDate || null,
    notes: previous?.notes,
    dataStatus: previous?.dataStatus,
    version: previous?.version,
    changeReason,
  }
}
const statusOf = (status: string): Drone['status'] => {
  switch (status) {
    case 'AVAILABLE':
      return 'available'
    case 'IN_MISSION':
      return 'in-mission'
    case 'RETIRED':
      return 'retired'
    default:
      return 'unavailable'
  }
}
const measuredDate = (time: string) =>
  !time ? '' : new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date(time))
function batteryView(b: BatteryDto, details?: BatteryDetails): Battery {
  const mounts = (details?.installationHistory ?? []).map((i) => ({
    droneId: i.droneId,
    slot: i.slot,
    from: i.installedAt,
    to: i.removedAt,
    by: i.installedByName || '—',
    removedBy: i.removedBy ? i.removedByName || '—' : '',
    reason: i.reason === 'DRONE_RETIRED' ? 'Drone ngưng sử dụng' : (i.reason ?? ''),
  }))
  return {
    id: b.id,
    code: b.serial,
    profileId: b.uavProfileId,
    capacityAh: b.nominalCapacityAh,
    droneId: b.droneId,
    slot: b.slot,
    attachedAt: mounts.find((m) => !m.to)?.from ?? null,
    retiredAt: b.deactivatedAt ?? null,
    retired: b.status === 'RETIRED',
    addedAt: b.createdAt,
    addedBy: b.createdByName || '—',
    expired: b.sohExpired ?? undefined,
    mounts,
    soh: details?.sohHistory
      .toSorted((a, b) => b.measuredAt.localeCompare(a.measuredAt))
      .map((r) => ({
        date: measuredDate(r.measuredAt),
        value: r.percent,
        by: r.measuredByName || '—',
        source: r.source === 'IMPORT' ? 'IMPORT' : r.source === 'MANUAL' ? 'MANUAL' : 'INIT',
      })) ?? [{ date: measuredDate(b.sohMeasuredAt), value: b.sohPercent, source: 'INIT', by: b.createdByName || '—' }],
  }
}
function ticketView(t: MaintenanceDto): MaintenanceTicket {
  return {
    id: t.id,
    droneId: t.droneId,
    content: t.description,
    recordedAt: t.recordedAt,
    startDate: t.startedOn,
    endDate: t.endedOn,
    openedBy: t.openedByName || '—',
    closedBy: t.closedBy ? t.closedByName || '—' : '',
    result: !t.endedOn ? null : t.status === 'COMPLETED' ? 'DONE' : 'NOT_DONE',
    reason: t.closeReason ?? '',
    note: t.notes ?? '',
    parts: t.parts.map((p) => ({ name: p.name, code: p.partNumber ?? '', quantity: p.quantity, note: p.notes ?? '' })),
    batteries: t.endedOn ? t.installedBatteryCountAtClose + '/' + t.requiredBatteryCountAtClose : '',
  }
}
const statusReasons = new Map([
  ['NO_BATTERIES', 'Chưa đủ pin'],
  ['REOPENED', 'Mở lại drone'],
  ['RETIRED', droneStatusLabels.retired],
  ['MAINTENANCE', 'Đang bảo trì'],
  ['MAINTENANCE_COMPLETED', 'Hoàn thành bảo trì'],
  ['OTHER', unavailableLabels.OTHER],
])
const droneFields = new Map([
  ['name', 'Tên drone'],
  ['uavProfile', 'UAV Profile'],
])
function droneView(d: DroneDto, life?: Lifecycle): Drone {
  const reason = d.unavailableReasonCode
  return {
    id: d.id,
    name: d.name,
    serial: d.serial,
    profileId: d.uavProfile.id,
    status: statusOf(d.status),
    unavailableKind:
      reason === 'MAINTENANCE' ? 'MAINTENANCE' : reason === 'NO_BATTERIES' ? 'NO_BATTERY' : reason ? 'OTHER' : null,
    unavailableReason: d.unavailableReasonDetail?.trim() || statusReasons.get(reason ?? '') || null,
    addedAt: d.createdAt,
    reservations: d.reservations ?? [],
    installedCount: d.batteryInstallation?.batteryIds.length,
    history: (life?.history ?? []).map((h) => ({
      at: h.changedAt,
      by: h.changedByName || '—',
      from: !h.previousStatus || h.previousStatus === 'CREATED' ? 'new' : statusOf(h.previousStatus),
      to: statusOf(h.newStatus),
      reason: h.reasonDetail?.trim() || statusReasons.get(h.reasonCode ?? '') || '—',
    })),
    changes: (life?.informationChanges ?? []).map((c) => ({
      field: droneFields.get(c.field) ?? 'Thông tin khác',
      from: c.previousValue,
      to: c.newValue,
      by: c.changedByName || '—',
      at: c.changedAt,
    })),
  }
}
async function mapLimit<T, R>(items: T[], task: (item: T) => Promise<R>) {
  const result: R[] = []
  let next = 0
  async function worker() {
    while (next < items.length) {
      const i = next++
      result[i] = await task(items[i])
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, items.length) }, worker))
  return result
}
export async function loadFleet(
  token: string,
  permissions: Permission[],
  path: string,
  signal?: AbortSignal,
): Promise<FleetSnapshot> {
  const get = <T>(url: string) => apiRequest<T>(url, token, { signal })
  // Danh sách dùng chung để tính vị trí pin, kiểm tra trùng và hiển thị bộ lọc.
  // Chỉ lấy lịch sử/chi tiết của bản ghi đang mở.
  async function pages<T>(url: string) {
    const items: T[] = []
    for (let page = 0; ; page++) {
      const result = await get<Page<T>>(url + '?size=100&page=' + page)
      items.push(...result.items)
      if (!Number.isInteger(result.totalPages)) throw new Error('Phản hồi phân trang đội drone không hợp lệ.')
      if (page + 1 >= result.totalPages) return items
    }
  }
  const dronePath = path.match(/^\/staff\/drones\/([^/]+)/)?.[1]
  const batteryPath = path.match(/^\/staff\/pin\/([^/]+)/)?.[1]
  const readDrone = permissions.includes('drone:read')
  const readBattery = permissions.includes('battery:read')
  const [models, devices, cells] = await Promise.all([
    permissions.includes('uav-profile:read') ? pages<ProfileDto>('/uav-profiles') : [],
    readDrone ? pages<DroneDto>('/drones') : [],
    readBattery ? pages<BatteryDto>('/batteries') : [],
  ])
  const profiles = await mapLimit(models, async (p): Promise<UavProfile> => {
    const root = '/uav-profiles/' + p.id
    const revisions = path.endsWith('/uav-profiles/' + p.id) ? await pages<Revision>(root + '/versions') : []
    const using =
      !readDrone && path.startsWith('/staff/uav-profiles/' + p.id)
        ? (
            await get<{ drones: { id: string; name: string; serial: string; status: string }[] }>(root + '/lifecycle')
          ).drones.map((d) => ({ ...d, status: statusOf(d.status) }))
        : undefined
    return {
      ...specs(p, p),
      id: p.id,
      version: p.versionNo,
      status: p.active ? 'active' : 'retired',
      updatedAt: p.updatedAt,
      using,
      activeDroneCount: p.activeDroneCount ?? undefined,
      versions: (revisions.length ? revisions : [{ ...p, changeReason: p.notes }])
        .map((r) => ({
          version: r.versionNo,
          createdAt: r.createdAt,
          createdBy: r.createdByName || '—',
          note: r.changeReason ?? '',
          specs: specs(p, r),
        }))
        .sort((a, b) => b.version - a.version),
    }
  })
  const details = await mapLimit(devices, async (d) => {
    const root = '/drones/' + d.id
    const selected = dronePath === d.id
    const life = selected ? await get<Lifecycle>(root + '/lifecycle') : undefined
    const tickets =
      path === '/staff/bao-tri' || selected || (d.status === 'UNAVAILABLE' && d.unavailableReasonCode === 'MAINTENANCE')
        ? await pages<MaintenanceDto>(root + '/maintenance')
        : []
    return { drone: droneView(d, life), life, tickets }
  })
  const installations = new Map(
    details.flatMap(({ life }) => (life?.installedBatteries ?? []).map((b) => [b.id, b.installedAt] as const)),
  )
  const batteries = await mapLimit(cells, async (b) => {
    const detail =
      batteryPath && decodeURIComponent(batteryPath) === b.serial
        ? await get<BatteryDetails>('/batteries/' + b.id)
        : undefined
    const battery = batteryView(detail?.battery ?? b, detail)
    battery.attachedAt ??= installations.get(b.id) ?? null
    return battery
  })
  if (!readBattery)
    for (const { life, drone } of details)
      for (const b of life?.installedBatteries ?? []) {
        batteries.push({
          id: b.id,
          code: b.serial,
          profileId: b.uavProfileId,
          capacityAh: b.nominalCapacityAh,
          slot: b.slot,
          droneId: drone.id,
          attachedAt: b.installedAt,
          retiredAt: null,
          addedAt: b.installedAt,
          addedBy: '',
          mounts: [],
          soh: [{ date: '', value: b.stateOfHealth, source: 'INIT', by: '' }],
        })
      }
  return {
    profiles,
    drones: details.map((x) => x.drone),
    batteries,
    maintenance: details.flatMap((x) => x.tickets.map(ticketView)).sort(compareMaintenance),
    profileRecords: new Map(models.map((p) => [p.id, p])),
    droneRecords: new Map(devices.map((d) => [d.id, d])),
    batteryRecords: new Map(cells.map((b) => [b.serial, b])),
  }
}
