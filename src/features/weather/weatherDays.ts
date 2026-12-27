import type { HourlyWeather, PastRange } from './weatherApi'

const timeZone = 'Asia/Ho_Chi_Minh'
const hourMs = 3_600_000

/** Khớp giới hạn của BE (WeatherService). */
export const pastDaysLimit = 90
export const rangeDaysLimit = 31

/** Ngày theo giờ Việt Nam, dạng 2026-12-25. */
export const dayOf = (at: Date | string) => new Date(at).toLocaleDateString('en-CA', { timeZone })

export const addDays = (day: string, count: number) => {
  const date = new Date(`${day}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + count)
  return date.toISOString().slice(0, 10)
}

export const hourText = (at: string) =>
  new Date(at).toLocaleTimeString('vi-VN', { timeZone, hour: '2-digit', minute: '2-digit' })

export const dayText = (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString('vi-VN', {
    timeZone: 'UTC',
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
  })

/** Một chữ số sau dấu phẩy; nguồn không có số thì ghi rõ là thiếu, không hiện 0. */
export const numberText = (value: number | null, unit: string) =>
  value === null ? '—' : `${value.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}\u00a0${unit}`

export interface WeatherDay {
  day: string
  hours: HourlyWeather[]
  minTemperatureC: number | null
  maxTemperatureC: number | null
  rainMm: number | null
  maxGustMps: number | null
}

const known = (values: (number | null)[]) => values.filter((value): value is number => value !== null)
const highest = (values: number[]) => (values.length ? Math.max(...values) : null)

export function groupByDay(hours: HourlyWeather[]): WeatherDay[] {
  const days = new Map<string, HourlyWeather[]>()
  const rain = new Map<string, number[]>()
  for (const hour of hours) {
    const day = dayOf(hour.at)
    days.set(day, [...(days.get(day) ?? []), hour])
    // Mưa ghi ở mốc 00:00 là của giờ 23:00–24:00 hôm trước.
    const rainDay = dayOf(new Date(new Date(hour.at).getTime() - hourMs))
    if (hour.precipitationMm !== null) rain.set(rainDay, [...(rain.get(rainDay) ?? []), hour.precipitationMm])
  }
  return [...days].map(([day, items]) => {
    const temperatures = known(items.map((item) => item.temperatureC))
    const amounts = rain.get(day)
    return {
      day,
      hours: items,
      minTemperatureC: temperatures.length ? Math.min(...temperatures) : null,
      maxTemperatureC: highest(temperatures),
      rainMm: amounts ? amounts.reduce((sum, amount) => sum + amount, 0) : null,
      maxGustMps: highest(known(items.map((item) => item.windGustMps))),
    }
  })
}

/** Lỗi của khoảng ngày đang chọn, hoặc null khi xem được. */
export function rangeProblem({ from, to }: PastRange, today: string): string | null {
  if (!from || !to) return 'Chọn đủ ngày bắt đầu và ngày kết thúc.'
  if (from > to) return 'Ngày bắt đầu phải trước ngày kết thúc.'
  if (to >= today) return 'Phần này chỉ xem được đến hết hôm qua.'
  if (from < addDays(today, -pastDaysLimit)) return `Chỉ xem lại được ${pastDaysLimit} ngày gần nhất.`
  if (addDays(from, rangeDaysLimit) <= to) return `Mỗi lần xem tối đa ${rangeDaysLimit} ngày.`
  return null
}
