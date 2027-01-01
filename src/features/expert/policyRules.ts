import { allLogs, markForReview, type ScheduledLog } from '@/features/manager/planning'
import { formatDay, vnDate } from '@/features/requests/dates'
import { missionTypeLabels } from '@/features/requests/labels'
import { requireText, RuleError, type Actor } from '@/features/requests/ticketRules'
import type { DssDecision, MissionType, RequestsData } from '@/features/requests/types'
import type { Drone, UavProfile } from '@/types'
import type {
  ActionType,
  AssessmentSnapshot,
  ConditionalAction,
  LimitField,
  PolicyKind,
  PolicyScope,
  RuleCondition,
  RuleKind,
  RuleOperator,
  RuleVariable,
  SafetyPolicy,
  SafetyRule,
  ThresholdSet,
} from './policyTypes'

export const ruleVariables: Record<
  RuleVariable,
  { label: string; unit: string; min: number; max: number; fields: LimitField[] }
> = {
  WIND: { label: 'Gió', unit: 'm/s', min: 0, max: 40, fields: ['maxWindMs'] },
  SOC: { label: 'Mức pin lúc cất cánh', unit: '%', min: 0, max: 100, fields: [] },
  SOH: { label: 'Sức khỏe pin (SoH)', unit: '%', min: 0, max: 100, fields: [] },
  PAYLOAD: { label: 'Tải trọng', unit: 'kg', min: 0, max: 100, fields: ['maxPayloadKg'] },
  DISTANCE: { label: 'Quãng đường', unit: 'km', min: 0, max: 100, fields: [] },
  TEMPERATURE: { label: 'Nhiệt độ', unit: '°C', min: -20, max: 60, fields: ['maxTempC', 'minTempC'] },
}
export const limitFieldLabels: Record<LimitField, string> = {
  maxWindMs: 'sức chịu gió của drone',
  maxPayloadKg: 'tải tối đa của drone',
  maxTempC: 'nhiệt độ tối đa của drone',
  minTempC: 'nhiệt độ tối thiểu của drone',
}
export const operatorSigns: Record<RuleOperator, string> = { GT: '>', GTE: '≥', LT: '<', LTE: '≤' }
export const operatorLabels: Record<RuleOperator, string> = {
  GT: 'Lớn hơn (>)',
  GTE: 'Từ mức này trở lên (≥)',
  LT: 'Nhỏ hơn (<)',
  LTE: 'Từ mức này trở xuống (≤)',
}
export const ruleKindLabels: Record<RuleKind, string> = { HARD: 'Luật cứng', SOFT: 'Luật cảnh báo' }
export const actionTypes: Record<ActionType, { label: string; parameter: string; unit: string }> = {
  REDUCE_PAYLOAD: { label: 'Giảm tải trọng', parameter: 'Tải tối đa', unit: 'kg' },
  REDUCE_AREA: { label: 'Thu hẹp diện tích', parameter: 'Diện tích tối đa', unit: 'ha' },
  LIMIT_SPEED: { label: 'Giới hạn tốc độ', parameter: 'Tốc độ tối đa', unit: 'm/s' },
  EARLY_RETURN: { label: 'Quay về sớm', parameter: 'Mức pin quay về', unit: '%' },
  OTHER: { label: 'Khác', parameter: '', unit: '' },
}

/** Phần thông tin drone cần để biết chuyến nào nằm trong phạm vi của một chính sách. */
export type ScopeDrone = Pick<Drone, 'id' | 'profileId'>
type Named = Pick<UavProfile, 'id' | 'model'>

export const amount = (value: number, unit = '') => {
  const text = value.toLocaleString('vi-VN', { maximumFractionDigits: 2 })
  return unit === '%' ? `${text}%` : unit ? `${text} ${unit}` : text
}
export const scoreText = (value: number) =>
  value.toLocaleString('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export function conditionText({ variable, operator, limitField, limit }: RuleCondition) {
  const { label, unit } = ruleVariables[variable]
  const bound = !limitField
    ? amount(limit, unit)
    : limit === 100
      ? limitFieldLabels[limitField]
      : `${amount(limit, '%')} ${limitFieldLabels[limitField]}`
  return `${label} ${operatorSigns[operator]} ${bound}`
}

/** Hai đầu của thanh đo. Giới hạn lấy theo drone thì đo bằng phần trăm thông số, chừa thêm phần vượt quá. */
export function gaugeRange({ variable, limitField, limit }: RuleCondition): [number, number] {
  const { unit, min, max } = ruleVariables[variable]
  if (limitField) return [0, 120]
  if (unit === '%' || min < 0) return [min, max]
  return [min, [10, 20, 40, 60].find((end) => end < max && limit * 1.25 <= end) ?? max]
}

