import type { Actor } from '@/features/requests/ticketRules'
import { nextCode, requireText, RuleError } from '@/features/requests/ticketRules'
import type { FlightLog, LandingPoint, RequestsData, Station } from '@/features/requests/types'
import { allLogs, distanceKm, markForReview, placeDrone } from './planning'

export interface StationInput {
  name: string
  address: string
  latitude: string
  longitude: string
  radiusKm: string
  capacity: string
  chargePorts: string
  hours: string
  contact: string
  phone: string
  note: string
  points: PointInput[]
}

export interface PointInput {
  code: string
  name: string
  latitude: string
  longitude: string
  use: LandingPoint['use']
  active: boolean
}

export const pointUseLabels: Record<LandingPoint['use'], string> = {
  BOTH: 'Cất và hạ cánh',
  TAKEOFF: 'Chỉ cất cánh',
  LANDING: 'Chỉ hạ cánh',
}

const maxPointDistanceM = 500

export const emptyStation = (): StationInput => ({
  name: '',
  address: '',
  latitude: '',
  longitude: '',
  radiusKm: '5',
  capacity: '4',
  chargePorts: '4',
  hours: '',
  contact: '',
  phone: '',
  note: '',
  points: [{ code: 'P1', name: 'Bãi đáp chính', latitude: '', longitude: '', use: 'BOTH', active: true }],
})

export const stationInput = (station: Station): StationInput => ({
  name: station.name,
  address: station.address,
  latitude: String(station.position[1]),
  longitude: String(station.position[0]),
  radiusKm: String(station.radiusKm),
  capacity: String(station.capacity),
  chargePorts: String(station.chargePorts),
  hours: station.hours,
  contact: station.contact,
  phone: station.phone,
  note: station.note,
  points: station.points.map(({ position, ...point }) => ({
    ...point,
    latitude: String(position[1]),
    longitude: String(position[0]),
  })),
})

const toNumber = (text: string) => (text.trim() ? Number(text.replace(',', '.')) : NaN)
const latitudeOk = (text: string) => Math.abs(toNumber(text)) <= 90
const longitudeOk = (text: string) => Math.abs(toNumber(text)) <= 180

/** Vị trí đang nhập, để xem trước trên bản đồ; chưa nhập đúng thì trả null. */
export const positionOf = ({ latitude, longitude }: Pick<PointInput, 'latitude' | 'longitude'>) =>
  latitudeOk(latitude) && longitudeOk(longitude)
    ? ([toNumber(longitude), toNumber(latitude)] as Station['position'])
    : null

export const dronesAt = (data: RequestsData, stationId: string) =>
  Object.keys(data.droneStations).filter((id) => data.droneStations[id] === stationId)

/** Các chuyến chưa kết thúc có dùng trạm này. */
export const stationLogs = (data: RequestsData, stationId: string) =>
  allLogs(data).filter(
    ({ log }) =>
      (log.status === 'PLANNED' || log.status === 'IN_FLIGHT') &&
      (log.stationId === stationId || log.landing === `station:${stationId}`),
  )

/** Chuyến bay dùng trạm để làm gì. */
export function stationRole(log: FlightLog, stationId: string) {
  const takeoff = log.stationId === stationId
  const landing = log.landing === `station:${stationId}`
  return takeoff && landing ? 'Xuất phát và hạ cánh' : takeoff ? 'Xuất phát' : 'Hạ cánh'
}

/** Vì sao drone chưa đổi trạm được; rỗng là đổi được. */
export function droneLock(data: RequestsData, droneId: string) {
  const logs = allLogs(data).filter(({ log }) => log.droneId === droneId)
  if (logs.some(({ log }) => log.status === 'IN_FLIGHT')) return 'Đang làm nhiệm vụ'
  if (logs.some(({ log }) => log.landed?.stationId && !log.landed.receivedAt)) return 'Đang chờ tiếp nhận'
  return ''
}

export type StationErrors = Partial<
  Record<Exclude<keyof StationInput, 'points'> | `point-${number}` | 'points', string>
>

