import type { DssDecision, MissionType } from '@/features/requests/types'

/** Một nhóm đánh giá DSS giống nhau, đếm gộp. Số liệu mẫu cho báo cáo M3.2. */
export interface DssGroup {
  type: MissionType
  recommended: DssDecision
  /** Manager cho bay hay không. */
  flown: boolean
  /** Bay thường, dù DSS khuyến nghị bay có điều kiện. */
  ignoredConditions?: boolean
  hardRule?: boolean
  /** Kết quả bay thực tế; null là chưa có nhãn hoặc không bay. */
  outcome: 'GOOD' | 'BAD' | null
  count: number
}

const row = (
  type: MissionType,
  recommended: DssDecision,
  flown: boolean,
  outcome: DssGroup['outcome'],
  count: number,
  extra: Partial<DssGroup> = {},
): DssGroup => ({ type, recommended, flown, outcome, count, ...extra })

export const dssGroups: DssGroup[] = [
  row('SPRAY', 'FLY', true, 'GOOD', 20),
  row('SPRAY', 'FLY', true, 'BAD', 2),
  row('SPRAY', 'FLY', true, null, 6),
  row('SPRAY', 'FLY', false, null, 1),
  row('FERTILIZE', 'FLY', true, 'GOOD', 12),
  row('FERTILIZE', 'FLY', true, 'BAD', 1),
  row('FERTILIZE', 'FLY', true, null, 3),
  row('FERTILIZE', 'FLY', false, null, 2),
  row('SURVEY', 'FLY', true, 'GOOD', 9),
  row('SURVEY', 'FLY', true, null, 2),
  row('SPRAY', 'DEGRADED', true, 'GOOD', 9),
  row('SPRAY', 'DEGRADED', true, 'BAD', 1),
  row('SPRAY', 'DEGRADED', true, 'GOOD', 3, { ignoredConditions: true }),
  row('FERTILIZE', 'DEGRADED', true, 'GOOD', 4),
  row('FERTILIZE', 'DEGRADED', true, 'BAD', 1, { ignoredConditions: true }),
  row('FERTILIZE', 'DEGRADED', true, null, 4),
  row('SURVEY', 'DEGRADED', true, 'GOOD', 1),
  row('SURVEY', 'DEGRADED', true, null, 4),
  row('SPRAY', 'NO_FLY', false, null, 5, { hardRule: true }),
  row('SPRAY', 'NO_FLY', true, 'BAD', 1),
  row('FERTILIZE', 'NO_FLY', false, null, 2, { hardRule: true }),
  row('FERTILIZE', 'NO_FLY', true, 'GOOD', 1),
  row('SURVEY', 'NO_FLY', false, null, 1, { hardRule: true }),
  row('SURVEY', 'NO_FLY', false, null, 1),
]
