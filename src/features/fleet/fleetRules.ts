import { formatDay, vnDate } from '@/features/requests/dates'
import { nextCode, requireText, RuleError } from '@/features/requests/ticketRules'
import type {
  Battery,
  Drone,
  DroneStatus,
  MaintenanceResult,
  MaintenanceTicket,
  ProfileSpecs,
  ReplacedPart,
  SohSource,
  UavProfile,
  UnavailableKind,
} from '@/types'

export interface FleetData {
  profiles: UavProfile[]
  drones: Drone[]
  batteries: Battery[]
  /** Mới nhất đứng đầu. */
  maintenance: MaintenanceTicket[]
}

export interface FleetActor {
  name: string
  now: string
  /** Mã các drone đang bay, lấy từ chuyến bay. */
  flying: string[]
}

/** Số ngày bản đo SoH còn dùng được, trùng "Hạn SoH" mặc định trong cấu hình vận hành của Admin. */
export const sohMaxAgeDays = 30

/* ---- Tra cứu ---- */

export function profileOf(data: FleetData, id: string) {
  const profile = data.profiles.find((item) => item.id === id)
  if (!profile) throw new RuleError('Không tìm thấy UAV Profile.')
  return profile
}

function droneOf(data: FleetData, id: string) {
  const drone = data.drones.find((item) => item.id === id)
  if (!drone) throw new RuleError('Không tìm thấy drone.')
  return drone
}

function batteryOf(data: FleetData, code: string) {
  const battery = data.batteries.find((item) => item.code === code)
  if (!battery) throw new RuleError('Không tìm thấy pin.')
  return battery
}

export const batteryStatus = (battery: Battery) =>
  battery.retired || battery.retiredAt ? 'retired' : battery.droneId ? 'attached' : 'unassigned'

export const attachedTo = (data: Pick<FleetData, 'batteries'>, droneId: string) =>
  data.batteries.filter((battery) => battery.droneId === droneId).toSorted((a, b) => (a.slot ?? 0) - (b.slot ?? 0))

export const activeDrones = (
  data: Pick<FleetData, 'drones'> & Partial<Pick<FleetData, 'profiles'>>,
  profileId: string,
) =>
  data.profiles?.find((profile) => profile.id === profileId)?.using ??
  data.drones.filter((drone) => drone.profileId === profileId && drone.status !== 'retired')

export function compareMaintenance(a: MaintenanceTicket, b: MaintenanceTicket) {
  return (
    Number(!!a.result) - Number(!!b.result) ||
    Date.parse(b.recordedAt ?? b.startDate) - Date.parse(a.recordedAt ?? a.startDate)
  )
}

export const openTicket = (data: Pick<FleetData, 'maintenance'>, droneId: string) =>
  data.maintenance.find((ticket) => ticket.droneId === droneId && !ticket.result)

/** Pin rảnh cùng dòng, gắn được vào drone. */
export const spareBatteries = (data: Pick<FleetData, 'batteries'>, profileId: string) =>
  data.batteries.filter((battery) => battery.profileId === profileId && batteryStatus(battery) === 'unassigned')

export const freeSlots = (data: FleetData, drone: Drone) => {
  const used = attachedTo(data, drone.id).map((battery) => battery.slot)
  const total = profileOf(data, drone.profileId).batteriesPerDrone
  return Array.from({ length: total }, (_, index) => index + 1).filter((slot) => !used.includes(slot))
}

export const batteryCount = (data: FleetData, drone: Drone) =>
  `${drone.installedCount ?? attachedTo(data, drone.id).length}/${profileOf(data, drone.profileId).batteriesPerDrone}`

export const currentSoh = (battery: Battery) => battery.soh[0]

export const isSohExpired = (battery: Battery, now: Date) =>
  battery.expired ?? currentSoh(battery).date < vnDate(now, -sohMaxAgeDays)

export const profileLabel = (profile: Pick<UavProfile, 'model' | 'version'>) => `${profile.model} – v${profile.version}`

/* ---- Kiểm tra chung ---- */

const isDay = (text: string) => /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(Date.parse(text))

function pastDayProblem(date: string, today: string, label: string) {
  if (!isDay(date)) return `Vui lòng nhập ${label}`
  return date > today ? `${label} không được ở tương lai` : ''
}