export function stationErrors(data: RequestsData, id: string | null, input: StationInput): StationErrors {
  const errors: StationErrors = {}
  if (!input.name.trim()) errors.name = 'Vui lòng nhập Tên trạm'
  if (!latitudeOk(input.latitude)) errors.latitude = 'Vĩ độ phải từ -90 đến 90'
  if (!longitudeOk(input.longitude)) errors.longitude = 'Kinh độ phải từ -180 đến 180'
  if (!(toNumber(input.radiusKm) > 0)) errors.radiusKm = 'Bán kính phải lớn hơn 0'
  const capacity = toNumber(input.capacity)
  const assigned = id ? dronesAt(data, id).length : 0
  if (!Number.isInteger(capacity) || capacity < 1) errors.capacity = 'Sức chứa phải là số nguyên từ 1'
  else if (capacity < assigned) errors.capacity = `Sức chứa không được nhỏ hơn số drone đang gán (${assigned})`
  const ports = toNumber(input.chargePorts)
  if (input.chargePorts.trim() && (!Number.isInteger(ports) || ports < 0))
    errors.chargePorts = 'Số cổng sạc phải là số nguyên từ 0'
  const [opens, closes] = input.hours.split('–')
  if (input.hours && !(opens && closes)) errors.hours = 'Vui lòng nhập đủ giờ mở và giờ đóng'
  else if (closes && closes <= opens) errors.hours = 'Giờ đóng phải sau giờ mở'
  if (!input.points.some((point) => point.active)) errors.points = 'Trạm cần ít nhất 1 điểm hạ cánh đang hoạt động'
  input.points.forEach((point, index) => {
    const key = `point-${index}` as const
    if (!point.name.trim()) errors[key] = 'Vui lòng nhập tên điểm'
    else if (!latitudeOk(point.latitude) || !longitudeOk(point.longitude)) errors[key] = 'Tọa độ điểm chưa đúng'
    else if (!errors.latitude && !errors.longitude) {
      const meters =
        distanceKm(
          [toNumber(point.longitude), toNumber(point.latitude)],
          [toNumber(input.longitude), toNumber(input.latitude)],
        ) * 1000
      if (meters > maxPointDistanceM) errors[key] = `Điểm phải cách trạm không quá ${maxPointDistanceM} m`
    }
  })
  return errors
}

function find(data: RequestsData, id: string) {
  const station = data.stations.find((item) => item.id === id)
  if (!station) throw new RuleError('Không tìm thấy trạm này.')
  return station
}

const note = (station: Station, actor: Actor, text: string) =>
  station.history.unshift({ at: actor.now, actor: actor.name, text })

export function saveStation(data: RequestsData, actor: Actor, id: string | null, input: StationInput) {
  const [problem] = Object.values(stationErrors(data, id, input))
  if (problem) throw new RuleError(problem)
  const content = {
    name: input.name.trim(),
    address: input.address.trim(),
    position: [toNumber(input.longitude), toNumber(input.latitude)] as Station['position'],
    radiusKm: toNumber(input.radiusKm),
    capacity: toNumber(input.capacity),
    chargePorts: toNumber(input.chargePorts) || 0,
    hours: input.hours.trim(),
    contact: input.contact.trim(),
    phone: input.phone.trim(),
    note: input.note.trim(),
    points: input.points.map((point) => ({
      code: point.code,
      name: point.name.trim(),
      use: point.use,
      active: point.active,
      position: [toNumber(point.longitude), toNumber(point.latitude)] as LandingPoint['position'],
    })),
  }
  if (id) {
    const station = find(data, id)
    const layout = (item: Pick<Station, 'position' | 'points'>) =>
      JSON.stringify([
        item.position,
        item.points.map(({ code, position, use, active }) => [code, position, use, active]),
      ])
    const moved = layout(station) !== layout(content)
    const logs = stationLogs(data, id)
    if (moved && logs.some(({ log }) => log.status === 'IN_FLIGHT'))
      throw new RuleError('Đang có chuyến bay dùng trạm này nên chưa đổi được vị trí hoặc điểm hạ cánh.')
    const radiusChanged = station.radiusKm !== content.radiusKm
    note(
      station,
      actor,
      radiusChanged
        ? `Đổi bán kính phục vụ từ ${station.radiusKm} km thành ${content.radiusKm} km.`
        : 'Cập nhật thông tin trạm.',
    )
    Object.assign(station, content)
    if (moved || radiusChanged)
      markForReview(data, actor, logs, `Vị trí, bán kính hoặc điểm hạ cánh của ${station.name} vừa thay đổi.`)
    return id
  }
  const station: Station = {
    ...content,
    id: nextCode(
      data.stations.map((item) => item.id),
      'ST-',
      3,
    ),
    active: true,
    history: [],
  }
  note(station, actor, `Tạo trạm với ${station.points.length} điểm hạ cánh.`)
  data.stations.push(station)
  return station.id
}

