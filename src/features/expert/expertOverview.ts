import { dssDecisions } from '@/features/manager/reports'
import { formatDay, vnDate } from '@/features/requests/dates'
import type { DssDecision } from '@/features/requests/types'
import type { UavProfile } from '@/types'
import { checkRule, decide } from './policyRules'
import type { AssessmentSnapshot, SafetyPolicy, SafetyRule } from './policyTypes'

/** Một lần đánh giá, kèm kết quả nếu xét theo luật và ngưỡng đang dùng. */
export interface Assessed {
  item: AssessmentSnapshot
  decision: DssDecision
  violated: SafetyRule[]
}

const dayOf = (item: AssessmentSnapshot) => vnDate(new Date(item.at))

/** Xét lại các đánh giá trong số tuần gần đây theo chính sách hiện tại. */
export function assess(
  policy: SafetyPolicy,
  snapshots: AssessmentSnapshot[],
  profiles: UavProfile[],
  now: Date,
  weeks: number,
): Assessed[] {
  const enabled = policy.rules.filter((rule) => rule.enabled)
  const [from, to] = [vnDate(now, 1 - weeks * 7), vnDate(now)]
  return snapshots
    .filter((item) => dayOf(item) >= from && dayOf(item) <= to)
    .map((item) => {
      const profile = profiles.find((entry) => entry.id === item.profileId)
      return {
        item,
        decision: decide(policy, enabled, item, profile),
        violated: enabled.filter((rule) => checkRule(rule, item, profile)?.violated),
      }
    })
}

/** Số đánh giá theo từng kết quả, đúng thứ tự của `dssDecisions`. */
export const countDecisions = (rows: Assessed[]) =>
  dssDecisions.map((decision) => rows.filter((row) => row.decision === decision).length)

/** Mỗi tuần một mốc, ghi bằng ngày cuối tuần đó; tuần cuối kết thúc hôm nay. */
export const weeklyDecisions = (rows: Assessed[], now: Date, weeks: number) =>
  Array.from({ length: weeks }, (_, index) => {
    const back = (weeks - 1 - index) * 7
    const [from, day] = [vnDate(now, -back - 6), vnDate(now, -back)]
    return {
      day,
      name: `${formatDay(from)} đến ${formatDay(day)}`,
      values: countDecisions(rows.filter(({ item }) => dayOf(item) >= from && dayOf(item) <= day)),
    }
  })

export const scoreSteps = 10

/** Chia điểm 0 đến 1 thành mười khoảng; điểm 1 nằm ở khoảng cuối. */
export const scoreBins = (rows: Assessed[]) =>
  Array.from({ length: scoreSteps }, (_, bin) =>
    // Làm tròn trước vì 0,7 × 10 trên máy có thể ra 6,999….
    countDecisions(
      rows.filter(
        ({ item }) => Math.min(scoreSteps - 1, Math.floor(Math.round(item.score * 1000) / (1000 / scoreSteps))) === bin,
      ),
    ),
  )

/** Luật đang bật, luật bị vi phạm nhiều đứng trước. */
export const ruleHits = (policy: SafetyPolicy, rows: Assessed[]) =>
  policy.rules
    .filter((rule) => rule.enabled)
    .map((rule) => ({ rule, count: rows.filter((row) => row.violated.includes(rule)).length }))
    .toSorted((a, b) => b.count - a.count)
