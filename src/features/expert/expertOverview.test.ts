import { expect, it } from 'vitest'
import { vnDate } from '@/features/requests/dates'
import { sampleAssessments, seedPolicy } from '@/mocks/policy'
import type { UavProfile } from '@/types'
import { assess, countDecisions, ruleHits, scoreBins, weeklyDecisions, type Assessed } from './expertOverview'
import type { AssessmentSnapshot } from './policyTypes'

const now = new Date('2027-01-01T10:00:00+07:00')
const profile = { id: 'p1', model: 'T1', maxWindMs: 6, maxPayloadKg: 20, maxTempC: 40, minTempC: 0 } as UavProfile
const safe: AssessmentSnapshot = {
  code: 'DG-1',
  mission: 'MT-1',
  at: '2027-01-01T06:00:00+07:00',
  type: 'SURVEY',
  profileId: 'p1',
  score: 0.9,
  values: { WIND: 2, SOC: 90, SOH: 95, PAYLOAD: 0, DISTANCE: 1, TEMPERATURE: 25 },
}
const windy = { ...safe, code: 'DG-2', values: { ...safe.values, WIND: 9 } }
const scored = (score: number): Assessed => ({ item: { ...safe, score }, decision: 'FLY', violated: [] })

it('xét theo luật đang bật: tắt luật gió thì kết quả đổi theo', () => {
  const policy = seedPolicy()
  const run = () => assess(policy, [safe, windy], [profile], now, 4)
  expect(countDecisions(run())).toEqual([1, 0, 1])
  expect(ruleHits(policy, run())[0]).toMatchObject({ count: 1, rule: { code: 'HR-WIND-01' } })
  policy.rules.find((rule) => rule.code === 'HR-WIND-01')!.enabled = false
  expect(countDecisions(run())).toEqual([2, 0, 0])
  expect(ruleHits(policy, run()).some(({ rule }) => rule.code === 'HR-WIND-01')).toBe(false)
})

it('chỉ lấy đúng số tuần đã chọn, mỗi đánh giá nằm trong đúng một tuần', () => {
  const at = (days: number) => ({ ...safe, at: `${vnDate(now, -days)}T06:00:00+07:00` })
  const rows = assess(seedPolicy(), [at(0), at(6), at(7), at(27), at(28)], [profile], now, 4)
  expect(rows).toHaveLength(4)
  expect(weeklyDecisions(rows, now, 4).map(({ values }) => values[0])).toEqual([1, 0, 1, 2])
  const all = assess(seedPolicy(), sampleAssessments(now), [profile], now, 12)
  const counted = weeklyDecisions(all, now, 12).flatMap(({ values }) => values)
  expect(counted.reduce((sum, value) => sum + value, 0)).toBe(all.length)
})

it('chia điểm đúng khoảng, kể cả điểm ngay mốc và điểm 1', () => {
  const bins = scoreBins([0, 0.29, 0.3, 0.7, 0.99, 1].map(scored)).map(([fly]) => fly)
  expect(bins).toEqual([1, 0, 1, 1, 0, 0, 0, 1, 0, 2])
})