function requirePastDay(date: string, actor: FleetActor, label: string) {
  const problem = pastDayProblem(date, vnDate(new Date(actor.now)), label)
  if (problem) throw new RuleError(problem)
  return date
}

function sohValueProblem(value: number) {
  return value >= 0 && value <= 100 ? '' : 'SoH phải từ 0 đến 100'
}

export function sohProblem(value: number, date: string, today: string) {
  return sohValueProblem(value) || pastDayProblem(date, today, 'Ngày đo')
}

function requireLanded(drone: Drone, actor: FleetActor, action: string) {
  if (actor.flying.includes(drone.id))
    throw new RuleError(`${drone.name} đang bay. ${action} sau khi chuyến bay kết thúc.`)
  if (drone.status === 'retired') throw new RuleError(`${drone.name} đã ngưng sử dụng nên chỉ xem được.`)
}

function setStatus(
  drone: Drone,
  actor: FleetActor,
  to: DroneStatus,
  reason: string,
  kind: UnavailableKind | null = null,
) {
  drone.history.unshift({ at: actor.now, by: actor.name, from: drone.status, to, reason })
  drone.status = to
  drone.unavailableKind = kind
  drone.unavailableReason = kind ? reason : null
}

function change(drone: Drone, actor: FleetActor, field: string, from: string, to: string) {
  if (from !== to) drone.changes.unshift({ at: actor.now, by: actor.name, field, from, to })
}

/* ---- UAV Profile ---- */

export function createProfile(data: FleetData, actor: FleetActor, specs: ProfileSpecs) {
  if (data.profiles.some((item) => item.model.toLowerCase() === specs.model.toLowerCase()))
    throw new RuleError('Tên model đã tồn tại')
  const id = `p-${specs.model.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`
  data.profiles.push({
    ...specs,
    id,
    version: 1,
    status: 'active',
    updatedAt: actor.now,
    versions: [{ version: 1, createdAt: actor.now, createdBy: actor.name, note: 'Khởi tạo', specs }],
  })
  return id
}

/** Không ghi đè: mỗi lần lưu tạo phiên bản mới, đánh giá cũ vẫn tham chiếu phiên bản cũ. */
export function updateProfile(data: FleetData, actor: FleetActor, id: string, specs: ProfileSpecs, note: string) {
  const profile = profileOf(data, id)
  if (profile.status === 'retired') throw new RuleError('UAV Profile đã ngưng sử dụng nên không sửa được.')
  if (specs.manufacturer !== profile.manufacturer || specs.model !== profile.model)
    throw new RuleError('Không sửa được hãng và tên model.')
  if (specs.batteriesPerDrone !== profile.batteriesPerDrone && activeDrones(data, id).length)
    throw new RuleError('Không đổi được số pin khi còn drone đang dùng profile này.')
  const keys = Object.keys(specs) as (keyof ProfileSpecs)[]
  if (keys.every((key) => JSON.stringify(specs[key]) === JSON.stringify(profile[key])))
    throw new RuleError('Chưa có thay đổi nào để lưu.')
  const version = profile.version + 1
  profile.versions.unshift({ version, createdAt: actor.now, createdBy: actor.name, note, specs })
  Object.assign(profile, specs, { version, updatedAt: actor.now })
  return version
}

export function retireProfile(data: FleetData, actor: FleetActor, id: string) {
  const profile = profileOf(data, id)
  const using = activeDrones(data, id).length
  if (using) throw new RuleError(`Còn ${using} drone chưa ngưng sử dụng thuộc profile này.`)
  profile.status = 'retired'
  profile.updatedAt = actor.now
}

/* ---- Drone ---- */

export interface DroneInput {
  name: string
  serial: string
  profileId: string
}

export function createDrone(data: FleetData, actor: FleetActor, input: DroneInput) {
  const name = requireText(input.name, 'Vui lòng nhập tên drone')
  const serial = requireText(input.serial, 'Vui lòng nhập serial')
  if (data.drones.some((item) => item.serial.toLowerCase() === serial.toLowerCase()))
    throw new RuleError('Serial đã có trong đội drone')
  if (profileOf(data, input.profileId).status !== 'active') throw new RuleError('UAV Profile đã ngưng sử dụng')
  const reason = 'Chưa gắn pin'
  const id = `d-${serial.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`
  data.drones.push({
    id,
    name,
    serial,
    profileId: input.profileId,
    // Drone mới chưa có pin nên chưa dùng được ngay.
    status: 'unavailable',
    unavailableKind: 'NO_BATTERY',
    unavailableReason: reason,
    addedAt: actor.now,
    history: [{ at: actor.now, by: actor.name, from: 'new', to: 'unavailable', reason }],
    changes: [],
  })
  return id
}