/** Gán drone vào trạm, chuyển từ trạm khác sang, hoặc gỡ ra (stationId = null). */
export function moveDrone(
  data: RequestsData,
  actor: Actor,
  drone: { id: string; name: string },
  stationId: string | null,
) {
  const from = data.droneStations[drone.id] ?? null
  if (from === stationId) throw new RuleError('Drone đang ở trạm này rồi.')
  const lock = droneLock(data, drone.id)
  if (lock === 'Đang làm nhiệm vụ') throw new RuleError(`${drone.name} đang bay nên chưa chuyển trạm được.`)
  if (lock) throw new RuleError(`${drone.name} đang chờ tiếp nhận sau chuyến bay. Hãy xác nhận tiếp nhận trước.`)
  if (stationId) {
    const station = find(data, stationId)
    if (!station.active) throw new RuleError('Trạm đã ngưng hoạt động nên không nhận drone.')
    if (dronesAt(data, stationId).length >= station.capacity)
      throw new RuleError(`${station.name} đã đủ sức chứa (${station.capacity}).`)
    note(station, actor, `Gán ${drone.name} vào trạm.`)
  }
  if (from) note(find(data, from), actor, `Gỡ ${drone.name} khỏi trạm.`)
  markForReview(data, actor, plansNeedingDrone(data, drone.id), `${drone.name} đã rời trạm xuất phát.`)
  placeDrone(data, actor, drone.id, stationId)
}

export interface DroneMove {
  drone: { id: string; name: string }
  to: string | null
}

/** Áp dụng nhiều thay đổi một lượt; gỡ và chuyển đi trước để trạm có chỗ nhận thêm. */
export function moveDrones(data: RequestsData, actor: Actor, moves: DroneMove[]) {
  if (!moves.length) throw new RuleError('Chưa chọn thao tác nào.')
  const removals = moves.filter((move) => move.to === null)
  const transfers = moves.filter((move) => move.to !== null && data.droneStations[move.drone.id])
  const additions = moves.filter((move) => move.to !== null && !data.droneStations[move.drone.id])
  for (const { drone, to } of [...removals, ...transfers, ...additions]) moveDrone(data, actor, drone, to)
}

/** Các chuyến chưa bay lấy drone này từ trạm hiện tại, cần chọn lại nếu drone rời trạm. */
export const plansNeedingDrone = (data: RequestsData, droneId: string) =>
  allLogs(data).filter(({ log }) => log.status === 'PLANNED' && log.droneId === droneId && log.mode === 'FROM_STATION')

export function deactivateStation(data: RequestsData, actor: Actor, id: string, reason: string) {
  const station = find(data, id)
  if (!station.active) throw new RuleError('Trạm này đã ngưng hoạt động.')
  const flying = stationLogs(data, id).find(({ log }) => log.status === 'IN_FLIGHT')
  if (flying) throw new RuleError(`Nhiệm vụ ${flying.ticket.code} đang bay và dùng trạm này. Chờ bay xong.`)
  const text = requireText(reason, 'Vui lòng nhập lý do ngưng')
  station.active = false
  markForReview(data, actor, stationLogs(data, id), `${station.name} đã ngưng hoạt động.`)
  note(station, actor, `Ngưng hoạt động. Lý do: ${text}`)
}

export function reopenStation(data: RequestsData, actor: Actor, id: string) {
  const station = find(data, id)
  if (station.active) throw new RuleError('Trạm này đang hoạt động.')
  if (!station.points.some((point) => point.active))
    throw new RuleError('Trạm cần ít nhất 1 điểm hạ cánh đang hoạt động trước khi mở lại.')
  station.active = true
  note(station, actor, 'Mở lại trạm.')
}