export function scopeText({ type, profileId }: PolicyScope, profiles: Named[], all = 'Mọi chuyến bay') {
  const model = profiles.find((profile) => profile.id === profileId)?.model ?? profileId
  return [type && missionTypeLabels[type], model].filter(Boolean).join(' · ') || all
}

const sameScope = (a: PolicyScope, b: PolicyScope) => a.type === b.type && a.profileId === b.profileId
const covers = (scope: PolicyScope, type: MissionType | null, profileId: string | undefined) =>
  (!scope.type || scope.type === type) && (!scope.profileId || scope.profileId === profileId)

/* ---- Áp dụng ---- */

export function checkRule(rule: SafetyRule, { type, profileId, values }: AssessmentSnapshot, profile?: UavProfile) {
  const actual = values[rule.variable]
  const base = rule.limitField ? profile?.[rule.limitField] : 100
  if (!covers(rule, type, profileId) || base === undefined) return null
  const limit = (base * rule.limit) / 100
  const violated = { GT: actual > limit, GTE: actual >= limit, LT: actual < limit, LTE: actual <= limit }[rule.operator]
  return { actual, limit, violated }
}

export const evidenceText = (message: string, actual: string, limit: string) =>
  message.replaceAll('{giá trị}', actual).replaceAll('{giới hạn}', limit)

/** Thứ tự được xét của một phạm vi, từ 1 (khớp cả hai) đến 4 (mặc định). */
export const scopeRank = ({ type, profileId }: PolicyScope) => 4 - (type ? 2 : 0) - (profileId ? 1 : 0)

/** Chỉ xét điểm, chưa xét luật. */
export const decisionOf = ({ degraded, fly }: Pick<ThresholdSet, 'degraded' | 'fly'>, score: number): DssDecision =>
  score >= fly ? 'FLY' : score >= degraded ? 'DEGRADED' : 'NO_FLY'

/** Khớp cả hai, rồi loại nhiệm vụ, rồi dòng drone, cuối cùng là bộ mặc định. */
export function thresholdFor(policy: SafetyPolicy, type: MissionType | null, profileId: string | undefined) {
  return policy.thresholds
    .filter((set) => set.active && covers(set, type, profileId))
    .toSorted((a, b) => scopeRank(a) - scopeRank(b))[0] as ThresholdSet | undefined
}

export const isDefaultSet = (set: PolicyScope) => !set.type && !set.profileId

/** Luật cứng quyết định trước; không vi phạm mới xét điểm, và luật cảnh báo chỉ hạ xuống bay có điều kiện. */
export function decide(
  policy: SafetyPolicy,
  rules: SafetyRule[],
  item: AssessmentSnapshot,
  profile?: UavProfile,
): DssDecision {
  const violated = rules.filter((rule) => checkRule(rule, item, profile)?.violated)
  if (violated.some((rule) => rule.kind === 'HARD')) return 'NO_FLY'
  const set = thresholdFor(policy, item.type, item.profileId)
  if (!set || item.score < set.degraded) return 'NO_FLY'
  return violated.length || item.score < set.fly ? 'DEGRADED' : 'FLY'
}

export const maxTrialDays = 90

export function trialRangeError(from: string, to: string, today: string) {
  if (!from || !to) return 'Vui lòng chọn đủ từ ngày và đến ngày'
  if (from > to) return 'Từ ngày phải trước đến ngày'
  if (to > today) return 'Đến ngày không được ở tương lai'
  return (Date.parse(to) - Date.parse(from)) / 86_400_000 > maxTrialDays
    ? `Chỉ chạy thử tối đa ${maxTrialDays} ngày`
    : ''
}

/** Chạy thử: so quyết định hiện tại với lúc luật này được bật hoặc tắt ngược lại. Không ghi gì. */
export function tryRule(
  policy: SafetyPolicy,
  code: string,
  snapshots: AssessmentSnapshot[],
  profiles: UavProfile[],
  from: string,
  to: string,
) {
  const rule = requireRule(policy, code)
  const others = policy.rules.filter((item) => item.enabled && item.code !== code)
  const checked = snapshots
    .filter((item) => {
      const day = vnDate(new Date(item.at))
      return day >= from && day <= to
    })
    .flatMap((item) => {
      const profile = profiles.find((entry) => entry.id === item.profileId)
      const result = checkRule(rule, item, profile)
      if (!result) return []
      const [on, off] = [decide(policy, [...others, rule], item, profile), decide(policy, others, item, profile)]
      return [{ item, ...result, before: rule.enabled ? on : off, after: rule.enabled ? off : on }]
    })
  return {
    total: checked.length,
    violated: checked.filter((row) => row.violated).length,
    changed: checked.filter((row) => row.before !== row.after),
  }
}