export function updateDrone(data: FleetData, actor: FleetActor, id: string, input: Omit<DroneInput, 'serial'>) {
  const drone = droneOf(data, id)
  if (drone.status === 'retired') throw new RuleError(`${drone.name} đã ngưng sử dụng nên chỉ xem được.`)
  const name = requireText(input.name, 'Vui lòng nhập tên drone')
  if (input.profileId !== drone.profileId) {
    if (attachedTo(data, id).length) throw new RuleError('Tháo hết pin trước khi đổi UAV Profile.')
    const next = profileOf(data, input.profileId)
    if (next.status !== 'active') throw new RuleError('UAV Profile đã ngưng sử dụng')
    change(drone, actor, 'UAV Profile', profileLabel(profileOf(data, drone.profileId)), profileLabel(next))
    drone.profileId = input.profileId
  }
  change(drone, actor, 'Tên drone', drone.name, name)
  drone.name = name
}

export function markUnavailable(data: FleetData, actor: FleetActor, id: string, reason: string) {
  const drone = droneOf(data, id)
  requireLanded(drone, actor, 'Chỉ đổi trạng thái được')
  if (drone.status !== 'available') throw new RuleError(`${drone.name} đang không khả dụng rồi.`)
  setStatus(drone, actor, 'unavailable', requireText(reason, 'Vui lòng nhập lý do'), 'OTHER')
}

/** Vì sao chưa mở lại được; rỗng là mở được. */
export function reopenProblem(data: FleetData, drone: Drone) {
  if (openTicket(data, drone.id)) return 'Drone đang bảo trì. Ghi kết quả phiếu bảo trì trước.'
  if (freeSlots(data, drone).length)
    return `Bộ pin ${batteryCount(data, drone)}, chưa đủ số pin theo ${profileLabel(profileOf(data, drone.profileId))}.`
  return ''
}

export function reopenDrone(data: FleetData, actor: FleetActor, id: string) {
  const drone = droneOf(data, id)
  if (drone.status !== 'unavailable') throw new RuleError('Chỉ mở lại drone đang không khả dụng.')
  const problem = reopenProblem(data, drone)
  if (problem) throw new RuleError(problem)
  setStatus(drone, actor, 'available', 'Mở lại, đủ pin theo UAV Profile')
}

export function retireDrone(data: FleetData, actor: FleetActor, id: string) {
  const drone = droneOf(data, id)
  requireLanded(drone, actor, 'Chỉ ngưng sử dụng được')
  if (openTicket(data, id)) throw new RuleError('Drone đang bảo trì. Ghi kết quả phiếu bảo trì trước khi ngưng.')
  for (const battery of attachedTo(data, id)) unmount(battery, actor, 'Drone ngưng sử dụng')
  setStatus(drone, actor, 'retired', 'Ngưng sử dụng')
}

/* ---- Pin ---- */

export interface BatteryInput {
  code: string
  profileId: string
  capacityAh: string
}

const toNumber = (text: string) => (text.trim() ? Number(text.replace(',', '.')) : NaN)

