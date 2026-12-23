import { useState } from 'react'
import Button from '@/components/ui/Button'
import { Field } from '@/components/ui/FormFields'
import Icon from '@/components/ui/Icon'
import { inputClass } from '@/components/ui/inputClass'
import Modal from '@/components/ui/Modal'
import { capabilities as knownCapabilities } from '@/features/fleet/labels'
import {
  departureModeLabels,
  missionTypeProblem,
  requiredFieldOptions,
  type DepartureMode,
  type MissionType,
  type MissionTypeInput,
  type OperatingParameter,
} from './adminPreview'
import { alwaysRequired, capabilityLabel, codeFromName, requiredFieldLabel } from './missionTypeText'

interface DialogProps {
  busy: boolean
  error: string
  onClose: () => void
}

const modes = Object.keys(departureModeLabels) as DepartureMode[]
const blank: MissionTypeInput = {
  code: '',
  name: '',
  description: '',
  requiredFields: [],
  departureModes: ['ON_SITE'],
  defaultDepartureMode: 'ON_SITE',
  operatingParameters: [],
}

/** Ô bấm chọn: bấm là bật, bấm lần nữa là tắt. */
function Chip({
  label,
  checked,
  locked,
  onToggle,
}: {
  label: string
  checked: boolean
  locked?: boolean
  onToggle?: () => void
}) {
  return (
    <label
      className={`inline-flex min-h-10 items-center gap-1.5 rounded-full border px-3 text-body-md transition-colors focus-within:ring-2 focus-within:ring-primary ${
        checked
          ? 'border-primary bg-primary-fixed text-on-primary-fixed'
          : 'border-outline-variant bg-surface-container-lowest text-on-surface-variant hover:border-primary'
      } ${locked ? 'cursor-not-allowed opacity-70' : 'cursor-pointer'}`}
    >
      <input type="checkbox" className="sr-only" checked={checked} disabled={locked} onChange={onToggle} />
      <Icon name={locked ? 'lock' : checked ? 'check' : 'add'} size={18} />
      {label}
    </label>
  )
}

const toggled = <T,>(list: T[], value: T) =>
  list.includes(value) ? list.filter((item) => item !== value) : [...list, value]

function ReasonField({ value, error, onChange }: { value: string; error?: string; onChange: (value: string) => void }) {
  return (
    <Field label="Lý do" htmlFor="mission-type-reason" required error={error} hint="Được ghi vào nhật ký.">
      <input
        id="mission-type-reason"
        className={inputClass(error)}
        maxLength={300}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </Field>
  )
}

/** Lỗi nằm cạnh nút lưu để đang cuộn ở đâu cũng thấy. */
function Footer({
  busy,
  error,
  label,
  danger,
  onClose,
  onSubmit,
}: {
  busy: boolean
  error: string
  label: string
  danger?: boolean
  onClose: () => void
  onSubmit: () => void
}) {
  return (
    <>
      {error && (
        <p role="alert" className="flex w-full items-start gap-2 text-body-md text-error">
          <Icon name="error" size={18} className="mt-0.5 shrink-0" />
          {error}
        </p>
      )}
      <Button variant="outline" onClick={onClose} disabled={busy}>
        Hủy
      </Button>
      <Button variant={danger ? 'danger' : 'primary'} onClick={onSubmit} disabled={busy}>
        {busy ? 'Đang lưu…' : label}
      </Button>
    </>
  )
}

/** Chưa gõ thì để trống, không hiện NaN. */
const numberText = (value: number) => (Number.isFinite(value) ? value : '')