/* ---- Chuyến bay bị ảnh hưởng ---- */

type FlightTest = (type: MissionType | null, profileId: string | undefined) => boolean

function flightsWhere(data: RequestsData, drones: ScopeDrone[], test: FlightTest): ScheduledLog[] {
  return allLogs(data).filter(
    ({ ticket, log }) =>
      log.status === 'PLANNED' &&
      !log.released &&
      test(ticket.terms.type, drones.find((drone) => drone.id === log.droneId)?.profileId),
  )
}

/** Chuyến chưa bay nằm trong một trong các phạm vi. */
export const flightsInScope = (data: RequestsData, drones: ScopeDrone[], scopes: PolicyScope[]) =>
  flightsWhere(data, drones, (type, profileId) => scopes.some((scope) => covers(scope, type, profileId)))

/** Chuyến chưa bay sẽ được chấm theo bộ ngưỡng của phạm vi này. */
export function flightsUsing(data: RequestsData, drones: ScopeDrone[], scope: PolicyScope) {
  const others = data.policy.thresholds.filter((set) => !sameScope(set, scope))
  const probe: ThresholdSet = { ...scope, code: '', degraded: 0, fly: 1, basis: '', active: true, version: 0 }
  const policy = { ...data.policy, thresholds: [...others, probe] }
  return flightsWhere(data, drones, (type, profileId) => thresholdFor(policy, type, profileId) === probe)
}

/* ---- Ghi thay đổi ---- */

function log(
  data: RequestsData,
  actor: Actor,
  kind: PolicyKind,
  { code, version }: { code: string; version: number },
  title: string,
  text: string,
  reason: string,
) {
  data.policy.changes.unshift({ at: actor.now, actor: actor.name, kind, code, version, title, text, reason })
}

export const changesOf = (policy: SafetyPolicy, kind: PolicyKind, code: string) =>
  policy.changes.filter((change) => change.kind === kind && change.code === code)

/* ---- Luật an toàn (M2.3, M2.4, M2.7) ---- */

export type RuleInput = Omit<SafetyRule, 'enabled' | 'version'>

export function requireRule(policy: SafetyPolicy, code: string) {
  const rule = policy.rules.find((item) => item.code === code)
  if (!rule) throw new RuleError('Không tìm thấy luật này.')
  return rule
}

/** Hai luật cùng loại, cùng biến, cùng chiều và cùng phạm vi thì luật rộng hơn làm luật kia thành thừa. */
function conflictOf(policy: SafetyPolicy, rule: RuleInput) {
  const upward = (operator: RuleOperator) => operator.startsWith('G')
  return policy.rules.find(
    (item) =>
      item.enabled &&
      item.code !== rule.code &&
      item.kind === rule.kind &&
      item.variable === rule.variable &&
      upward(item.operator) === upward(rule.operator) &&
      sameScope(item, rule),
  )
}
function requireNoConflict(policy: SafetyPolicy, rule: RuleInput) {
  const other = conflictOf(policy, rule)
  if (other)
    throw new RuleError(
      `Trùng với luật ${other.code} đang bật: cùng loại, cùng điều kiện và cùng phạm vi. Hãy sửa luật đó.`,
    )
}

export type RuleErrors = Partial<Record<'code' | 'name' | 'limit' | 'message', string>>

export function ruleErrors(policy: SafetyPolicy, input: RuleInput, isNew: boolean): RuleErrors {
  const errors: RuleErrors = {}
  const { min, max, unit } = ruleVariables[input.variable]
  if (isNew) {
    if (!input.code) errors.code = 'Vui lòng nhập mã luật'
    else if (!/^[A-Z0-9]+(-[A-Z0-9]+)+$/.test(input.code)) errors.code = 'Mã gồm chữ, số và dấu gạch, ví dụ HR-WIND-01'
    else if (policy.rules.some((rule) => rule.code === input.code)) errors.code = 'Mã này đã có'
  }
  if (!input.name.trim()) errors.name = 'Vui lòng nhập tên luật'
  if (Number.isNaN(input.limit)) errors.limit = 'Vui lòng nhập giới hạn'
  else if (input.limitField && (input.limit <= 0 || input.limit > 100))
    errors.limit = 'Phải lớn hơn 0 và không quá 100%'
  else if (!input.limitField && (input.limit < min || input.limit > max))
    errors.limit = `Phải từ ${amount(min)} đến ${amount(max, unit)}`
  if (!input.message.trim()) errors.message = 'Vui lòng nhập câu hiển thị'
  return errors
}

