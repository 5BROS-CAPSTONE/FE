import { describe, expect, it } from 'vitest'
import type { HourlyWeather } from './weatherApi'
import { addDays, dayOf, groupByDay, numberText, rangeProblem } from './weatherDays'

const hour = (at: string, values: Partial<HourlyWeather> = {}): HourlyWeather => ({
  at,
  temperatureC: 25,
  precipitationMm: 0,
  precipitationProbabilityPercent: 0,
  windSpeedMps: 1,
  windGustMps: 2,
  ...values,
})

describe('gom giờ thành ngày', () => {
  it('chia ngày theo giờ Việt Nam và tính mưa của 23:00–24:00 cho hôm trước', () => {
    const days = groupByDay([
      hour('2026-12-25T15:00:00Z', { temperatureC: 24, precipitationMm: 1, windGustMps: 7 }),
      hour('2026-12-25T17:00:00Z', { temperatureC: 22, precipitationMm: 2 }),
      hour('2026-12-25T18:00:00Z', { temperatureC: 30, precipitationMm: 4 }),
    ])
    expect(days.map((day) => [day.day, day.hours.length, day.rainMm])).toEqual([
      ['2026-12-25', 1, 3],
      ['2026-12-26', 2, 4],
    ])
    expect(days[0].maxGustMps).toBe(7)
    expect([days[1].minTemperatureC, days[1].maxTemperatureC]).toEqual([22, 30])
  })

  it('nguồn không có số thì để thiếu, không coi là 0', () => {
    const [day] = groupByDay([
      hour('2026-12-25T05:00:00Z', { temperatureC: null, precipitationMm: null, windGustMps: null }),
    ])
    expect([day.minTemperatureC, day.rainMm, day.maxGustMps]).toEqual([null, null, null])
    expect(numberText(null, 'mm')).toBe('—')
    expect(numberText(0, 'mm')).toBe('0\u00a0mm')
  })
})

it('khoảng ngày đã qua: tối đa 31 ngày, trong 90 ngày, không gồm hôm nay', () => {
  const today = '2026-12-25'
  const check = (from: string, to: string) => rangeProblem({ from, to }, today)
  expect(check('2026-11-24', '2026-12-24')).toBeNull()
  expect(check(addDays(today, -90), addDays(today, -90))).toBeNull()
  expect(check('2026-11-23', '2026-12-24')).toContain('31 ngày')
  expect(check(addDays(today, -91), addDays(today, -80))).toContain('90 ngày')
  expect(check('2026-12-24', today)).toContain('hôm qua')
  expect(check('2026-12-24', '2026-12-23')).toContain('trước')
  expect(check('', '2026-12-23')).toContain('đủ')
  expect(dayOf('2026-12-24T18:00:00Z')).toBe(today)
})
