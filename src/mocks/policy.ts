import type { AssessmentSnapshot, PolicyChange, SafetyPolicy, SafetyRule } from '@/features/expert/policyTypes'
import { conditionText, ruleKindLabels, thresholdText } from '@/features/expert/policyRules'
import { vnDate } from '@/features/requests/dates'
import type { MissionType } from '@/features/requests/types'
import { experts } from './staff'

// Chính sách an toàn mẫu theo prototype M2.3–M2.7 của nhóm. Khi nối API thì bỏ file này.

const rule = (
  value: Pick<SafetyRule, 'code' | 'name' | 'kind' | 'variable' | 'operator' | 'limit' | 'message'> &
    Partial<SafetyRule>,
): SafetyRule => ({
  limitField: null,
  type: '',
  profileId: '',
  actionId: '',
  enabled: true,
  version: 1,
  ...value,
})

export function seedPolicy(expert = experts[0]): SafetyPolicy {
  const rules = [
    rule({
      code: 'HR-WIND-01',
      name: 'Gió vượt giới hạn dòng drone',
      kind: 'HARD',
      variable: 'WIND',
      operator: 'GT',
      limitField: 'maxWindMs',
      limit: 100,
      message: 'Gió {giá trị} vượt giới hạn {giới hạn} của drone',
      version: 2,
    }),
    rule({
      code: 'HR-PAY-01',
      name: 'Tải trọng vượt giới hạn',
      kind: 'HARD',
      variable: 'PAYLOAD',
      operator: 'GT',
      limitField: 'maxPayloadKg',
      limit: 100,
      message: 'Tải {giá trị} vượt tải tối đa {giới hạn}',
    }),
    rule({
      code: 'HR-TEMP-01',
      name: 'Nhiệt độ ngoài dải hoạt động',
      kind: 'HARD',
      variable: 'TEMPERATURE',
      operator: 'GT',
      limitField: 'maxTempC',
      limit: 100,
      message: 'Nhiệt độ {giá trị} vượt mức tối đa {giới hạn}',
    }),
    rule({
      code: 'HR-SOC-01',
      name: 'Pin quá thấp khi cất cánh',
      kind: 'HARD',
      variable: 'SOC',
      operator: 'LT',
      limit: 30,
      message: 'Pin còn {giá trị}, cần ít nhất {giới hạn}',
      version: 3,
    }),
    rule({
      code: 'SR-SOH-01',
      name: 'Sức khỏe pin suy giảm',
      kind: 'SOFT',
      variable: 'SOH',
      operator: 'LT',
      limit: 80,
      message: 'SoH {giá trị} thấp hơn {giới hạn}',
    }),
    rule({
      code: 'SR-PAY-02',
      name: 'Tải trọng gần giới hạn',
      kind: 'SOFT',
      variable: 'PAYLOAD',
      operator: 'GT',
      limitField: 'maxPayloadKg',
      limit: 90,
      type: 'SPRAY',
      actionId: 'HD-01',
      message: 'Tải {giá trị} đã gần giới hạn, nên dưới {giới hạn}',
      version: 2,
    }),
    rule({
      code: 'SR-WIND-02',
      name: 'Gió gần giới hạn',
      kind: 'SOFT',
      variable: 'WIND',
      operator: 'GTE',
      limitField: 'maxWindMs',
      limit: 80,
      message: 'Gió {giá trị} đã gần giới hạn, nên dưới {giới hạn}',
      enabled: false,
    }),
    rule({
      code: 'SR-DIST-01',
      name: 'Quãng đường dài',
      kind: 'SOFT',
      variable: 'DISTANCE',
      operator: 'GT',
      limit: 8,
      profileId: 'p-t25',
      message: 'Quãng đường {giá trị} dài hơn {giới hạn}',
    }),
  ]
  const set = { type: '' as const, profileId: '', basis: '', active: true, version: 1 }
  const thresholds: SafetyPolicy['thresholds'] = [
    { ...set, code: 'TH-DEFAULT', degraded: 0.5, fly: 0.75 },
    { ...set, code: 'TH-SPRAY', type: 'SPRAY', degraded: 0.55, fly: 0.78, version: 2 },
    { ...set, code: 'TH-SPRAY-T25', type: 'SPRAY', profileId: 'p-t25', degraded: 0.6, fly: 0.82 },
    { ...set, code: 'TH-T50', profileId: 'p-t50', degraded: 0.48, fly: 0.72 },
  ]
  const change = (day: string, value: Omit<PolicyChange, 'at' | 'actor'>): PolicyChange => ({
    at: `2026-${day}:00+07:00`,
    actor: expert,
    ...value,
  })
  const wind = rules[0]
  const payload = rules[5]
  const [, spray] = thresholds
  return {
    rules,
    thresholds,
    actions: [
      ['Giảm tải trọng mỗi lượt', 'REDUCE_PAYLOAD', 'Tải tối đa', 'kg'] as const,
      ['Thu hẹp diện tích lượt này', 'REDUCE_AREA', 'Diện tích tối đa', 'ha'] as const,
      ['Giới hạn tốc độ bay', 'LIMIT_SPEED', 'Tốc độ tối đa', 'm/s'] as const,
      ['Quay về sớm hơn khi pin giảm', 'EARLY_RETURN', 'Mức pin quay về', '%'] as const,
      ['Bay kèm quan sát viên', 'OTHER', '', ''] as const,
    ].map(([name, type, parameter, unit], index) => ({
      id: `HD-0${index + 1}`,
      name,
      type,
      parameter,
      unit,
      description: '',
      active: type !== 'OTHER',
    })),
    changes: [
      change('12-08T09:20', {
        kind: 'threshold',
        code: spray.code,
        version: 2,
        title: 'Sửa ngưỡng',
        text: thresholdText(spray),
        reason: 'Nâng ngưỡng bay sau hai chuyến phun có sự cố.',
      }),
      change('12-02T14:10', {
        kind: 'rule',
        code: payload.code,
        version: 2,
        title: 'Sửa luật',
        text: `${ruleKindLabels.SOFT}: ${conditionText(payload)}`,
        reason: 'Cảnh báo sớm hơn khi phun tải nặng.',
      }),
      change('11-18T10:05', {
        kind: 'rule',
        code: wind.code,
        version: 2,
        title: 'Sửa luật',
        text: `${ruleKindLabels.HARD}: ${conditionText(wind)}`,
        reason: 'Lấy giới hạn theo từng dòng drone thay cho một số chung.',
      }),
      change('10-20T08:30', {
        kind: 'rule',
        code: wind.code,
        version: 1,
        title: 'Tạo luật',
        text: `${ruleKindLabels.HARD}: ${conditionText({ ...wind, limitField: null, limit: 8 })}`,
        reason: '',
      }),
    ],
  }
}

