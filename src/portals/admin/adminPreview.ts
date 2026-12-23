/**
 * Dữ liệu tạm cho các màn Admin mà BE chưa có API: nhật ký thao tác (AUTH-05), loại nhiệm vụ (CFG-01),
 * thiết lập vận hành (CFG-03) và danh mục model (MDL-01/02). Hình dạng bám theo bảng ERD V3
 * (audit_events, mission_types, operating_config_versions, dss_model_versions, dss_model_deployments)
 * để lúc nối API chỉ cần thay thân hàm.
 *
 * Kho bắt đầu rỗng: chưa có tài liệu nhóm chốt giá trị nghiệp vụ (TTL, ngưỡng, loại nhiệm vụ), nên không tự bịa.
 * Dữ liệu chỉ sống trong phiên trình duyệt, tải lại trang là mất.
 */

export type DepartureMode = 'ON_SITE' | 'FROM_STATION'
export const departureModeLabels: Record<DepartureMode, string> = {
  ON_SITE: 'Xuất phát tại ruộng',
  FROM_STATION: 'Xuất phát từ trạm',
}

/** Thông tin khách phải khai khi gửi phiếu cho loại nhiệm vụ này (required_field_schema). */
export const requiredFieldOptions = [
  { key: 'field', label: 'Cánh đồng' },
  { key: 'targetArea', label: 'Diện tích cần làm' },
  { key: 'cropType', label: 'Loại cây trồng' },
  { key: 'cropStage', label: 'Giai đoạn sinh trưởng' },
  { key: 'preferredDate', label: 'Ngày mong muốn' },
  { key: 'timeWindow', label: 'Khung giờ mong muốn' },
  { key: 'material', label: 'Vật tư sử dụng' },
  { key: 'note', label: 'Ghi chú cho đội bay' },
] as const
export type RequiredFieldKey = (typeof requiredFieldOptions)[number]['key']

export interface OperatingParameter {
  key: string
  label: string
  unit: string
  value: number
}

export interface MissionType {
  id: string
  code: string
  name: string
  description: string
  requiredFields: RequiredFieldKey[]
  departureModes: DepartureMode[]
  defaultDepartureMode: DepartureMode
  operatingParameters: OperatingParameter[]
  /** Expert thiết lập ở CFG-02; Admin chỉ xem. */
  capabilities: string[]
  active: boolean
}

export type MissionTypeInput = Omit<MissionType, 'id' | 'capabilities' | 'active'>

export interface OperatingConfig {
  weatherTtlMinutes: number
  socTtlMinutes: number
  sohMaxAgeDays: number
  energyReservePercent: number
  chargeRatePercentPerMinute: number
  chargeTargetPercent: number
}

export const operatingConfigFields: { key: keyof OperatingConfig; label: string; unit: string; hint: string }[] = [
  {
    key: 'weatherTtlMinutes',
    label: 'TTL thời tiết',
    unit: 'phút',
    hint: 'Quá hạn thì dữ liệu thời tiết bị đánh dấu Hết hạn (ENV-03).',
  },
  { key: 'socTtlMinutes', label: 'TTL SoC pin', unit: 'phút', hint: 'Số đo SoC cũ hơn thì phải đo lại trước bay.' },
  { key: 'sohMaxAgeDays', label: 'Hạn SoH', unit: 'ngày', hint: 'SoH cũ hơn thì pin không dùng cho đánh giá DSS.' },
  {
    key: 'energyReservePercent',
    label: 'Dự phòng năng lượng',
    unit: '%',
    hint: 'Phần năng lượng giữ lại, không tính vào quãng bay.',
  },
  {
    key: 'chargeRatePercentPerMinute',
    label: 'Tốc độ sạc giả lập',
    unit: '%/phút',
    hint: 'Dùng cho nguồn SoC giả lập (BAT-06).',
  },
  { key: 'chargeTargetPercent', label: 'Mức sạc đầy giả lập', unit: '%', hint: 'Nguồn giả lập dừng sạc ở mức này.' },
]

export interface OperatingConfigVersion {
  id: string
  versionNo: number
  values: OperatingConfig
  note: string
  createdBy: string
  createdAt: string
  activatedAt?: string
  retiredAt?: string
}

export interface ModelVersion {
  id: string
  modelCode: string
  versionNo: string
  integrationKey: string
  description: string
  createdBy: string
  createdAt: string
}