const describe = (rule: RuleInput) => `${ruleKindLabels[rule.kind]}: ${conditionText(rule)}`

export function saveRule(
  data: RequestsData,
  actor: Actor,
  drones: ScopeDrone[],
  input: RuleInput,
  current: string | null,
  reason = '',
) {
  const { policy } = data
  const next: RuleInput = {
    ...input,
    code: current ?? input.code,
    name: input.name.trim(),
    message: input.message.trim(),
    actionId: input.kind === 'SOFT' ? input.actionId : '',
  }
  const problem = Object.values(ruleErrors(policy, next, current === null))[0]
  if (problem) throw new RuleError(problem)
  if (!ruleVariables[next.variable].fields.includes(next.limitField!) && next.limitField)
    throw new RuleError('Giới hạn phải cùng đơn vị với điều kiện')
  if (current === null) {
    policy.rules.push({ ...next, enabled: false, version: 1 })
    log(data, actor, 'rule', { code: next.code, version: 1 }, 'Tạo luật', describe(next), reason.trim())
    return next.code
  }
  const rule = requireRule(policy, current)
  if ((Object.keys(next) as (keyof RuleInput)[]).every((key) => rule[key] === next[key]))
    throw new RuleError('Chưa có thay đổi nào để lưu.')
  if (rule.enabled) requireNoConflict(policy, next)
  const affected = rule.enabled ? flightsInScope(data, drones, [rule, next]) : []
  Object.assign(rule, next, { version: rule.version + 1 })
  log(data, actor, 'rule', rule, 'Sửa luật', describe(rule), reason.trim())
  markForReview(data, actor, affected, `Luật an toàn ${rule.code} vừa đổi sang v${rule.version}.`)
  return rule.code
}

export function toggleRule(data: RequestsData, actor: Actor, drones: ScopeDrone[], code: string, reason: string) {
  const rule = requireRule(data.policy, code)
  const why = requireText(reason, rule.enabled ? 'Vui lòng nhập lý do tắt' : 'Vui lòng nhập lý do bật')
  if (!rule.enabled) requireNoConflict(data.policy, rule)
  rule.enabled = !rule.enabled
  const verb = rule.enabled ? 'bật' : 'tắt'
  log(data, actor, 'rule', rule, rule.enabled ? 'Bật luật' : 'Tắt luật', describe(rule), why)
  markForReview(data, actor, flightsInScope(data, drones, [rule]), `Luật an toàn ${code} vừa được ${verb}.`)
}

/* ---- Bộ ngưỡng (M2.5) ---- */

export interface ThresholdInput extends PolicyScope {
  degraded: number
  fly: number
  basis: string
}

export const thresholdText = ({ degraded, fly }: Pick<ThresholdSet, 'degraded' | 'fly'>) =>
  `Có điều kiện từ ${scoreText(degraded)}, bay từ ${scoreText(fly)}`

export const isOrdered = ({ degraded, fly }: Pick<ThresholdSet, 'degraded' | 'fly'>) =>
  degraded >= 0 && degraded < fly && fly <= 1

function requireSet(policy: SafetyPolicy, code: string) {
  const set = policy.thresholds.find((item) => item.code === code)
  if (!set) throw new RuleError('Không tìm thấy bộ ngưỡng này.')
  return set
}

/** Mã đặt theo phạm vi, ví dụ TH-SPRAY-T25. */
function thresholdCode(policy: SafetyPolicy, { type, profileId }: PolicyScope, profiles: Named[]) {
  const model = profiles
    .find((profile) => profile.id === profileId)
    ?.model.split(' ')
    .at(-1)
    ?.toUpperCase()
  const base = ['TH', type, model].filter(Boolean).join('-')
  const taken = policy.thresholds.map((set) => set.code)
  let code = base
  for (let index = 2; taken.includes(code); index++) code = `${base}-${index}`
  return code
}