type BatteryFormInput = BatteryInput & { soh: string; sohDate: string }
export function batteryErrors(
  data: FleetData,
  input: BatteryInput | BatteryFormInput,
  today: string,
  current?: Battery,
) {
  const errors: Partial<Record<keyof BatteryFormInput, string>> = {}
  const code = input.code.trim().toUpperCase()
  if (!code) errors.code = 'Vui lòng nhập mã pin'
  else if (!/^[A-Z0-9._-]*\d[A-Z0-9._-]*$/.test(code))
    errors.code = 'Mã pin chỉ gồm chữ không dấu, số, dấu gạch và phải có ít nhất một số'
  else if (data.batteries.some((item) => item !== current && item.code.toUpperCase() === code))
    errors.code = 'Mã pin đã tồn tại'
  const capacityAh = toNumber(input.capacityAh)
  if (!Number.isFinite(capacityAh) || capacityAh <= 0) errors.capacityAh = 'Dung lượng danh định phải lớn hơn 0'
  else if (!/^\d{1,12}([.,]\d{1,6})?$/.test(input.capacityAh.trim()))
    errors.capacityAh = 'Nhập tối đa 12 chữ số phần nguyên và 6 chữ số thập phân'
  if (input.profileId !== current?.profileId && profileOf(data, input.profileId).status !== 'active')
    errors.profileId = 'Dòng drone đã ngưng sử dụng'
  if (!current && 'soh' in input) {
    const valueError = sohValueProblem(toNumber(input.soh))
    if (valueError) errors.soh = valueError
    const dateError = pastDayProblem(input.sohDate, today, 'Ngày đo')
    if (dateError) errors.sohDate = dateError
  }
  return errors
}

function requireBatteryInput(data: FleetData, input: BatteryInput, actor: FleetActor, current?: Battery) {
  const errors = batteryErrors(data, input, vnDate(new Date(actor.now)), current)
  const first = Object.values(errors)[0]
  if (first) throw new RuleError(first)
  return { code: input.code.trim().toUpperCase(), profileId: input.profileId, capacityAh: toNumber(input.capacityAh) }
}

export function addBattery(data: FleetData, actor: FleetActor, input: BatteryFormInput) {
  const values = requireBatteryInput(data, input, actor)
  const value = toNumber(input.soh)
  data.batteries.push({
    ...values,
    droneId: null,
    slot: null,
    attachedAt: null,
    retiredAt: null,
    addedAt: actor.now,
    addedBy: actor.name,
    soh: [{ date: input.sohDate, value, source: 'INIT', by: actor.name }],
    mounts: [],
  })
  return values.code
}

const mountedDrone = (data: FleetData, battery: Battery) =>
  battery.droneId ? data.drones.find((drone) => drone.id === battery.droneId) : undefined

/** Vì sao chưa sửa được pin; rỗng là sửa được. */
export function editBatteryProblem(data: FleetData, battery: Battery, flying: string[]) {
  if (battery.retired || battery.retiredAt) return 'Pin đã ngưng sử dụng nên chỉ xem được.'
  const drone = mountedDrone(data, battery)
  return drone && flying.includes(drone.id)
    ? `Pin đang gắn trên ${drone.name} đang bay. Chỉ sửa được khi drone không bay.`
    : ''
}

/** Trả true khi dung lượng của pin đang gắn thay đổi, tức kế hoạch bay phải xem lại. */
export function updateBattery(data: FleetData, actor: FleetActor, code: string, input: BatteryInput) {
  const battery = batteryOf(data, code)
  const problem = editBatteryProblem(data, battery, actor.flying)
  if (problem) throw new RuleError(problem)
  const values = requireBatteryInput(data, input, actor, battery)
  if (battery.droneId && values.profileId !== battery.profileId)
    throw new RuleError('Không đổi được dòng drone khi pin đang gắn.')
  const affects = !!battery.droneId && values.capacityAh !== battery.capacityAh
  Object.assign(battery, values)
  return affects
}

export function retireBatteryProblem(data: FleetData, battery: Battery) {
  if (battery.retired || battery.retiredAt) return 'Pin đã ngưng sử dụng.'
  const drone = mountedDrone(data, battery)
  return drone ? `Pin đang gắn vào ${drone.name}. Tháo hoặc thay pin trước khi ngưng.` : ''
}

export function retireBattery(data: FleetData, actor: FleetActor, code: string) {
  const battery = batteryOf(data, code)
  const problem = retireBatteryProblem(data, battery)
  if (problem) throw new RuleError(problem)
  battery.retiredAt = actor.now
}

function mount(battery: Battery, actor: FleetActor, droneId: string, slot: number) {
  Object.assign(battery, { droneId, slot, attachedAt: actor.now })
  battery.mounts.unshift({ droneId, slot, from: actor.now, to: null, by: actor.name, removedBy: '', reason: '' })
}

function unmount(battery: Battery, actor: FleetActor, reason: string) {
  const current = battery.mounts.find((item) => !item.to)
  if (current) Object.assign(current, { to: actor.now, removedBy: actor.name, reason })
  Object.assign(battery, { droneId: null, slot: null, attachedAt: null })
}