export type UsageRole = 'FEASIBILITY_SCORE' | 'GO_NO_GO'
export const usageRoleLabels: Record<UsageRole, string> = {
  FEASIBILITY_SCORE: 'Điểm khả thi (DSS-04)',
  GO_NO_GO: 'GO / NO-GO đối chiếu (DSS-10)',
}

export interface ModelDeployment {
  id: string
  modelVersionId: string
  missionTypeId: string
  uavProfileName: string
  usageRole: UsageRole
  features: string[]
  configuredBy: string
  configuredAt: string
  reviewedBy?: string
  reviewedAt?: string
  activatedAt?: string
  retiredAt?: string
}

export type DeploymentStatus = 'WAITING_REVIEW' | 'REVIEWED' | 'ACTIVE' | 'RETIRED'
export const deploymentStatus = (deployment: ModelDeployment): DeploymentStatus =>
  deployment.retiredAt
    ? 'RETIRED'
    : deployment.activatedAt
      ? 'ACTIVE'
      : deployment.reviewedAt
        ? 'REVIEWED'
        : 'WAITING_REVIEW'

export interface AuditEvent {
  id: string
  actor: string
  entityType: string
  entityKey: string
  actionCode: string
  before?: Record<string, unknown>
  after?: Record<string, unknown>
  reason?: string
  occurredAt: string
}

export const entityTypeLabels: Record<string, string> = {
  MISSION_TYPE: 'Loại nhiệm vụ',
  OPERATING_CONFIG: 'Thiết lập vận hành',
  DSS_MODEL_VERSION: 'Model',
  DSS_MODEL_DEPLOYMENT: 'Cấu hình model',
}

export const actionLabels: Record<string, string> = {
  CREATE: 'Tạo mới',
  UPDATE: 'Cập nhật',
  DEACTIVATE: 'Ngưng sử dụng',
  REACTIVATE: 'Dùng lại',
  ACTIVATE: 'Kích hoạt',
  RETIRE: 'Ngừng áp dụng',
}

interface Store {
  missionTypes: MissionType[]
  configs: OperatingConfigVersion[]
  models: ModelVersion[]
  deployments: ModelDeployment[]
  audit: AuditEvent[]
}

const empty = (): Store => ({ missionTypes: [], configs: [], models: [], deployments: [], audit: [] })
let store = empty()

export function resetPreviewStore() {
  store = empty()
}

const now = () => new Date().toISOString()
const clone = <T>(value: T): T => structuredClone(value)

export class PreviewError extends Error {}

export function recordAuditEvent(actor: string, event: Omit<AuditEvent, 'id' | 'actor' | 'occurredAt'>) {
  store.audit.unshift({ ...clone(event), id: crypto.randomUUID(), actor, occurredAt: now() })
}

// ---------- Nhật ký thao tác ----------

export interface AuditQuery {
  search: string
  entityType: string
  actionCode: string
  from: string
  to: string
}

export async function listAuditEvents(query: AuditQuery): Promise<AuditEvent[]> {
  const text = query.search.trim().toLowerCase()
  return clone(
    store.audit.filter(
      (event) =>
        (!text ||
          [event.entityKey, event.actor, event.reason ?? ''].some((value) => value.toLowerCase().includes(text))) &&
        (!query.entityType || event.entityType === query.entityType) &&
        (!query.actionCode || event.actionCode === query.actionCode) &&
        (!query.from || event.occurredAt.slice(0, 10) >= query.from) &&
        (!query.to || event.occurredAt.slice(0, 10) <= query.to),
    ),
  )
}

/** Các trường đổi giữa bản trước và bản sau, để hiện bảng so sánh. */
export function auditChanges(event: AuditEvent) {
  const keys = [...new Set([...Object.keys(event.before ?? {}), ...Object.keys(event.after ?? {})])]
  return keys
    .map((key) => ({ key, before: event.before?.[key], after: event.after?.[key] }))
    .filter((change) => JSON.stringify(change.before) !== JSON.stringify(change.after))
}

// ---------- Loại nhiệm vụ ----------

export const missionCodePattern = /^[A-Z][A-Z0-9_]{1,39}$/

