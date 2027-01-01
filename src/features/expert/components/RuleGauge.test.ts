import { expect, it } from 'vitest'
import { gaugeRange } from '../policyRules'

const rule = { variable: 'WIND', operator: 'GT', limitField: null, limit: 8 } as const

it('thanh đo luôn chứa được giới hạn và không vượt mức của số liệu', () => {
  expect(gaugeRange(rule)).toEqual([0, 10])
  expect(gaugeRange({ ...rule, limit: 9 })).toEqual([0, 20])
  expect(gaugeRange({ ...rule, limit: 40 })).toEqual([0, 40])
  expect(gaugeRange({ ...rule, variable: 'DISTANCE', limit: 90 })).toEqual([0, 100])
  expect(gaugeRange({ ...rule, variable: 'SOC', limit: 30 })).toEqual([0, 100])
  expect(gaugeRange({ ...rule, variable: 'TEMPERATURE', limit: -5 })).toEqual([-20, 60])
  expect(gaugeRange({ ...rule, limitField: 'maxWindMs', limit: 80 })).toEqual([0, 120])
})
