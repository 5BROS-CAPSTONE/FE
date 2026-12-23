import { useEffect, useState } from 'react'
import { useAuth } from '@/auth/authContext'
import {
  inputClass,
  labelClass,
  Notice,
  PageIntro,
  Panel,
  tableClass,
  tdClass,
  thClass,
} from '@/features/operations/OperationUi'
import Button from '@/components/ui/Button'
import Modal from '@/components/ui/Modal'
import { Badge } from '@/components/ui/Badge'
import EmptyState from '@/components/ui/EmptyState'
import { PreviewBanner } from './AdminUi'
import { formatDateTime, useAction } from './adminHelpers'
import {
  activateConfigVersion,
  activeConfig,
  createConfigVersion,
  listConfigVersions,
  operatingConfigFields,
  operatingConfigProblem,
  type OperatingConfig,
  type OperatingConfigVersion,
} from './adminPreview'

type Draft = Record<keyof OperatingConfig, string>

const toDraft = (values?: OperatingConfig): Draft =>
  Object.fromEntries(
    operatingConfigFields.map((field) => [field.key, values ? String(values[field.key]) : '']),
  ) as Draft

const fromDraft = (draft: Draft): OperatingConfig =>
  Object.fromEntries(
    operatingConfigFields.map((field) => [field.key, draft[field.key] === '' ? NaN : Number(draft[field.key])]),
  ) as unknown as OperatingConfig

const versionStatus = (version: OperatingConfigVersion) =>
  version.retiredAt ? (
    <Badge>Đã thay thế</Badge>
  ) : version.activatedAt ? (
    <Badge tone="success">Đang áp dụng</Badge>
  ) : (
    <Badge tone="warning">Bản nháp</Badge>
  )