function requireSpare(data: FleetData, drone: Drone, code: string) {
  const battery = spareBatteries(data, drone.profileId).find((item) => item.code === code)
  if (!battery) throw new RuleError('Vui lòng chọn pin rảnh cùng dòng drone')
  return battery
}

export function attachBattery(data: FleetData, actor: FleetActor, droneId: string, code: string, slot: number) {
  const drone = droneOf(data, droneId)
  requireLanded(drone, actor, 'Chỉ gắn pin được')
  const free = freeSlots(data, drone)
  if (!free.length) throw new RuleError(`${drone.name} đã đủ ${batteryCount(data, drone)} pin.`)
  if (!free.includes(slot)) throw new RuleError('Vị trí lắp này đã có pin')
  mount(requireSpare(data, drone, code), actor, droneId, slot)
}

export function replaceBattery(
  data: FleetData,
  actor: FleetActor,
  droneId: string,
  oldCode: string,
  newCode: string,
  reason: string,
) {
  const drone = droneOf(data, droneId)
  requireLanded(drone, actor, 'Chỉ thay pin được')
  const old = batteryOf(data, oldCode)
  if (old.droneId !== droneId || !old.slot) throw new RuleError('Pin này không còn gắn trên drone.')
  const next = requireSpare(data, drone, newCode)
  const { slot } = old
  unmount(old, actor, reason.trim())
  mount(next, actor, droneId, slot)
}

export function detachBattery(data: FleetData, actor: FleetActor, droneId: string, code: string, reason: string) {
  const drone = droneOf(data, droneId)
  requireLanded(drone, actor, 'Chỉ tháo pin được')
  if (drone.status !== 'unavailable')
    throw new RuleError(`${drone.name} đang sẵn sàng. Chuyển sang Không khả dụng trước khi tháo pin.`)
  const battery = batteryOf(data, code)
  if (battery.droneId !== droneId) throw new RuleError('Pin này không còn gắn trên drone.')
  unmount(battery, actor, reason.trim())
}

/** Thêm một bản đo. Trả true khi SoH hiện hành đổi, để biết chuyến bay nào phải xem lại. */
function addReading(battery: Battery, actor: FleetActor, date: string, value: number, source: SohSource) {
  const before = currentSoh(battery).value
  battery.soh = [{ date, value, source, by: actor.name }, ...battery.soh].toSorted((a, b) =>
    b.date.localeCompare(a.date),
  )
  return currentSoh(battery).value !== before
}

export interface SohRow {
  /** Số dòng trong file, tính cả dòng tiêu đề. */
  line: number
  serial: string
  value: number
  date: string
}

export interface SohRowError {
  line: number
  serial: string
  reason: string
}

export function sohRowErrors(data: FleetData, rows: SohRow[], today: string): SohRowError[] {
  return rows.flatMap((row, index) => {
    const battery = data.batteries.find((item) => item.code.toLowerCase() === row.serial.toLowerCase())
    const reason = !battery
      ? 'Mã pin không tồn tại'
      : battery.retired || battery.retiredAt
        ? 'Pin đã ngưng sử dụng'
        : rows.findIndex((item) => item.serial.toLowerCase() === row.serial.toLowerCase() && item.date === row.date) <
            index
          ? 'Trùng mã pin và ngày đo với dòng trước'
          : sohProblem(row.value, row.date, today)
    return reason ? [{ line: row.line, serial: row.serial || '(trống)', reason }] : []
  })
}

/** Lưu cả file hoặc không lưu dòng nào. Trả mã các drone có SoH hiện hành thay đổi. */
export function recordSoh(data: FleetData, actor: FleetActor, rows: SohRow[], source: SohSource) {
  if (!rows.length) throw new RuleError('Không có bản đo nào để lưu.')
  const errors = sohRowErrors(data, rows, vnDate(new Date(actor.now)))
  if (errors.length)
    throw new RuleError(rows.length === 1 ? errors[0].reason : `${errors.length} dòng lỗi nên chưa lưu dòng nào.`)
  const changed = new Set<string>()
  for (const row of rows) {
    const battery = data.batteries.find((item) => item.code.toLowerCase() === row.serial.toLowerCase())!
    if (addReading(battery, actor, row.date, row.value, source) && battery.droneId) changed.add(battery.droneId)
  }
  return [...changed]
}