export function missionTypeProblem(input: MissionTypeInput, existingId?: string): string | null {
  if (!missionCodePattern.test(input.code.trim()))
    return 'Mã gồm 2–40 ký tự IN HOA, số hoặc gạch dưới, bắt đầu bằng chữ.'
  if (store.missionTypes.some((item) => item.code === input.code.trim() && item.id !== existingId))
    return 'Mã loại nhiệm vụ đã tồn tại.'
  if (!input.name.trim()) return 'Nhập tên loại nhiệm vụ.'
  if (!input.departureModes.length) return 'Chọn ít nhất một chế độ xuất phát.'
  if (!input.departureModes.includes(input.defaultDepartureMode))
    return 'Chế độ mặc định phải nằm trong các chế độ đã chọn.'
  if (!input.requiredFields.includes('field')) return 'Phiếu nhiệm vụ luôn phải chọn cánh đồng.'
  const keys = input.operatingParameters.map((item) => item.key)
  if (input.operatingParameters.some((item) => !item.label.trim() || !Number.isFinite(item.value)))
    return 'Mỗi tham số tác nghiệp cần tên và giá trị số.'
  if (new Set(keys).size !== keys.length) return 'Tên tham số tác nghiệp bị trùng.'
  return null
}

const parameterKey = (label: string) =>
  label
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/gi, 'd')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')

const normalizeMissionType = (input: MissionTypeInput): MissionTypeInput => ({
  ...input,
  code: input.code.trim(),
  name: input.name.trim(),
  description: input.description.trim(),
  operatingParameters: input.operatingParameters.map((item) => ({
    ...item,
    label: item.label.trim(),
    unit: item.unit.trim(),
    key: parameterKey(item.label),
  })),
})

export async function listMissionTypes(): Promise<MissionType[]> {
  return clone(store.missionTypes)
}

export async function createMissionType(actor: string, input: MissionTypeInput): Promise<MissionType> {
  const normalized = normalizeMissionType(input)
  const problem = missionTypeProblem(normalized)
  if (problem) throw new PreviewError(problem)
  const created: MissionType = { ...normalized, id: crypto.randomUUID(), capabilities: [], active: true }
  store.missionTypes.push(created)
  recordAuditEvent(actor, {
    entityType: 'MISSION_TYPE',
    entityKey: created.code,
    actionCode: 'CREATE',
    after: summaryOf(created),
  })
  return clone(created)
}

export async function updateMissionType(
  actor: string,
  id: string,
  input: MissionTypeInput,
  reason: string,
): Promise<MissionType> {
  const current = store.missionTypes.find((item) => item.id === id)
  if (!current) throw new PreviewError('Không tìm thấy loại nhiệm vụ.')
  // Mã là khóa nghiệp vụ mà phiếu và ticket đã tham chiếu, nên không cho đổi.
  const normalized = normalizeMissionType({ ...input, code: current.code })
  const problem = missionTypeProblem(normalized, id)
  if (problem) throw new PreviewError(problem)
  const before = summaryOf(current)
  Object.assign(current, normalized)
  recordAuditEvent(actor, {
    entityType: 'MISSION_TYPE',
    entityKey: current.code,
    actionCode: 'UPDATE',
    before,
    after: summaryOf(current),
    reason: reason.trim() || undefined,
  })
  return clone(current)
}

export async function setMissionTypeActive(actor: string, id: string, active: boolean, reason: string) {
  const current = store.missionTypes.find((item) => item.id === id)
  if (!current) throw new PreviewError('Không tìm thấy loại nhiệm vụ.')
  if (!active && !reason.trim()) throw new PreviewError('Nhập lý do ngưng sử dụng.')
  current.active = active
  recordAuditEvent(actor, {
    entityType: 'MISSION_TYPE',
    entityKey: current.code,
    actionCode: active ? 'REACTIVATE' : 'DEACTIVATE',
    before: { active: !active },
    after: { active },
    reason: reason.trim() || undefined,
  })
}

function summaryOf(item: MissionType): Record<string, unknown> {
  return {
    name: item.name,
    description: item.description,
    requiredFields: item.requiredFields.join(', '),
    departureModes: item.departureModes.join(', '),
    defaultDepartureMode: item.defaultDepartureMode,
    operatingParameters: item.operatingParameters.map((p) => `${p.label}: ${p.value}${p.unit ? ` ${p.unit}` : ''}`),
  }
}

// ---------- Thiết lập vận hành ----------