const types: MissionType[] = ['SPRAY', 'FERTILIZE', 'SURVEY', 'SPRAY']
const profiles = ['p-t20p', 'p-t25', 'p-t20p', 'p-t30', 'p-t20p']

/** Các lần đánh giá cũ để chạy thử luật. Số dựng theo công thức nên lần nào mở cũng như nhau. */
export function sampleAssessments(now: Date): AssessmentSnapshot[] {
  return Array.from({ length: 60 }, (_, index) => {
    const type = types[index % types.length]
    const values = {
      WIND: 2 + ((index * 37) % 52) / 10,
      SOC: 26 + ((index * 23) % 73),
      SOH: 75 + ((index * 17) % 25),
      PAYLOAD: type === 'SURVEY' ? 0 : 10 + ((index * 13) % 12),
      DISTANCE: 1 + ((index * 29) % 90) / 10,
      TEMPERATURE: 23 + ((index * 19) % 15),
    }
    const penalty =
      Math.max(0, values.WIND - 3.5) * 0.09 +
      Math.max(0, 88 - values.SOH) * 0.012 +
      Math.max(0, 60 - values.SOC) * 0.007
    return {
      code: `DG-${String(60 - index).padStart(3, '0')}`,
      mission: `MT-2026-${String(60 - index).padStart(4, '0')}`,
      at: `${vnDate(now, -1 - Math.floor(index * 1.45))}T06:${10 + (index % 5) * 10}:00+07:00`,
      type,
      profileId: profiles[index % profiles.length],
      score: Math.max(0.1, Math.round((0.95 - penalty) * 100) / 100),
      values,
    }
  })
}
