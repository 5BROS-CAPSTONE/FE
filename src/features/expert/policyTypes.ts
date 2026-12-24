import type { MissionType } from '@/features/requests/types'

export type RuleKind = 'HARD' | 'SOFT'
export type RuleVariable = 'WIND' | 'SOC' | 'SOH' | 'PAYLOAD' | 'DISTANCE' | 'TEMPERATURE'
export type RuleOperator = 'GT' | 'GTE' | 'LT' | 'LTE'
export type LimitField = 'maxWindMs' | 'maxPayloadKg' | 'maxTempC' | 'minTempC'

/** Áp cho loại nhiệm vụ và dòng drone nào; để trống nghĩa là tất cả. */
export interface PolicyScope {
  type: MissionType | ''
  profileId: string
}

export interface RuleCondition {
  variable: RuleVariable
  operator: RuleOperator
  /** Giới hạn lấy từ UAV Profile; null là một số cố định. */
  limitField: LimitField | null
  /** Số cố định, hoặc phần trăm của thông số trong UAV Profile. */
  limit: number
}

export interface SafetyRule extends PolicyScope, RuleCondition {
  code: string
  name: string
  kind: RuleKind
  /** Hành động gợi ý khi bay có điều kiện, chỉ dùng cho luật cảnh báo. */
  actionId: string
  /** Câu hiện trong bằng chứng an toàn, có thể chứa {giá trị} và {giới hạn}. */
  message: string
  enabled: boolean
  version: number
}

/** Điểm từ `fly` trở lên là bay, từ `degraded` trở lên là bay có điều kiện, thấp hơn là không bay. */
export interface ThresholdSet extends PolicyScope {
  code: string
  degraded: number
  fly: number
  basis: string
  active: boolean
  version: number
}

export type ActionType = 'REDUCE_PAYLOAD' | 'REDUCE_AREA' | 'LIMIT_SPEED' | 'EARLY_RETURN' | 'OTHER'

export interface ConditionalAction {
  id: string
  name: string
  type: ActionType
  parameter: string
  unit: string
  description: string
  active: boolean
}

export type PolicyKind = 'rule' | 'threshold' | 'action'

/** Một lần đổi chính sách; `text` giữ nội dung đúng lúc đó để tra lại bản cũ. */
export interface PolicyChange {
  at: string
  actor: string
  kind: PolicyKind
  code: string
  version: number
  title: string
  text: string
  reason: string
}

export interface SafetyPolicy {
  rules: SafetyRule[]
  thresholds: ThresholdSet[]
  actions: ConditionalAction[]
  /** Mới nhất đứng đầu. */
  changes: PolicyChange[]
}

/** Số liệu đầu vào đã chụp lại lúc đánh giá một chuyến bay. */
export interface AssessmentSnapshot {
  code: string
  /** Mã nhiệm vụ được đánh giá. */
  mission: string
  at: string
  type: MissionType
  profileId: string
  score: number
  values: Record<RuleVariable, number>
}