export function saveThreshold(
  data: RequestsData,
  actor: Actor,
  fleet: { drones: ScopeDrone[]; profiles: Named[] },
  input: ThresholdInput,
  current: string | null,
) {
  const { policy } = data
  if (Number.isNaN(input.degraded) || Number.isNaN(input.fly)) throw new RuleError('Vui lòng nhập đủ hai ngưỡng')
  if (!isOrdered(input)) throw new RuleError('Ngưỡng phải từ 0 đến 1 và ngưỡng bay phải cao hơn ngưỡng có điều kiện')
  const basis = input.basis.trim()
  if (current === null) {
    const same = policy.thresholds.find((set) => sameScope(set, input))
    if (same)
      throw new RuleError(
        `Phạm vi này đã có bộ ${same.code}${same.active ? '' : ' (đang ngưng)'}. Hãy ${same.active ? 'sửa' : 'dùng lại'} bộ đó.`,
      )
    const set = { ...input, basis, code: thresholdCode(policy, input, fleet.profiles), active: true, version: 1 }
    const affected = flightsUsing(data, fleet.drones, set)
    policy.thresholds.push(set)
    log(data, actor, 'threshold', set, 'Tạo bộ ngưỡng', thresholdText(set), basis)
    markForReview(data, actor, affected, `Có bộ ngưỡng quyết định mới ${set.code}.`)
    return set.code
  }
  const set = requireSet(policy, current)
  if (set.degraded === input.degraded && set.fly === input.fly) throw new RuleError('Hãy đổi ít nhất một ngưỡng')
  Object.assign(set, { degraded: input.degraded, fly: input.fly, basis, version: set.version + 1 })
  log(data, actor, 'threshold', set, 'Sửa ngưỡng', thresholdText(set), basis)
  if (set.active)
    markForReview(
      data,
      actor,
      flightsUsing(data, fleet.drones, set),
      `Bộ ngưỡng quyết định ${set.code} vừa đổi sang v${set.version}.`,
    )
  return set.code
}

export function toggleThreshold(data: RequestsData, actor: Actor, drones: ScopeDrone[], code: string, reason: string) {
  const set = requireSet(data.policy, code)
  if (isDefaultSet(set)) throw new RuleError('Bộ mặc định không được ngưng.')
  const why = requireText(reason, 'Vui lòng nhập lý do')
  const affected = flightsUsing(data, drones, set)
  set.active = !set.active
  log(data, actor, 'threshold', set, set.active ? 'Dùng lại' : 'Ngưng dùng', thresholdText(set), why)
  markForReview(data, actor, affected, `Bộ ngưỡng quyết định ${code} vừa ${set.active ? 'dùng lại' : 'ngưng dùng'}.`)
}

/* ---- Hành động khi bay có điều kiện (M2.6) ---- */

export type ActionInput = Omit<ConditionalAction, 'id'>

export const activeActions = (policy: SafetyPolicy) => policy.actions.filter((action) => action.active)

export function saveAction(data: RequestsData, actor: Actor, input: ActionInput, id: string | null) {
  const { policy } = data
  const next = {
    ...input,
    name: requireText(input.name, 'Vui lòng nhập tên hành động'),
    parameter: input.parameter.trim(),
    unit: input.unit.trim(),
    description: input.description.trim(),
  }
  const same = (a: string, b: string) => a.toLocaleLowerCase('vi') === b.toLocaleLowerCase('vi')
  if (policy.actions.some((action) => action.id !== id && same(action.name, next.name)))
    throw new RuleError('Đã có hành động trùng tên')
  if (!next.active && !activeActions(policy).some((action) => action.id !== id))
    throw new RuleError('Phải còn ít nhất một hành động đang dùng, nếu không sẽ không duyệt được bay có điều kiện.')
  const text = [actionTypes[next.type].label, next.parameter && `${next.parameter} (${next.unit || 'không đơn vị'})`]
  const entry = (title: string, code: string) =>
    log(data, actor, 'action', { code, version: 1 }, `${title}: ${next.name}`, text.filter(Boolean).join(' · '), '')
  if (id === null) {
    const added = `HD-${String(policy.actions.length + 1).padStart(2, '0')}`
    policy.actions.push({ ...next, id: added })
    return entry('Thêm hành động', added)
  }
  const action = policy.actions.find((item) => item.id === id)
  if (!action) throw new RuleError('Không tìm thấy hành động này.')
  if ((Object.keys(next) as (keyof ActionInput)[]).every((key) => action[key] === next[key]))
    throw new RuleError('Chưa có thay đổi nào để lưu.')
  const title = action.active === next.active ? 'Sửa hành động' : next.active ? 'Dùng lại hành động' : 'Ngưng hành động'
  Object.assign(action, next)
  entry(title, id)
}

export const trialText = (from: string, to: string) => `${formatDay(from)} đến ${formatDay(to)}`
