import { useEffect, useState } from 'react'
import { useAuth } from '@/auth/authContext'
import { useFleet } from '@/store/fleetContext'
import {
  inputClass,
  labelClass,
  Notice,
  PageIntro,
  Panel,
  tableClass,
  tdClass,
  textareaClass,
  thClass,
} from '@/features/operations/OperationUi'
import Button from '@/components/ui/Button'
import Modal, { InfoNote } from '@/components/ui/Modal'
import { Badge, type BadgeTone } from '@/components/ui/Badge'
import EmptyState from '@/components/ui/EmptyState'
import Tabs from '@/components/ui/Tabs'
import { PreviewBanner } from './AdminUi'
import { formatDateTime, useAction } from './adminHelpers'
import {
  activateDeployment,
  createDeployment,
  createModelVersion,
  deploymentStatus,
  listModels,
  modelVersionProblem,
  retireDeployment,
  simulateExpertReview,
  usageRoleLabels,
  type DeploymentInput,
  type DeploymentStatus,
  type MissionType,
  type ModelDeployment,
  type ModelVersion,
  type UsageRole,
} from './adminPreview'
import { listMissionTypes } from './missionTypesApi'

type Tab = 'deployments' | 'models'
type Dialog = { kind: 'model' } | { kind: 'deployment' } | { kind: 'retire'; deployment: ModelDeployment }

const statusView: Record<DeploymentStatus, { label: string; tone: BadgeTone }> = {
  WAITING_REVIEW: { label: 'Chờ Expert rà soát', tone: 'warning' },
  REVIEWED: { label: 'Đã rà soát', tone: 'info' },
  ACTIVE: { label: 'Đang kích hoạt', tone: 'success' },
  RETIRED: { label: 'Ngừng áp dụng', tone: 'muted' },
}