export function operatingConfigProblem(values: OperatingConfig): string | null {
  for (const field of operatingConfigFields) {
    const value = values[field.key]
    if (!Number.isFinite(value) || value <= 0) return `${field.label} phải là số lớn hơn 0.`
  }
  for (const key of ['energyReservePercent', 'chargeTargetPercent'] as const)
    if (values[key] > 100) return `${operatingConfigFields.find((f) => f.key === key)!.label} không được quá 100%.`
  for (const key of ['weatherTtlMinutes', 'socTtlMinutes', 'sohMaxAgeDays'] as const)
    if (!Number.isInteger(values[key]))
      return `${operatingConfigFields.find((f) => f.key === key)!.label} phải là số nguyên.`
  return null
}

export async function listConfigVersions(): Promise<OperatingConfigVersion[]> {
  return clone([...store.configs].sort((a, b) => b.versionNo - a.versionNo))
}

export const activeConfig = (versions: OperatingConfigVersion[]) =>
  versions.find((version) => version.activatedAt && !version.retiredAt)

export async function createConfigVersion(
  actor: string,
  values: OperatingConfig,
  note: string,
): Promise<OperatingConfigVersion> {
  const problem = operatingConfigProblem(values)
  if (problem) throw new PreviewError(problem)
  if (!note.trim()) throw new PreviewError('Ghi lý do thay đổi để người sau hiểu vì sao.')
  const version: OperatingConfigVersion = {
    id: crypto.randomUUID(),
    versionNo: Math.max(0, ...store.configs.map((item) => item.versionNo)) + 1,
    values: { ...values },
    note: note.trim(),
    createdBy: actor,
    createdAt: now(),
  }
  store.configs.push(version)
  recordAuditEvent(actor, {
    entityType: 'OPERATING_CONFIG',
    entityKey: `v${version.versionNo}`,
    actionCode: 'CREATE',
    after: { ...values },
    reason: version.note,
  })
  return clone(version)
}

/** Chỉ một phiên bản hiệu lực: kích hoạt bản mới thì bản đang chạy chuyển sang ngừng áp dụng. */
export async function activateConfigVersion(actor: string, id: string) {
  const target = store.configs.find((item) => item.id === id)
  if (!target) throw new PreviewError('Không tìm thấy phiên bản.')
  if (target.activatedAt) throw new PreviewError('Phiên bản này đã được kích hoạt trước đó.')
  const current = activeConfig(store.configs)
  const time = now()
  if (current) current.retiredAt = time
  target.activatedAt = time
  recordAuditEvent(actor, {
    entityType: 'OPERATING_CONFIG',
    entityKey: `v${target.versionNo}`,
    actionCode: 'ACTIVATE',
    before: current ? { ...current.values } : undefined,
    after: { ...target.values },
    reason: current ? `Thay cho v${current.versionNo}` : 'Phiên bản đầu tiên',
  })
}

// ---------- Danh mục model ----------

export function modelVersionProblem(input: Pick<ModelVersion, 'modelCode' | 'versionNo' | 'integrationKey'>) {
  if (!missionCodePattern.test(input.modelCode.trim()))
    return 'Mã model gồm 2–40 ký tự IN HOA, số hoặc gạch dưới, bắt đầu bằng chữ.'
  if (!input.versionNo.trim()) return 'Nhập số phiên bản.'
  if (!input.integrationKey.trim()) return 'Nhập khóa tích hợp để BE gọi đúng model.'
  if (
    store.models.some((item) => item.modelCode === input.modelCode.trim() && item.versionNo === input.versionNo.trim())
  )
    return 'Phiên bản này của model đã có.'
  return null
}

export async function listModels(): Promise<{ models: ModelVersion[]; deployments: ModelDeployment[] }> {
  return clone({ models: store.models, deployments: store.deployments })
}

export async function createModelVersion(
  actor: string,
  input: Pick<ModelVersion, 'modelCode' | 'versionNo' | 'integrationKey' | 'description'>,
): Promise<ModelVersion> {
  const problem = modelVersionProblem(input)
  if (problem) throw new PreviewError(problem)
  const model: ModelVersion = {
    id: crypto.randomUUID(),
    modelCode: input.modelCode.trim(),
    versionNo: input.versionNo.trim(),
    integrationKey: input.integrationKey.trim(),
    description: input.description.trim(),
    createdBy: actor,
    createdAt: now(),
  }
  store.models.push(model)
  recordAuditEvent(actor, {
    entityType: 'DSS_MODEL_VERSION',
    entityKey: `${model.modelCode} ${model.versionNo}`,
    actionCode: 'CREATE',
    after: { integrationKey: model.integrationKey, description: model.description },
  })
  return clone(model)
}