export function MissionTypeDialog({
  item,
  busy,
  error,
  onClose,
  onSubmit,
}: DialogProps & { item?: MissionType; onSubmit: (input: MissionTypeInput, reason: string) => void }) {
  const [form, setForm] = useState<MissionTypeInput>(() => structuredClone(item ?? blank))
  const [ownCode, setOwnCode] = useState(false)
  const [reason, setReason] = useState('')
  const [problem, setProblem] = useState('')
  const [reasonError, setReasonError] = useState('')
  const set = (patch: Partial<MissionTypeInput>) => {
    setProblem('')
    setForm((value) => ({ ...value, ...patch }))
  }
  const setParameter = (index: number, patch: Partial<OperatingParameter>) =>
    set({
      operatingParameters: form.operatingParameters.map((value, i) => (i === index ? { ...value, ...patch } : value)),
    })
  const toggleMode = (mode: DepartureMode) => {
    const next = toggled(form.departureModes, mode)
    set({
      departureModes: next,
      defaultDepartureMode: next.includes(form.defaultDepartureMode) ? form.defaultDepartureMode : (next[0] ?? mode),
    })
  }
  const submit = () => {
    const found = missionTypeProblem(form) ?? ''
    const missingReason = item && !reason.trim() ? 'Nhập lý do sửa.' : ''
    setProblem(found)
    setReasonError(missingReason)
    if (!found && !missingReason) onSubmit(form, reason)
  }

  return (
    <Modal
      tone="info"
      title={item ? `Sửa ${item.name}` : 'Thêm loại nhiệm vụ'}
      onClose={onClose}
      footer={
        <Footer
          busy={busy}
          error={problem || error}
          label={item ? 'Lưu thay đổi' : 'Thêm'}
          onClose={onClose}
          onSubmit={submit}
        />
      }
    >
      <Field label="Tên loại nhiệm vụ" htmlFor="mission-type-name" required>
        <input
          id="mission-type-name"
          className={inputClass()}
          maxLength={120}
          placeholder="Ví dụ: Phun thuốc"
          value={form.name}
          onChange={(event) => {
            const name = event.target.value
            set(item || ownCode ? { name } : { name, code: codeFromName(name) })
          }}
        />
      </Field>
      <Field
        label="Mã"
        htmlFor="mission-type-code"
        required
        hint={item ? 'Mã không đổi được vì các phiếu đã dùng.' : 'Tự đặt theo tên. Tạo xong không đổi được.'}
      >
        <input
          id="mission-type-code"
          className={`${inputClass()} font-mono`}
          maxLength={40}
          disabled={!!item}
          value={form.code}
          onChange={(event) => {
            setOwnCode(true)
            set({ code: event.target.value.toUpperCase() })
          }}
        />
      </Field>
      <Field label="Mô tả" htmlFor="mission-type-description">
        <input
          id="mission-type-description"
          className={inputClass()}
          maxLength={500}
          value={form.description}
          onChange={(event) => set({ description: event.target.value })}
        />
      </Field>

      <fieldset>
        <legend className="mb-2 text-label-lg text-on-surface">Khách phải khai gì? Bấm để chọn</legend>
        <div className="flex flex-wrap gap-2">
          {alwaysRequired.map((label) => (
            <Chip key={label} label={label} checked locked />
          ))}
          {requiredFieldOptions.map(({ key, label }) => (
            <Chip
              key={key}
              label={label}
              checked={form.requiredFields.includes(key)}
              onToggle={() => set({ requiredFields: toggled(form.requiredFields, key) })}
            />
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-2 text-label-lg text-on-surface">Drone xuất phát từ đâu?</legend>
        <div className="flex flex-wrap gap-2">
          {modes.map((mode) => (
            <Chip
              key={mode}
              label={departureModeLabels[mode]}
              checked={form.departureModes.includes(mode)}
              onToggle={() => toggleMode(mode)}
            />
          ))}
        </div>
        {form.departureModes.length > 1 && (
          <div className="settings-enter mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-body-md">
            <span className="text-on-surface-variant">Chọn sẵn:</span>
            {modes.map((mode) => (
              <label key={mode} className="flex items-center gap-2">
                <input
                  type="radio"
                  name="default-departure-mode"
                  aria-label={`Mặc định: ${departureModeLabels[mode]}`}
                  checked={form.defaultDepartureMode === mode}
                  onChange={() => set({ defaultDepartureMode: mode })}
                />
                {departureModeLabels[mode]}
              </label>
            ))}
          </div>
        )}
      </fieldset>

      <fieldset>
        <legend className="mb-2 text-label-lg text-on-surface">Thông số bay (không bắt buộc)</legend>
        <div className="grid gap-2">
          {form.operatingParameters.map((parameter, index) => (
            <div key={index} className="settings-enter flex flex-wrap items-center gap-2 sm:flex-nowrap">
              <div className="w-full sm:flex-1">
                <input
                  aria-label={`Tên thông số ${index + 1}`}
                  className={inputClass()}
                  placeholder="Tên"
                  maxLength={80}
                  value={parameter.label}
                  onChange={(event) => setParameter(index, { label: event.target.value })}
                />
              </div>
              <div className="min-w-0 flex-1 sm:max-w-24">
                <input
                  aria-label={`Giá trị thông số ${index + 1}`}
                  className={inputClass()}
                  type="number"
                  step="any"
                  placeholder="Số"
                  value={numberText(parameter.value)}
                  onChange={(event) =>
                    setParameter(index, { value: event.target.value === '' ? NaN : Number(event.target.value) })
                  }
                />
              </div>
              <div className="min-w-0 flex-1 sm:max-w-24">
                <input
                  aria-label={`Đơn vị thông số ${index + 1}`}
                  className={inputClass()}
                  placeholder="Đơn vị"
                  maxLength={20}
                  value={parameter.unit}
                  onChange={(event) => setParameter(index, { unit: event.target.value })}
                />
              </div>
              <button
                type="button"
                aria-label={`Xóa thông số ${index + 1}`}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-on-surface-variant hover:bg-error-container hover:text-error"
                onClick={() => set({ operatingParameters: form.operatingParameters.filter((_, i) => i !== index) })}
              >
                <Icon name="delete" size={20} />
              </button>
            </div>
          ))}
          {form.operatingParameters.length < 20 && (
            <div>
              <Button
                variant="outline"
                icon="add"
                onClick={() =>
                  set({
                    operatingParameters: [...form.operatingParameters, { key: '', label: '', unit: '', value: NaN }],
                  })
                }
              >
                Thêm thông số
              </Button>
            </div>
          )}
        </div>
      </fieldset>

      <section aria-label="Xem trước phiếu của khách" className="rounded-xl bg-primary p-4 text-on-primary">
        <p className="mb-3 flex items-center gap-2 text-label-lg">
          <Icon name="visibility" size={18} />
          Khách đặt nhiệm vụ này sẽ phải điền
        </p>
        <div className="rounded-lg bg-surface-container-lowest p-4 text-on-surface">
          <p className="mb-3 break-words text-title-md">{form.name.trim() || 'Tên loại nhiệm vụ'}</p>
          <ul className="grid grid-cols-2 gap-2">
            {[...alwaysRequired, ...form.requiredFields.map(requiredFieldLabel)].map((label) => (
              <li
                key={label}
                className="settings-enter rounded-lg border border-outline-variant px-3 py-2 text-body-sm text-on-surface-variant"
              >
                {label} <span className="font-bold text-error">*</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {item && (
        <ReasonField
          value={reason}
          error={reasonError}
          onChange={(value) => {
            setReason(value)
            setReasonError('')
          }}
        />
      )}
    </Modal>
  )
}

export function ToggleDialog({
  item,
  busy,
  error,
  onClose,
  onSubmit,
}: DialogProps & { item: MissionType; onSubmit: (reason: string) => void }) {
  const [reason, setReason] = useState('')
  const [reasonError, setReasonError] = useState('')
  const submit = () => {
    if (reason.trim()) onSubmit(reason)
    else setReasonError(item.active ? 'Nhập lý do ngưng sử dụng.' : 'Nhập lý do dùng lại.')
  }
  return (
    <Modal
      tone={item.active ? 'warning' : 'info'}
      title={item.active ? `Ngưng sử dụng ${item.name}?` : `Dùng lại ${item.name}?`}
      description={
        item.active
          ? 'Loại này sẽ không chọn được cho phiếu mới. Phiếu cũ giữ nguyên, không xóa dữ liệu.'
          : 'Loại này lại chọn được khi tạo phiếu.'
      }
      onClose={onClose}
      footer={
        <Footer
          busy={busy}
          error={error}
          danger={item.active}
          label={item.active ? 'Ngưng sử dụng' : 'Dùng lại'}
          onClose={onClose}
          onSubmit={submit}
        />
      }
    >
      <ReasonField
        value={reason}
        error={reasonError}
        onChange={(value) => {
          setReason(value)
          setReasonError('')
        }}
      />
    </Modal>
  )
}

export function CapabilitiesDialog({
  item,
  busy,
  error,
  onClose,
  onSubmit,
}: DialogProps & { item: MissionType; onSubmit: (capabilities: string[], reason: string) => void }) {
  const [chosen, setChosen] = useState(item.capabilities)
  const [reason, setReason] = useState('')
  const [reasonError, setReasonError] = useState('')
  // Mã lạ đã lưu từ trước vẫn hiện để không bị mất khi lưu.
  const options = [...new Set<string>([...knownCapabilities, ...item.capabilities])]
  const submit = () => {
    if (reason.trim()) onSubmit(chosen, reason)
    else setReasonError('Nhập lý do chọn.')
  }
  return (
    <Modal
      tone="info"
      title={`${item.name}: drone cần làm được gì?`}
      onClose={onClose}
      footer={<Footer busy={busy} error={error} label="Lưu" onClose={onClose} onSubmit={submit} />}
    >
      <fieldset>
        <legend className="mb-2 text-label-lg text-on-surface">Bấm để chọn</legend>
        <div className="flex flex-wrap gap-2">
          {options.map((code) => (
            <Chip
              key={code}
              label={capabilityLabel(code)}
              checked={chosen.includes(code)}
              onToggle={() => setChosen(toggled(chosen, code))}
            />
          ))}
        </div>
      </fieldset>
      <p role="status" className="rounded-lg bg-surface-container-low px-3 py-2.5 text-body-md text-on-surface-variant">
        {chosen.length ? (
          <>
            Drone nhận <strong>{item.name}</strong> phải làm được:{' '}
            <strong>{chosen.map(capabilityLabel).join(' và ')}</strong>.
          </>
        ) : (
          <>
            Chưa yêu cầu gì, drone nào cũng nhận được <strong>{item.name}</strong>.
          </>
        )}
      </p>
      <ReasonField
        value={reason}
        error={reasonError}
        onChange={(value) => {
          setReason(value)
          setReasonError('')
        }}
      />
    </Modal>
  )
}
