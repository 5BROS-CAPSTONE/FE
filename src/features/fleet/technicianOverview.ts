import { daysBetween } from '@/features/drones/repairCalendar'
import type { ScheduledLog } from '@/features/manager/planning'
import { vnDate } from '@/features/requests/dates'
import type { FlightLog } from '@/features/requests/types'
import type { Battery, Drone, MaintenanceTicket } from '@/types'
import { batteryStatus, currentSoh, freeSlots, isSohExpired, type FleetData } from './fleetRules'

export interface FleetFlight {
  key: string
  drone: Drone
  code: string
  number: number
  date: string
  start: string
  end: string
  status: FlightLog['status']
  fieldId?: string | null
}

const vnTime = (iso: string) =>
  new Date(iso).toLocaleTimeString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit' })

/** Các chuyến đang giữ drone, gần nhất trước. Máy chủ gửi kèm trong từng drone; bản mẫu lấy từ lịch bay. */
export function fleetFlights(drones: Drone[], held: (droneId: string) => ScheduledLog[]): FleetFlight[] {
  return drones
    .flatMap((drone): FleetFlight[] =>
      drone.reservations
        ? drone.reservations.map((item) => ({
            key: `${item.ticketCode}-${item.attemptNo}`,
            drone,
            code: item.ticketCode,
            number: item.attemptNo,
            date: vnDate(new Date(item.startsAt)),
            start: vnTime(item.startsAt),
            end: vnTime(item.endsAt),
            status: item.status as FlightLog['status'],
          }))
        : held(drone.id).map(({ ticket, log }) => ({
            key: `${ticket.code}-${log.number}`,
            drone,
            code: ticket.code,
            number: log.number,
            date: log.date,
            start: log.start,
            end: log.end,
            status: log.status,
            fieldId: ticket.terms.fieldId,
          })),
    )
    .toSorted((a, b) => `${a.date} ${a.start}`.localeCompare(`${b.date} ${b.start}`))
}

/** Lịch các ngày tới, mỗi drone có chuyến một hàng. */
export function flightWeek(flights: FleetFlight[], now: Date, length = 7) {
  const days = Array.from({ length }, (_, index) => vnDate(now, index))
  const shown = flights.filter(({ date }) => days.includes(date))
  return {
    days,
    rows: [...new Set(shown.map(({ drone }) => drone))].map((drone) => ({
      drone,
      cells: days.map((day) => shown.filter((flight) => flight.drone === drone && flight.date === day)),
    })),
  }
}

export interface SohDot {
  key: string
  /** Số ngày kể từ lần đo gần nhất. */
  days: number
  value: number
  expired: boolean
  batteries: Battery[]
  /** Chấm gần như trùng chỗ với chấm trước thì dịch sang bên bấy nhiêu bậc. */
  shift: number
}

/** Mỗi chấm là các pin có cùng SoH và cùng ngày đo; bản đo cũ nhất đứng đầu. */
export function sohDots(batteries: Battery[], now: Date): SohDot[] {
  const dots = new Map<string, SohDot>()
  for (const battery of batteries) {
    if (batteryStatus(battery) === 'retired') continue
    const { date, value } = currentSoh(battery)
    const expired = isSohExpired(battery, now)
    const key = `${date}|${value}|${expired}`
    const dot = dots.get(key)
    if (dot) dot.batteries.push(battery)
    else
      dots.set(key, {
        key,
        days: Math.max(0, daysBetween(date, vnDate(now))),
        value,
        expired,
        batteries: [battery],
        shift: 0,
      })
  }
  const sorted = [...dots.values()].toSorted((a, b) => b.days - a.days || a.value - b.value)
  sorted.forEach((dot, index) => {
    const before = sorted[index - 1]
    if (before?.days === dot.days && dot.value - before.value < 2) dot.shift = before.shift + 1
  })
  return sorted
}

/** Pin của từng dòng drone: đang gắn, còn rảnh, và số vị trí trên drone còn trống. */
export const batteryStock = (data: FleetData) =>
  data.profiles
    .map((profile) => {
      const mine = data.batteries.filter((battery) => battery.profileId === profile.id)
      const count = (status: string) => mine.filter((battery) => batteryStatus(battery) === status).length
      return {
        name: profile.model,
        attached: count('attached'),
        spare: count('unassigned'),
        missing: data.drones
          .filter((drone) => drone.profileId === profile.id && drone.status !== 'retired')
          .reduce((sum, drone) => sum + freeSlots(data, drone).length, 0),
      }
    })
    .filter(({ attached, spare, missing }) => attached + spare + missing)

/** Tổng số ngày nằm bảo trì của từng drone, nhiều nhất trước; phiếu chưa đóng tính tới hôm nay. */
export function repairDays(drones: Drone[], tickets: MaintenanceTicket[], today: string) {
  return drones
    .map((drone) => {
      const mine = tickets.filter((ticket) => ticket.droneId === drone.id)
      return {
        drone,
        times: mine.length,
        days: mine.reduce((sum, { startDate, endDate }) => sum + daysBetween(startDate, endDate ?? today), 0),
      }
    })
    .filter(({ times }) => times)
    .toSorted((a, b) => b.days - a.days || b.times - a.times)
}