export default function ModelsPage() {
  const { session } = useAuth()
  const actor = session?.user.fullName ?? 'Quản trị viên'
  const [tab, setTab] = useState<Tab>('deployments')
  const mode = session?.mode ?? 'demo'
  const token = session?.accessToken
  const [models, setModels] = useState<ModelVersion[]>([])
  const [deployments, setDeployments] = useState<ModelDeployment[]>([])
  const [missionTypes, setMissionTypes] = useState<MissionType[]>([])
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const [reload, setReload] = useState(0)
  const action = useAction(() => {
    setDialog(null)
    setReload((value) => value + 1)
  })

  useEffect(() => {
    let active = true
    void Promise.all([listModels(), listMissionTypes(mode, token)]).then(([catalog, types]) => {
      if (!active) return
      setModels(catalog.models)
      setDeployments(catalog.deployments)
      setMissionTypes(types)
    })
    return () => {
      active = false
    }
  }, [reload, mode, token])

  const modelName = (id: string) => {
    const model = models.find((item) => item.id === id)
    return model ? `${model.modelCode} ${model.versionNo}` : '—'
  }
  const missionName = (id: string) => missionTypes.find((item) => item.id === id)?.name ?? '—'
  const open = (next: Dialog) => {
    action.clear()
    setDialog(next)
  }

  return (
    <>
      <PageIntro
        title="Danh mục model"
        description="Model đã tích hợp và cấu hình dùng model nào cho từng loại nhiệm vụ. Admin cấu hình, Expert rà soát, sau đó mới kích hoạt."
        actions={
          <>
            <Button variant="outline" icon="add" onClick={() => open({ kind: 'model' })}>
              Đăng ký model
            </Button>
            <Button icon="settings_suggest" onClick={() => open({ kind: 'deployment' })}>
              Cấu hình áp dụng
            </Button>
          </>
        }
      />
      <PreviewBanner code="MDL-01, MDL-02">
        Bảng dss_model_versions và dss_model_deployments đã có trong DB nhưng chưa có API. Nút “Giả lập Expert rà soát”
        chỉ có ở bản xem trước để thử được bước kích hoạt.
      </PreviewBanner>
      {(action.error || action.done) && !dialog && (
        <Notice tone={action.error ? 'error' : 'info'}>{action.error || action.done}</Notice>
      )}
      <Tabs
        label="Danh mục model"
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'deployments', label: 'Cấu hình áp dụng', count: deployments.length },
          { value: 'models', label: 'Model đã tích hợp', count: models.length },
        ]}
      />

      {tab === 'models' ? (
        <Panel title="Model đã tích hợp">
          {models.length ? (
            <div className="overflow-x-auto">
              <table className={tableClass}>
                <thead>
                  <tr>
                    {['Model', 'Phiên bản', 'Khóa tích hợp', 'Mô tả', 'Đang dùng ở', 'Đăng ký'].map((label) => (
                      <th key={label} className={thClass}>
                        {label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {models.map((model) => (
                    <tr key={model.id}>
                      <td className={`${tdClass} font-mono font-semibold`}>{model.modelCode}</td>
                      <td className={tdClass}>{model.versionNo}</td>
                      <td className={`${tdClass} font-mono text-xs`}>{model.integrationKey}</td>
                      <td className={`${tdClass} max-w-xs text-on-surface-variant`}>{model.description || '—'}</td>
                      <td className={tdClass}>
                        {
                          deployments.filter(
                            (item) => item.modelVersionId === model.id && deploymentStatus(item) === 'ACTIVE',
                          ).length
                        }{' '}
                        cấu hình
                      </td>
                      <td className={`${tdClass} whitespace-nowrap`}>
                        {model.createdBy}
                        <small className="block text-on-surface-variant">{formatDateTime(model.createdAt)}</small>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState icon="model_training" title="Chưa đăng ký model nào">
              Model khả thi ban đầu đang được xây ở BS-08. Khi có, đăng ký mã, phiên bản và khóa tích hợp ở đây.
            </EmptyState>
          )}
        </Panel>
      ) : (
        <Panel title="Cấu hình áp dụng">
          {deployments.length ? (
            <div className="overflow-x-auto">
              <table className={tableClass}>
                <thead>
                  <tr>
                    {['Model', 'Loại nhiệm vụ', 'UAV Profile', 'Vai trò', 'Đặc trưng đầu vào', 'Trạng thái', ''].map(
                      (label) => (
                        <th key={label} className={thClass}>
                          {label}
                        </th>
                      ),
                    )}
                  </tr>
                </thead>
                <tbody>
                  {deployments.map((deployment) => {
                    const status = deploymentStatus(deployment)
                    return (
                      <tr key={deployment.id}>
                        <td className={`${tdClass} font-mono text-xs font-semibold`}>
                          {modelName(deployment.modelVersionId)}
                        </td>
                        <td className={tdClass}>{missionName(deployment.missionTypeId)}</td>
                        <td className={tdClass}>{deployment.uavProfileName || 'Mọi UAV Profile'}</td>
                        <td className={tdClass}>{usageRoleLabels[deployment.usageRole]}</td>
                        <td className={tdClass}>
                          <div className="flex max-w-xs flex-wrap gap-1">
                            {deployment.features.map((feature) => (
                              <Badge key={feature}>{feature}</Badge>
                            ))}
                          </div>
                        </td>
                        <td className={tdClass}>
                          <Badge tone={statusView[status].tone}>{statusView[status].label}</Badge>
                          {deployment.reviewedBy && (
                            <small className="mt-1 block text-on-surface-variant">
                              Rà soát: {deployment.reviewedBy}
                            </small>
                          )}
                        </td>
                        <td className={tdClass}>
                          <div className="flex justify-end gap-2">
                            {status === 'WAITING_REVIEW' && (
                              <Button
                                variant="secondary"
                                disabled={action.busy}
                                onClick={() =>
                                  action.run(
                                    () => simulateExpertReview(deployment.id),
                                    'Đã giả lập Expert rà soát. Giờ có thể kích hoạt.',
                                  )
                                }
                              >
                                Giả lập Expert rà soát
                              </Button>
                            )}
                            {(status === 'WAITING_REVIEW' || status === 'REVIEWED') && (
                              <Button
                                disabled={action.busy || status !== 'REVIEWED'}
                                title={status === 'WAITING_REVIEW' ? 'Cần Expert rà soát trước' : undefined}
                                onClick={() =>
                                  action.run(
                                    () => activateDeployment(actor, deployment.id),
                                    'Đã kích hoạt. Cấu hình cũ cùng phạm vi (nếu có) đã ngừng áp dụng.',
                                  )
                                }
                              >
                                Kích hoạt
                              </Button>
                            )}
                            {status !== 'RETIRED' && (
                              <Button variant="danger-outline" onClick={() => open({ kind: 'retire', deployment })}>
                                Ngừng
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState icon="settings_suggest" title="Chưa có cấu hình áp dụng">
              Cần có ít nhất một model và một loại nhiệm vụ đang dùng. Mỗi cấu hình gắn model với loại nhiệm vụ (và tuỳ
              chọn một UAV Profile).
            </EmptyState>
          )}
        </Panel>
      )}

      {dialog?.kind === 'model' && (
        <ModelDialog
          busy={action.busy}
          error={action.error}
          onClose={() => setDialog(null)}
          onSubmit={(input) =>
            action.run(
              () => createModelVersion(actor, input),
              `Đã đăng ký ${input.modelCode.trim()} ${input.versionNo.trim()}.`,
            )
          }
        />
      )}
      {dialog?.kind === 'deployment' && (
        <DeploymentDialog
          models={models}
          missionTypes={missionTypes.filter((item) => item.active)}
          busy={action.busy}
          error={action.error}
          onClose={() => setDialog(null)}
          onSubmit={(input) =>
            action.run(() => createDeployment(actor, input), 'Đã lưu cấu hình. Chờ Expert rà soát trước khi kích hoạt.')
          }
        />
      )}
      {dialog?.kind === 'retire' && (
        <RetireDialog
          busy={action.busy}
          error={action.error}
          onClose={() => setDialog(null)}
          onSubmit={(reason) =>
            action.run(() => retireDeployment(actor, dialog.deployment.id, reason), 'Đã ngừng áp dụng cấu hình.')
          }
        />
      )}
    </>
  )
}

interface DialogProps<T> {
  busy: boolean
  error: string
  onClose: () => void
  onSubmit: (value: T) => void
}

function Footer({
  busy,
  onClose,
  onSubmit,
  label,
}: {
  busy: boolean
  onClose: () => void
  onSubmit: () => void
  label: string
}) {
  return (
    <>
      <Button variant="outline" onClick={onClose} disabled={busy}>
        Huỷ
      </Button>
      <Button onClick={onSubmit} disabled={busy}>
        {busy ? 'Đang lưu…' : label}
      </Button>
    </>
  )
}

function ModelDialog({
  busy,
  error,
  onClose,
  onSubmit,
}: DialogProps<Pick<ModelVersion, 'modelCode' | 'versionNo' | 'integrationKey' | 'description'>>) {
  const [form, setForm] = useState({ modelCode: '', versionNo: '', integrationKey: '', description: '' })
  const [problem, setProblem] = useState('')
  const set = (patch: Partial<typeof form>) => setForm((value) => ({ ...value, ...patch }))
  const submit = () => {
    const found = modelVersionProblem(form)
    if (found) return setProblem(found)
    setProblem('')
    onSubmit(form)
  }
  return (
    <Modal
      tone="info"
      title="Đăng ký model"
      description="Mỗi phiên bản model là một bản ghi riêng, không sửa đè lên bản cũ."
      onClose={onClose}
      footer={<Footer busy={busy} onClose={onClose} onSubmit={submit} label="Đăng ký" />}
    >
      {(problem || error) && <Notice tone="error">{problem || error}</Notice>}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className={labelClass}>Mã model</span>
          <input
            className={`${inputClass} font-mono`}
            maxLength={40}
            placeholder="VD: FEASIBILITY_RF"
            value={form.modelCode}
            onChange={(event) => set({ modelCode: event.target.value.toUpperCase() })}
          />
        </label>
        <label className="block">
          <span className={labelClass}>Phiên bản</span>
          <input
            className={inputClass}
            maxLength={20}
            placeholder="VD: 1.0.0"
            value={form.versionNo}
            onChange={(event) => set({ versionNo: event.target.value })}
          />
        </label>
      </div>
      <label className="mt-3 block">
        <span className={labelClass}>Khóa tích hợp</span>
        <input
          className={`${inputClass} font-mono`}
          maxLength={120}
          value={form.integrationKey}
          onChange={(event) => set({ integrationKey: event.target.value })}
        />
        <span className="mt-1 block text-xs text-on-surface-variant">
          Tên BE dùng để gọi đúng model khi chạy đánh giá DSS.
        </span>
      </label>
      <label className="mt-3 block">
        <span className={labelClass}>Mô tả</span>
        <textarea
          className={textareaClass}
          maxLength={500}
          value={form.description}
          onChange={(event) => set({ description: event.target.value })}
        />
      </label>
    </Modal>
  )
}

function DeploymentDialog({
  models,
  missionTypes,
  busy,
  error,
  onClose,
  onSubmit,
}: DialogProps<DeploymentInput> & { models: ModelVersion[]; missionTypes: MissionType[] }) {
  const { profiles } = useFleet()
  const [form, setForm] = useState({
    modelVersionId: '',
    missionTypeId: '',
    uavProfileName: '',
    usageRole: 'FEASIBILITY_SCORE' as UsageRole,
    features: '',
  })
  const set = (patch: Partial<typeof form>) => setForm((value) => ({ ...value, ...patch }))
  const submit = () => onSubmit({ ...form, features: form.features.split(/[\n,]/) })
  return (
    <Modal
      tone="info"
      title="Cấu hình áp dụng model"
      description="Chọn model dùng cho loại nhiệm vụ nào. Cấu hình mới phải được Expert rà soát rồi mới kích hoạt."
      onClose={onClose}
      footer={<Footer busy={busy} onClose={onClose} onSubmit={submit} label="Lưu cấu hình" />}
    >
      {error && <Notice tone="error">{error}</Notice>}
      {(!models.length || !missionTypes.length) && (
        <Notice tone="warning">
          {!models.length ? 'Chưa có model nào. Đăng ký model trước. ' : ''}
          {!missionTypes.length ? 'Chưa có loại nhiệm vụ đang dùng. Thêm ở mục Loại nhiệm vụ.' : ''}
        </Notice>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className={labelClass}>Model</span>
          <select
            className={inputClass}
            value={form.modelVersionId}
            onChange={(event) => set({ modelVersionId: event.target.value })}
          >
            <option value="">Chọn model</option>
            {models.map((model) => (
              <option key={model.id} value={model.id}>
                {model.modelCode} {model.versionNo}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className={labelClass}>Loại nhiệm vụ</span>
          <select
            className={inputClass}
            value={form.missionTypeId}
            onChange={(event) => set({ missionTypeId: event.target.value })}
          >
            <option value="">Chọn loại nhiệm vụ</option>
            {missionTypes.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className={labelClass}>UAV Profile</span>
          <select
            className={inputClass}
            value={form.uavProfileName}
            onChange={(event) => set({ uavProfileName: event.target.value })}
          >
            <option value="">Mọi UAV Profile</option>
            {profiles
              .filter((profile) => profile.status === 'active')
              .map((profile) => (
                <option key={profile.id} value={`${profile.manufacturer} ${profile.model}`}>
                  {profile.manufacturer} {profile.model}
                </option>
              ))}
          </select>
        </label>
        <label className="block">
          <span className={labelClass}>Vai trò của model</span>
          <select
            className={inputClass}
            value={form.usageRole}
            onChange={(event) => set({ usageRole: event.target.value as UsageRole })}
          >
            {(Object.keys(usageRoleLabels) as UsageRole[]).map((role) => (
              <option key={role} value={role}>
                {usageRoleLabels[role]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="mt-3 block">
        <span className={labelClass}>Đặc trưng đầu vào</span>
        <textarea
          className={textareaClass}
          placeholder="Mỗi dòng một đặc trưng, VD: wind_speed"
          value={form.features}
          onChange={(event) => set({ features: event.target.value })}
        />
      </label>
      <div className="mt-3">
        <InfoNote>Mỗi phạm vi (loại nhiệm vụ, UAV Profile, vai trò) chỉ có một cấu hình đang kích hoạt.</InfoNote>
      </div>
    </Modal>
  )
}

function RetireDialog({ busy, error, onClose, onSubmit }: DialogProps<string>) {
  const [reason, setReason] = useState('')
  return (
    <Modal
      title="Ngừng áp dụng cấu hình?"
      description="Đánh giá DSS mới sẽ không dùng cấu hình này nữa. Các đánh giá cũ vẫn giữ căn cứ model đã dùng."
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={busy}>
            Huỷ
          </Button>
          <Button variant="danger" onClick={() => onSubmit(reason)} disabled={busy}>
            Ngừng áp dụng
          </Button>
        </>
      }
    >
      {error && <Notice tone="error">{error}</Notice>}
      <label className="block">
        <span className={labelClass}>Lý do</span>
        <input
          className={inputClass}
          maxLength={300}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
        />
      </label>
    </Modal>
  )
}