export default function OperatingConfigPage() {
  const { session } = useAuth()
  const actor = session?.user.fullName ?? 'Quản trị viên'
  const [versions, setVersions] = useState<OperatingConfigVersion[]>([])
  const [reload, setReload] = useState(0)
  const [editing, setEditing] = useState(false)
  const [viewing, setViewing] = useState<OperatingConfigVersion | null>(null)
  const action = useAction(() => {
    setEditing(false)
    setReload((value) => value + 1)
  })

  useEffect(() => {
    let active = true
    void listConfigVersions().then((next) => active && setVersions(next))
    return () => {
      active = false
    }
  }, [reload])

  const current = activeConfig(versions)

  return (
    <>
      <PageIntro
        title="Thiết lập vận hành"
        description="Các ngưỡng hệ thống dùng khi kiểm tra dữ liệu đầu vào cho DSS. Mỗi lần đổi tạo một phiên bản mới; chỉ một phiên bản được áp dụng."
        actions={
          <Button icon="edit_note" onClick={() => (action.clear(), setEditing(true))}>
            Tạo phiên bản mới
          </Button>
        }
      />
      <PreviewBanner code="CFG-03">
        Bảng operating_config_versions đã có trong DB nhưng chưa có API /operating-config.
      </PreviewBanner>
      {(action.error || action.done) && !editing && (
        <Notice tone={action.error ? 'error' : 'info'}>{action.error || action.done}</Notice>
      )}

      <Panel
        title="Đang áp dụng"
        aside={current ? `Phiên bản v${current.versionNo} · từ ${formatDateTime(current.activatedAt)}` : undefined}
        className="mb-5"
      >
        {current ? (
          <div className="grid gap-px bg-outline-variant/30 sm:grid-cols-2 xl:grid-cols-3">
            {operatingConfigFields.map((field) => (
              <div key={field.key} className="bg-surface-container-lowest p-5">
                <p className="text-xs text-on-surface-variant">{field.label}</p>
                <p className="mt-1 text-2xl font-bold text-on-surface">
                  {current.values[field.key]}
                  <span className="ml-1 text-sm font-medium text-on-surface-variant">{field.unit}</span>
                </p>
                <p className="mt-1 text-xs text-on-surface-variant">{field.hint}</p>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState icon="settings_alert" title="Chưa có thiết lập nào được áp dụng">
            DSS sẽ báo Chờ dữ liệu (DSS-02) cho đến khi có một phiên bản được kích hoạt. Bấm Tạo phiên bản mới để bắt
            đầu.
          </EmptyState>
        )}
      </Panel>

      <Panel title="Lịch sử phiên bản" aside={`${versions.length} phiên bản`}>
        {versions.length ? (
          <div className="overflow-x-auto">
            <table className={tableClass}>
              <thead>
                <tr>
                  {['Phiên bản', 'Trạng thái', 'Lý do thay đổi', 'Người tạo', 'Tạo lúc', 'Áp dụng lúc', ''].map(
                    (label) => (
                      <th key={label} className={thClass}>
                        {label}
                      </th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody>
                {versions.map((version) => (
                  <tr key={version.id}>
                    <td className={`${tdClass} font-mono font-semibold`}>v{version.versionNo}</td>
                    <td className={tdClass}>{versionStatus(version)}</td>
                    <td className={`${tdClass} max-w-xs`}>{version.note}</td>
                    <td className={tdClass}>{version.createdBy}</td>
                    <td className={`${tdClass} whitespace-nowrap`}>{formatDateTime(version.createdAt)}</td>
                    <td className={`${tdClass} whitespace-nowrap`}>{formatDateTime(version.activatedAt)}</td>
                    <td className={tdClass}>
                      <div className="flex justify-end gap-2">
                        <Button variant="secondary" onClick={() => setViewing(version)}>
                          Xem
                        </Button>
                        {!version.activatedAt && (
                          <Button
                            disabled={action.busy}
                            onClick={() =>
                              action.run(
                                () => activateConfigVersion(actor, version.id),
                                `Đã áp dụng phiên bản v${version.versionNo}.`,
                              )
                            }
                          >
                            Áp dụng
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState icon="history" title="Chưa có phiên bản nào" />
        )}
      </Panel>

      {editing && (
        <ConfigDialog
          base={current?.values ?? versions[0]?.values}
          busy={action.busy}
          error={action.error}
          onClose={() => setEditing(false)}
          onSubmit={(values, note) =>
            action.run(
              () => createConfigVersion(actor, values, note),
              'Đã lưu bản nháp. Bấm Áp dụng ở lịch sử phiên bản để đưa vào dùng.',
            )
          }
        />
      )}
      {viewing && <ViewDialog version={viewing} current={current} onClose={() => setViewing(null)} />}
    </>
  )
}

function ConfigDialog({
  base,
  busy,
  error,
  onClose,
  onSubmit,
}: {
  base?: OperatingConfig
  busy: boolean
  error: string
  onClose: () => void
  onSubmit: (values: OperatingConfig, note: string) => void
}) {
  const [draft, setDraft] = useState(() => toDraft(base))
  const [note, setNote] = useState('')
  const [problem, setProblem] = useState('')

  const submit = () => {
    const values = fromDraft(draft)
    const found = operatingConfigProblem(values) ?? (note.trim() ? null : 'Ghi lý do thay đổi.')
    if (found) return setProblem(found)
    setProblem('')
    onSubmit(values, note)
  }

  return (
    <Modal
      tone="info"
      title="Phiên bản thiết lập mới"
      description="Lưu thành bản nháp; chỉ có hiệu lực khi bạn bấm Áp dụng. Bản đang áp dụng không bị sửa."
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={busy}>
            Huỷ
          </Button>
          <Button onClick={submit} disabled={busy}>
            {busy ? 'Đang lưu…' : 'Lưu bản nháp'}
          </Button>
        </>
      }
    >
      {(problem || error) && <Notice tone="error">{problem || error}</Notice>}
      <div className="grid gap-3 sm:grid-cols-2">
        {operatingConfigFields.map((field) => (
          <label key={field.key} className="block">
            <span className={labelClass}>
              {field.label} ({field.unit})
            </span>
            <input
              className={inputClass}
              type="number"
              min={0}
              step="any"
              value={draft[field.key]}
              onChange={(event) => setDraft((value) => ({ ...value, [field.key]: event.target.value }))}
            />
            <span className="mt-1 block text-xs text-on-surface-variant">{field.hint}</span>
          </label>
        ))}
      </div>
      <label className="mt-4 block">
        <span className={labelClass}>Lý do thay đổi</span>
        <input className={inputClass} maxLength={300} value={note} onChange={(event) => setNote(event.target.value)} />
      </label>
    </Modal>
  )
}

function ViewDialog({
  version,
  current,
  onClose,
}: {
  version: OperatingConfigVersion
  current?: OperatingConfigVersion
  onClose: () => void
}) {
  const compare = current && current.id !== version.id
  return (
    <Modal
      tone="info"
      title={`Phiên bản v${version.versionNo}`}
      description={version.note}
      onClose={onClose}
      footer={
        <Button variant="outline" onClick={onClose}>
          Đóng
        </Button>
      }
    >
      <table className="w-full text-left text-sm">
        <thead>
          <tr>
            <th className={thClass}>Thông số</th>
            <th className={thClass}>v{version.versionNo}</th>
            {compare && <th className={thClass}>Đang áp dụng (v{current.versionNo})</th>}
          </tr>
        </thead>
        <tbody>
          {operatingConfigFields.map((field) => {
            const changed = compare && current.values[field.key] !== version.values[field.key]
            return (
              <tr key={field.key}>
                <td className={tdClass}>{field.label}</td>
                <td className={`${tdClass} ${changed ? 'font-semibold text-primary' : ''}`}>
                  {version.values[field.key]} {field.unit}
                </td>
                {compare && (
                  <td className={tdClass}>
                    {current.values[field.key]} {field.unit}
                  </td>
                )}
              </tr>
            )
          })}
        </tbody>
      </table>
    </Modal>
  )
}