/* ---- Bảo trì ---- */

export function maintenanceProblem(data: FleetData, drone: Drone, flying: string[]) {
  if (flying.includes(drone.id)) return `${drone.name} đang bay. Chỉ bắt đầu bảo trì sau khi chuyến bay kết thúc.`
  if (drone.status === 'retired') return `${drone.name} đã ngưng sử dụng.`
  return openTicket(data, drone.id) ? `${drone.name} đang có phiếu bảo trì chưa đóng.` : ''
}

export function maintenanceErrors(content: string, startDate: string, today: string) {
  return {
    content: content.trim() ? '' : 'Vui lòng nhập nội dung bảo trì',
    startDate: pastDayProblem(startDate, today, 'Ngày bắt đầu'),
  }
}

export function startMaintenance(
  data: FleetData,
  actor: FleetActor,
  droneId: string,
  input: { content: string; startDate: string },
) {
  const drone = droneOf(data, droneId)
  const problem = maintenanceProblem(data, drone, actor.flying)
  if (problem) throw new RuleError(problem)
  const errors = maintenanceErrors(input.content, input.startDate, vnDate(new Date(actor.now)))
  if (errors.content || errors.startDate) throw new RuleError(errors.content || errors.startDate)
  const content = input.content.trim()
  const startDate = input.startDate
  const id = nextCode(
    data.maintenance.map((ticket) => ticket.id),
    'BT-',
    3,
  )
  data.maintenance.unshift({
    id,
    droneId,
    content,
    startDate,
    recordedAt: actor.now,
    endDate: null,
    openedBy: actor.name,
    closedBy: '',
    result: null,
    reason: '',
    note: '',
    parts: [],
    batteries: '',
  })
  setStatus(drone, actor, 'unavailable', `Bảo trì: ${content}`, 'MAINTENANCE')
  return id
}

export interface MaintenanceOutcome {
  result: MaintenanceResult | null
  endDate: string
  reason: string
  note: string
  parts: { name: string; code: string; quantity: string; note: string }[]
}

/** Đóng phiếu. Hoàn thành và đủ pin thì drone về Sẵn sàng, còn lại vẫn không khả dụng. */
export function finishMaintenance(data: FleetData, actor: FleetActor, id: string, input: MaintenanceOutcome) {
  const ticket = data.maintenance.find((item) => item.id === id)
  if (!ticket) throw new RuleError('Không tìm thấy phiếu bảo trì.')
  if (ticket.result) throw new RuleError('Phiếu đã đóng nên không sửa được.')
  if (!input.result) throw new RuleError('Vui lòng chọn kết quả bảo trì')
  const endDate = requirePastDay(input.endDate, actor, 'Ngày kết thúc')
  if (endDate < ticket.startDate) throw new RuleError(`Ngày kết thúc phải từ ${formatDay(ticket.startDate)} trở đi`)
  const parts = input.parts.map((part, index): ReplacedPart => {
    const quantity = toNumber(part.quantity)
    if (!Number.isInteger(quantity) || quantity <= 0)
      throw new RuleError(`Linh kiện dòng ${index + 1}: số lượng phải là số nguyên lớn hơn 0`)
    return {
      name: requireText(part.name, `Linh kiện dòng ${index + 1}: vui lòng nhập tên`),
      code: part.code.trim(),
      quantity,
      note: part.note.trim(),
    }
  })
  const reason = input.result === 'NOT_DONE' ? requireText(input.reason, 'Vui lòng nhập lý do chưa hoàn thành') : ''
  const drone = droneOf(data, ticket.droneId)
  Object.assign(ticket, {
    result: input.result,
    endDate,
    closedBy: actor.name,
    reason,
    note: input.note.trim(),
    parts,
    batteries: batteryCount(data, drone),
  })
  if (reason) setStatus(drone, actor, 'unavailable', `Bảo trì chưa hoàn thành: ${reason}`, 'OTHER')
  else if (freeSlots(data, drone).length)
    setStatus(drone, actor, 'unavailable', 'Bảo trì xong nhưng thiếu pin', 'NO_BATTERY')
  else setStatus(drone, actor, 'available', 'Bảo trì hoàn thành, đủ pin')
  return drone.status
}
