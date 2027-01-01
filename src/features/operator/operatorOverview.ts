import { formatDay, vnDate } from '@/features/requests/dates'
import { missionTypeLabels } from '@/features/requests/labels'
import type { FlightStatus, MissionType } from '@/features/requests/types'
import type { FlightItem } from './operatorItems'

/** Các kiểu kết thúc của một chuyến, theo thứ tự vẽ trên biểu đồ. */
export const endings = [
  { status: 'COMPLETED', label: 'Hoàn thành', tone: 'green' },
  { status: 'ABORTED', label: 'Dừng giữa chừng', tone: 'amber' },
  { status: 'CANCELLED', label: 'Đã hủy', tone: 'red' },
] as const satisfies { status: FlightStatus; label: string; tone: string }[]

/** Chuyến đã kết thúc trong số tuần gần đây, tính cả hôm nay. */
export function endedFlights(items: FlightItem[], now: Date, weeks: number) {
  const [from, to] = [vnDate(now, 1 - weeks * 7), vnDate(now)]
  return items.filter(
    ({ log }) => endings.some(({ status }) => status === log.status) && log.date >= from && log.date <= to,
  )
}

export const countEndings = (items: FlightItem[]) =>
  endings.map(({ status }) => items.filter(({ log }) => log.status === status).length)

/** Mỗi tuần một mốc, ghi bằng ngày cuối tuần; tuần cuối kết thúc hôm nay. */
export const weeklyEndings = (items: FlightItem[], now: Date, weeks: number) =>
  Array.from({ length: weeks }, (_, index) => {
    const back = (weeks - 1 - index) * 7
    const [from, day] = [vnDate(now, -back - 6), vnDate(now, -back)]
    return {
      day,
      name: `${formatDay(from)} đến ${formatDay(day)}`,
      values: countEndings(items.filter(({ log }) => log.date >= from && log.date <= day)),
    }
  })

/** Diện tích đã làm theo loại nhiệm vụ, lớn nhất trước. */
export const areaByType = (items: FlightItem[]) =>
  (Object.keys(missionTypeLabels) as MissionType[])
    .map((type) => {
      const mine = items.filter(({ ticket, log }) => ticket.terms.type === type && log.execution)
      // Cộng theo phần trăm ha để không ra số lẻ kiểu 15,700000000000001.
      const hundredths = mine.reduce((sum, { log }) => sum + Math.round(log.execution!.areaHa * 100), 0)
      return { type, label: missionTypeLabels[type], flights: mine.length, areaHa: hundredths / 100 }
    })
    .filter(({ flights }) => flights)
    .toSorted((a, b) => b.areaHa - a.areaHa)

const minuteOf = (clock: string) => Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3, 5))

/** Số phút bay theo kế hoạch và số phút thật, chuyến mới nhất trước. */
export const planAndActual = (items: FlightItem[]) =>
  items
    .filter(({ log }) => log.execution)
    .toSorted((a, b) => `${b.log.date} ${b.log.start}`.localeCompare(`${a.log.date} ${a.log.start}`))
    .map((item) => ({
      item,
      planned: minuteOf(item.log.end) - minuteOf(item.log.start),
      actual: item.log.execution!.minutes,
    }))

/** Lịch các ngày tới theo giờ trong ngày; khung giờ nới ra nếu có chuyến sớm hoặc muộn hơn. */
export function flightAgenda(items: FlightItem[], now: Date, length = 7) {
  const days = Array.from({ length }, (_, index) => vnDate(now, index))
  const shown = items.filter(
    ({ log }) => days.includes(log.date) && (log.status === 'PLANNED' || log.status === 'IN_FLIGHT'),
  )
  const from = Math.min(6, ...shown.map(({ log }) => Math.floor(minuteOf(log.start) / 60)))
  const to = Math.max(18, ...shown.map(({ log }) => Math.ceil(minuteOf(log.end) / 60)))
  const at = (clock: string) => ((minuteOf(clock) / 60 - from) / (to - from)) * 100
  return {
    from,
    to,
    count: shown.length,
    days: days.map((day) => ({
      day,
      flights: shown
        .filter(({ log }) => log.date === day)
        .toSorted((a, b) => a.log.start.localeCompare(b.log.start))
        .map((item) => ({ item, left: at(item.log.start), width: at(item.log.end) - at(item.log.start) })),
    })),
  }
}
