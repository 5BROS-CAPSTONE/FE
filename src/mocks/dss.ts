import type { DssDecision, MissionType } from '@/features/requests/types'

export type DssPhase = 'PLAN' | 'PREFLIGHT'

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
  /** Loại drone theo UAV Profile. */
  model: string
  phase: DssPhase
  /** Đánh giá cách đây bao nhiêu ngày. */
  daysAgo: number
  /** Độ tin cậy trung bình của nhóm, từ 0 đến 1. */
  confidence: number
}

const row = (
  type: MissionType,
  recommended: DssDecision,
  flown: boolean,
  outcome: DssGroup['outcome'],
  count: number,
  extra: Partial<DssGroup> = {},
): Omit<DssGroup, 'model' | 'phase' | 'daysAgo' | 'confidence'> => ({
  type,
  recommended,
  flown,
  outcome,
  count,
  ...extra,
})

const rows = [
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

const models = ['Agras T20P', 'Agras T25', 'Agras T30']
const confidence: Record<DssDecision, number> = { FLY: 0.86, DEGRADED: 0.68, NO_FLY: 0.9 }

/** Tách từng lượt rồi rải đều theo ngày, loại drone và giai đoạn, để bộ lọc có gì mà lọc. */
export const dssGroups: DssGroup[] = rows.flatMap((group, at) =>
  Array.from({ length: group.count }, (_, index) => {
    const order = at * 5 + index
    return {
      ...group,
      count: 1,
      model: models[order % models.length],
      phase: order % 5 < 2 ? ('PLAN' as const) : ('PREFLIGHT' as const),
      daysAgo: (order * 7) % 60,
      confidence: confidence[group.recommended] + ((order % 7) - 3) / 100,
    }
  }),
)