export type DeploymentInput = Pick<
  ModelDeployment,
  'modelVersionId' | 'missionTypeId' | 'uavProfileName' | 'usageRole' | 'features'
>

export async function createDeployment(actor: string, input: DeploymentInput): Promise<ModelDeployment> {
  const model = store.models.find((item) => item.id === input.modelVersionId)
  const missionType = store.missionTypes.find((item) => item.id === input.missionTypeId)
  if (!model) throw new PreviewError('Chọn model.')
  if (!missionType) throw new PreviewError('Chọn loại nhiệm vụ.')
  if (!missionType.active) throw new PreviewError('Loại nhiệm vụ đang ngưng sử dụng.')
  const features = [...new Set(input.features.map((item) => item.trim()).filter(Boolean))]
  if (!features.length) throw new PreviewError('Khai báo ít nhất một đặc trưng đầu vào cho model.')
  const deployment: ModelDeployment = {
    ...input,
    uavProfileName: input.uavProfileName.trim(),
    features,
    id: crypto.randomUUID(),
    configuredBy: actor,
    configuredAt: now(),
  }
  store.deployments.push(deployment)
  recordAuditEvent(actor, {
    entityType: 'DSS_MODEL_DEPLOYMENT',
    entityKey: `${model.modelCode} ${model.versionNo} → ${missionType.code}`,
    actionCode: 'CREATE',
    after: {
      usageRole: deployment.usageRole,
      uavProfile: deployment.uavProfileName || 'Mọi UAV Profile',
      features: deployment.features,
    },
  })
  return clone(deployment)
}

const scopeOf = (deployment: ModelDeployment) =>
  `${deployment.missionTypeId}|${deployment.uavProfileName}|${deployment.usageRole}`

/** Theo MDL-02: Admin cấu hình, Expert rà soát; chỉ bản đã rà soát mới được kích hoạt. */
export async function activateDeployment(actor: string, id: string) {
  const target = store.deployments.find((item) => item.id === id)
  if (!target) throw new PreviewError('Không tìm thấy cấu hình.')
  const status = deploymentStatus(target)
  if (status === 'WAITING_REVIEW') throw new PreviewError('Expert chưa rà soát cấu hình này.')
  if (status !== 'REVIEWED') throw new PreviewError('Cấu hình này không còn chờ kích hoạt.')
  const time = now()
  const replaced = store.deployments.find(
    (item) => item.id !== id && deploymentStatus(item) === 'ACTIVE' && scopeOf(item) === scopeOf(target),
  )
  if (replaced) replaced.retiredAt = time
  target.activatedAt = time
  recordAuditEvent(actor, {
    entityType: 'DSS_MODEL_DEPLOYMENT',
    entityKey: id.slice(0, 8),
    actionCode: 'ACTIVATE',
    reason: replaced ? `Thay cho cấu hình ${replaced.id.slice(0, 8)}` : undefined,
  })
}

export async function retireDeployment(actor: string, id: string, reason: string) {
  const target = store.deployments.find((item) => item.id === id)
  if (!target) throw new PreviewError('Không tìm thấy cấu hình.')
  if (target.retiredAt) throw new PreviewError('Cấu hình đã ngừng áp dụng.')
  if (!reason.trim()) throw new PreviewError('Nhập lý do ngừng áp dụng.')
  target.retiredAt = now()
  recordAuditEvent(actor, {
    entityType: 'DSS_MODEL_DEPLOYMENT',
    entityKey: id.slice(0, 8),
    actionCode: 'RETIRE',
    reason: reason.trim(),
  })
}

/** Chỉ cho bản xem trước: giả lập bước Expert rà soát (MDL-02) để thử được nút Kích hoạt. */
export async function simulateExpertReview(id: string) {
  const target = store.deployments.find((item) => item.id === id)
  if (!target || deploymentStatus(target) !== 'WAITING_REVIEW') throw new PreviewError('Cấu hình không chờ rà soát.')
  target.reviewedBy = 'Expert (giả lập)'
  target.reviewedAt = now()
}
