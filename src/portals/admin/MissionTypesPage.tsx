import { useEffect, useState, type ReactNode } from 'react'
import { useAuth } from '@/auth/authContext'
import { inputClass, labelClass, Notice, PageIntro, Panel, textareaClass } from '@/features/operations/OperationUi'
import Button from '@/components/ui/Button'
import Icon from '@/components/ui/Icon'
import Modal, { InfoNote } from '@/components/ui/Modal'
import { Badge } from '@/components/ui/Badge'
import EmptyState from '@/components/ui/EmptyState'
import Tabs from '@/components/ui/Tabs'
import { PreviewBanner } from './AdminUi'
import { useAction } from './adminHelpers'
import {
  createMissionType,
  departureModeLabels,
  listMissionTypes,
  missionTypeProblem,
  requiredFieldOptions,
  setMissionTypeActive,
  updateMissionType,
  type DepartureMode,
  type MissionType,
  type MissionTypeInput,
} from './adminPreview'

type Filter = 'active' | 'inactive' | 'all'
type Dialog = { kind: 'create' } | { kind: 'edit' | 'toggle'; item: MissionType }

const blank: MissionTypeInput = {
  code: '',
  name: '',
  description: '',
  requiredFields: ['field'],
  departureModes: ['ON_SITE'],
  defaultDepartureMode: 'ON_SITE',
  operatingParameters: [],
}

export default function MissionTypesPage() {
  const { session } = useAuth()
  const actor = session?.user.fullName ?? 'Quản trị viên'
  const [items, setItems] = useState<MissionType[]>([])
  const [filter, setFilter] = useState<Filter>('active')
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const [reload, setReload] = useState(0)
  const action = useAction(() => {
    setDialog(null)
    setReload((value) => value + 1)
  })

  useEffect(() => {
    let active = true
    void listMissionTypes().then((next) => active && setItems(next))
    return () => {
      active = false
    }
  }, [reload])

  const shown = items.filter((item) => filter === 'all' || item.active === (filter === 'active'))
  const label = (key: string) => requiredFieldOptions.find((option) => option.key === key)?.label ?? key

  return (
    <>
      <PageIntro
        title="Loại nhiệm vụ"
        description="Khai báo loại nhiệm vụ khách được đặt: thông tin bắt buộc trên phiếu, chế độ xuất phát và tham số tác nghiệp."
        actions={
          <Button icon="add" onClick={() => (action.clear(), setDialog({ kind: 'create' }))}>
            Thêm loại nhiệm vụ
          </Button>
        }
      />
      <PreviewBanner code="CFG-01">Bảng mission_types đã có trong DB nhưng chưa có API /mission-types.</PreviewBanner>
      {(action.error || action.done) && !dialog && (
        <Notice tone={action.error ? 'error' : 'info'}>{action.error || action.done}</Notice>
      )}
      <Tabs
        label="Lọc loại nhiệm vụ"
        value={filter}
        onChange={setFilter}
        tabs={[
          { value: 'active', label: 'Đang dùng', count: items.filter((item) => item.active).length },
          { value: 'inactive', label: 'Ngưng sử dụng', count: items.filter((item) => !item.active).length },
          { value: 'all', label: 'Tất cả', count: items.length },
        ]}
      />
      {shown.length ? (
        <div className="grid gap-5 lg:grid-cols-2">
          {shown.map((item) => (
            <Panel
              key={item.id}
              title={item.name}
              aside={
                <span className="flex items-center gap-2">
                  <span className="font-mono">{item.code}</span>
                  <Badge tone={item.active ? 'success' : 'danger'}>{item.active ? 'Đang dùng' : 'Ngưng sử dụng'}</Badge>
                </span>
              }
            >
              <div className="space-y-4 p-5 text-sm">
                {item.description && <p className="text-on-surface-variant">{item.description}</p>}
                <Section title="Chế độ xuất phát">
                  {item.departureModes.map((mode) => (
                    <Badge key={mode} tone={mode === item.defaultDepartureMode ? 'success' : 'muted'}>
                      {departureModeLabels[mode]}
                      {mode === item.defaultDepartureMode ? ' · mặc định' : ''}
                    </Badge>
                  ))}
                </Section>
                <Section title="Khách phải khai trên phiếu">
                  {item.requiredFields.map((key) => (
                    <Badge key={key}>{label(key)}</Badge>
                  ))}
                </Section>
                <Section title="Tham số tác nghiệp">
                  {item.operatingParameters.length ? (
                    item.operatingParameters.map((parameter) => (
                      <Badge key={parameter.key} tone="info">
                        {parameter.label}: {parameter.value}
                        {parameter.unit ? ` ${parameter.unit}` : ''}
                      </Badge>
                    ))
                  ) : (
                    <span className="text-on-surface-variant">Chưa khai báo</span>
                  )}
                </Section>
                <Section title="Năng lực drone yêu cầu (Expert thiết lập)">
                  {item.capabilities.length ? (
                    item.capabilities.map((capability) => <Badge key={capability}>{capability}</Badge>)
                  ) : (
                    <span className="text-on-surface-variant">Expert chưa thiết lập (CFG-02)</span>
                  )}
                </Section>
                <div className="flex flex-wrap gap-2 border-t border-outline-variant/30 pt-4">
                  <Button
                    variant="outline"
                    icon="edit"
                    onClick={() => (action.clear(), setDialog({ kind: 'edit', item }))}
                  >
                    Sửa
                  </Button>
                  <Button
                    variant={item.active ? 'danger-outline' : 'outline'}
                    icon={item.active ? 'block' : 'restart_alt'}
                    onClick={() => (action.clear(), setDialog({ kind: 'toggle', item }))}
                  >
                    {item.active ? 'Ngưng sử dụng' : 'Dùng lại'}
                  </Button>
                </div>
              </div>
            </Panel>
          ))}
        </div>
      ) : (
        <Panel title="Danh sách">
          <EmptyState icon="category" title="Chưa có loại nhiệm vụ nào ở mục này">
            Loại nhiệm vụ cần có trước khi Manager định nghĩa ticket (MIS-02) và lập kế hoạch (PLN-07).
          </EmptyState>
        </Panel>
      )}
      {(dialog?.kind === 'create' || dialog?.kind === 'edit') && (
        <MissionTypeDialog
          item={dialog.kind === 'edit' ? dialog.item : undefined}
          busy={action.busy}
          error={action.error}
          onClose={() => setDialog(null)}
          onSubmit={(input, reason) =>
            dialog.kind === 'edit'
              ? action.run(() => updateMissionType(actor, dialog.item.id, input, reason), `Đã lưu ${input.name}.`)
              : action.run(() => createMissionType(actor, input), `Đã thêm loại nhiệm vụ ${input.name}.`)
          }
        />
      )}
      {dialog?.kind === 'toggle' && (
        <ToggleDialog
          item={dialog.item}
          busy={action.busy}
          error={action.error}
          onClose={() => setDialog(null)}
          onSubmit={(reason) =>
            action.run(
              () => setMissionTypeActive(actor, dialog.item.id, !dialog.item.active, reason),
              dialog.item.active ? `Đã ngưng sử dụng ${dialog.item.name}.` : `Đã dùng lại ${dialog.item.name}.`,
            )
          }
        />
      )}
    </>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <p className="mb-1.5 text-xs font-semibold text-on-surface-variant">{title}</p>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </div>
  )
}

