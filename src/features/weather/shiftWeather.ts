import { shiftEnd, shiftStart } from '@/features/requests/dates'
import type { Shift } from '@/features/requests/types'
import type { HourlyWeather } from './weatherApi'
import { numberText } from './weatherDays'

export interface ShiftWeather {
  minTemperatureC: number | null
  maxTemperatureC: number | null
  rainMm: number | null
  rainChancePercent: number | null
  maxGustMps: number | null
}

/** Số của cả ca; null khi nguồn chưa có dự báo cho ngày đó. Giờ nào thiếu số thì cả mục đó để thiếu, không tính như 0. */
export function shiftWeather(hours: HourlyWeather[], date: string, shift: Shift): ShiftWeather | null {
  const start = shiftStart(date, shift)
  const during = hours.filter((hour) => Date.parse(hour.at) >= start && Date.parse(hour.at) <= shiftEnd(date, shift))
  if (!during.length) return null
  // Mưa ghi ở một mốc là của giờ ngay trước đó, nên mốc đầu ca là mưa trước ca.
  const rainy = during.filter((hour) => Date.parse(hour.at) > start)
  const all = (items: HourlyWeather[], pick: (hour: HourlyWeather) => number | null) => {
    const values = items.map(pick).filter((value) => value !== null)
    return values.length && values.length === items.length ? values : null
  }
  const temperatures = all(during, (hour) => hour.temperatureC)
  const rain = all(rainy, (hour) => hour.precipitationMm)
  const chances = all(rainy, (hour) => hour.precipitationProbabilityPercent)
  const gusts = all(during, (hour) => hour.windGustMps)
  return {
    minTemperatureC: temperatures && Math.min(...temperatures),
    maxTemperatureC: temperatures && Math.max(...temperatures),
    rainMm: rain && rain.reduce((sum, amount) => sum + amount, 0),
    rainChancePercent: chances && Math.max(...chances),
    maxGustMps: gusts && Math.max(...gusts),
  }
}

export const temperatureText = ({ minTemperatureC: min, maxTemperatureC: max }: ShiftWeather) =>
  min === null || max === null ? '—' : `${numberText(min, '').trim()} – ${numberText(max, '°C')}`

export const rainText = ({ rainMm, rainChancePercent: chance }: ShiftWeather) =>
  `${numberText(rainMm, 'mm')}${chance === null ? '' : ` (khả năng ${numberText(chance, '%')})`}`