function MissionTypeDialog({
  item,
  busy,
  error,
  onClose,
  onSubmit,
}: {
  item?: MissionType
  busy: boolean
  error: string
  onClose: () => void
  onSubmit: (input: MissionTypeInput, reason: string) => void
}) {
  const [form, setForm] = useState<MissionTypeInput>(() => (item ? structuredClone(item) : structuredClone(blank)))
  const [reason, setReason] = useState('')
  const [problem, setProblem] = useState('')
  const set = (patch: Partial<MissionTypeInput>) => setForm((value) => ({ ...value, ...patch }))

  const toggleMode = (mode: DepartureMode, checked: boolean) => {
    const modes = checked ? [...form.departureModes, mode] : form.departureModes.filter((value) => value !== mode)
    set({
      departureModes: modes,
      defaultDepartureMode: modes.includes(form.defaultDepartureMode) ? form.defaultDepartureMode : (modes[0] ?? mode),
    })
  }

  const submit = () => {
    const found = missionTypeProblem(form, item?.id)
    if (found) return setProblem(found)
    setProblem('')
    onSubmit(form, reason)
  }

  return (
    <Modal
      tone="info"
      title={item ? `Sửa ${item.name}` : 'Thêm loại nhiệm vụ'}
      description={item ? 'Mã không đổi được vì phiếu và ticket đã tham chiếu.' : undefined}
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={busy}>
            Huỷ
          </Button>
          <Button onClick={submit} disabled={busy}>
            {busy ? 'Đang lưu…' : item ? 'Lưu thay đổi' : 'Thêm'}
          </Button>
        </>
      }
    >
      {(problem || error) && <Notice tone="error">{problem || error}</Notice>}
      <div className="grid gap-3 sm:grid-cols-[1fr_2fr]">
        <label className="block">
          <span className={labelClass}>Mã</span>
          <input
            className={`${inputClass} font-mono`}
            maxLength={40}
            disabled={!!item}
            placeholder="VD: PHUN_THUOC"
            value={form.code}
            onChange={(event) => set({ code: event.target.value.toUpperCase() })}
          />
        </label>
        <label className="block">
          <span className={labelClass}>Tên loại nhiệm vụ</span>
          <input
            className={inputClass}
            maxLength={120}
            value={form.name}
            onChange={(event) => set({ name: event.target.value })}
          />
        </label>
      </div>
      <label className="mt-3 block">
        <span className={labelClass}>Mô tả</span>
        <textarea
          className={textareaClass}
          maxLength={500}
          value={form.description}
          onChange={(event) => set({ description: event.target.value })}
        />
      </label>

      <fieldset className="mt-4">
        <legend className={labelClass}>Chế độ xuất phát</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {(Object.keys(departureModeLabels) as DepartureMode[]).map((mode) => (
            <div key={mode} className="rounded-lg border border-outline-variant/50 p-3 text-sm">
              <label className="flex items-center gap-2 font-semibold">
                <input
                  type="checkbox"
                  checked={form.departureModes.includes(mode)}
                  onChange={(event) => toggleMode(mode, event.target.checked)}
                />
                {departureModeLabels[mode]}
              </label>
              <label className="mt-1.5 flex items-center gap-2 text-xs text-on-surface-variant">
                <input
                  type="radio"
                  name="che-do-mac-dinh"
                  aria-label={`Mặc định: ${departureModeLabels[mode]}`}
                  disabled={!form.departureModes.includes(mode)}
                  checked={form.defaultDepartureMode === mode}
                  onChange={() => set({ defaultDepartureMode: mode })}
                />
                Mặc định
              </label>
            </div>
          ))}
        </div>
      </fieldset>

      <fieldset className="mt-4">
        <legend className={labelClass}>Khách phải khai trên phiếu</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {requiredFieldOptions.map((option) => (
            <label key={option.key} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                disabled={option.key === 'field'}
                checked={form.requiredFields.includes(option.key)}
                onChange={(event) =>
                  set({
                    requiredFields: event.target.checked
                      ? [...form.requiredFields, option.key]
                      : form.requiredFields.filter((key) => key !== option.key),
                  })
                }
              />
              {option.label}
              {option.key === 'field' && <span className="text-xs text-on-surface-variant">(luôn bắt buộc)</span>}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="mt-4">
        <legend className={labelClass}>Tham số tác nghiệp</legend>
        <div className="space-y-2">
          {form.operatingParameters.map((parameter, index) => {
            const change = (patch: Partial<typeof parameter>) =>
              set({
                operatingParameters: form.operatingParameters.map((value, i) =>
                  i === index ? { ...value, ...patch } : value,
                ),
              })
            return (
              <div key={index} className="grid grid-cols-[2fr_1fr_1fr_auto] gap-2">
                <input
                  aria-label={`Tên tham số ${index + 1}`}
                  className={inputClass}
                  placeholder="Tên, VD: Độ cao bay"
                  maxLength={80}
                  value={parameter.label}
                  onChange={(event) => change({ label: event.target.value })}
                />
                <input
                  aria-label={`Giá trị tham số ${index + 1}`}
                  className={inputClass}
                  type="number"
                  step="any"
                  value={Number.isFinite(parameter.value) ? parameter.value : ''}
                  onChange={(event) => change({ value: event.target.value === '' ? NaN : Number(event.target.value) })}
                />
                <input
                  aria-label={`Đơn vị tham số ${index + 1}`}
                  className={inputClass}
                  placeholder="Đơn vị"
                  maxLength={20}
                  value={parameter.unit}
                  onChange={(event) => change({ unit: event.target.value })}
                />
                <button
                  type="button"
                  aria-label={`Xoá tham số ${index + 1}`}
                  className="rounded-lg px-2 text-on-surface-variant hover:bg-error-container/40 hover:text-error"
                  onClick={() => set({ operatingParameters: form.operatingParameters.filter((_, i) => i !== index) })}
                >
                  <Icon name="delete" size={18} />
                </button>
              </div>
            )
          })}
          <Button
            variant="secondary"
            icon="add"
            onClick={() =>
              set({ operatingParameters: [...form.operatingParameters, { key: '', label: '', unit: '', value: NaN }] })
            }
          >
            Thêm tham số
          </Button>
        </div>
      </fieldset>

      {item && (
        <label className="mt-4 block">
          <span className={labelClass}>Lý do sửa (ghi vào nhật ký)</span>
          <input
            className={inputClass}
            maxLength={300}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
        </label>
      )}
      <div className="mt-4">
        <InfoNote>Năng lực drone yêu cầu do Expert thiết lập riêng (CFG-02), không sửa ở đây.</InfoNote>
      </div>
    </Modal>
  )
}

function ToggleDialog({
  item,
  busy,
  error,
  onClose,
  onSubmit,
}: {
  item: MissionType
  busy: boolean
  error: string
  onClose: () => void
  onSubmit: (reason: string) => void
}) {
  const [reason, setReason] = useState('')
  return (
    <Modal
      tone={item.active ? 'warning' : 'info'}
      title={item.active ? `Ngưng sử dụng ${item.name}?` : `Dùng lại ${item.name}?`}
      description={
        item.active
          ? 'Khách không chọn được loại này cho phiếu mới. Phiếu và ticket cũ vẫn giữ nguyên, không xoá dữ liệu.'
          : 'Khách lại chọn được loại nhiệm vụ này khi tạo phiếu.'
      }
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={busy}>
            Huỷ
          </Button>
          <Button variant={item.active ? 'danger' : 'primary'} disabled={busy} onClick={() => onSubmit(reason)}>
            {item.active ? 'Ngưng sử dụng' : 'Dùng lại'}
          </Button>
        </>
      }
    >
      {error && <Notice tone="error">{error}</Notice>}
      <label className="block">
        <span className={labelClass}>Lý do{item.active ? '' : ' (không bắt buộc)'}</span>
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
