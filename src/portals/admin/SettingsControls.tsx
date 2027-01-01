import type { CSSProperties, ReactNode } from 'react'
import Icon from '@/components/ui/Icon'
import { roundButton } from './settingsStyles'
import {
  numberSettings,
  settingLabels,
  settingText,
  type SettingsDraft,
  type SystemSettings,
} from './systemSettingsApi'

export type NumberKey = keyof typeof numberSettings

/** Một con số: gõ thẳng, kéo thanh trượt hoặc bấm trừ, cộng. Nút và thanh trượt không ra ngoài mức cho phép. */
export function SettingSlider({
  name,
  draft,
  saved,
  error,
  onChange,
}: {
  name: NumberKey
  draft: SettingsDraft
  saved: SystemSettings
  error?: string
  onChange: (next: Partial<SettingsDraft>) => void
}) {
  const { min, max, unit } = numberSettings[name]
  const typed = Number(draft[name])
  const value = Number.isFinite(typed) ? Math.min(max, Math.max(min, typed)) : min
  const set = (next: number) => onChange({ [name]: String(Math.min(max, Math.max(min, next))) })
  const label = settingLabels[name]
  return (
    <div className="settings-number">
      <div>
        <button
          type="button"
          className={roundButton}
          aria-label={`Giảm ${label.toLowerCase()}`}
          disabled={value <= min}
          onClick={() => set(value - 1)}
        >
          <Icon name="remove" size={18} />
        </button>
        <label data-invalid={!!error || undefined}>
          <input
            id={name}
            type="text"
            inputMode="numeric"
            maxLength={3}
            aria-label={`${label}, gõ số`}
            aria-invalid={!!error}
            value={draft[name]}
            onChange={(event) => onChange({ [name]: event.target.value.replace(/\D/g, '') })}
          />
          {unit}
        </label>
        <button
          type="button"
          className={roundButton}
          aria-label={`Tăng ${label.toLowerCase()}`}
          disabled={value >= max}
          onClick={() => set(value + 1)}
        >
          <Icon name="add" size={18} />
        </button>
      </div>
      <input
        type="range"
        className="settings-range"
        style={{ '--fill': `${((value - min) / (max - min)) * 100}%` } as CSSProperties}
        aria-label={label}
        aria-valuetext={`${value} ${unit}`}
        min={min}
        max={max}
        step={1}
        value={value}
        onChange={(event) => set(Number(event.target.value))}
      />
      {error ? (
        <p role="alert" className="text-error">
          {error}
        </p>
      ) : (
        <p>
          <span>
            {min} đến {max} {unit}
          </span>
          {typed !== saved[name] && <strong className="settings-enter">Trước: {settingText(name, saved[name])}</strong>}
        </p>
      )}
    </div>
  )
}

/** Một nhóm cấu hình: tiêu đề rồi các dòng bên trong. */
export function SettingGroup({
  icon,
  title,
  note,
  children,
}: {
  icon: string
  title: string
  note?: string
  children: ReactNode
}) {
  return (
    <section className="settings-group">
      <header>
        <Icon name={icon} />
        <h2>{title}</h2>
        {note && <p>{note}</p>}
      </header>
      {children}
    </section>
  )
}

/** Một dòng: bên trái là tên và câu ví dụ theo giá trị đang chọn, bên phải là chỗ chỉnh. */
export function SettingRow({
  title,
  changed,
  example,
  children,
}: {
  title: string
  changed: boolean
  example: ReactNode
  children: ReactNode
}) {
  return (
    <div className="settings-row" data-changed={changed || undefined}>
      <div>
        <h3>{title}</h3>
        {example && <p>{example}</p>}
      </div>
      {children}
    </div>
  )
}

/** Thẻ của một quy định: tên, thanh trượt, rồi câu ví dụ đổi theo giá trị đang chọn. */
export function SettingCard({
  icon,
  title,
  example,
  children,
}: {
  icon: string
  title: string
  example: ReactNode
  children: ReactNode
}) {
  return (
    <section className="flex flex-col rounded-xl border border-outline-variant bg-surface-container-lowest p-5">
      <div className="mb-4 flex items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-fixed text-on-primary-fixed">
          <Icon name={icon} size={22} />
        </span>
        <h2 className="text-title-md text-on-surface">{title}</h2>
      </div>
      <div className="flex-1">{children}</div>
      <div className="mt-4 flex min-h-16 items-center rounded-lg bg-surface-container-low px-3 py-2 text-body-sm text-on-surface-variant">
        <div className="flex-1">{example}</div>
      </div>
    </section>
  )
}

/** Trang đăng nhập thu nhỏ, đổi ngay theo những gì đang nhập. */
export function LoginPreview({ draft }: { draft: SettingsDraft }) {
  const phone = draft.contactPhone.trim()
  const email = draft.contactEmail.trim()
  return (
    <section
      aria-label="Xem trước trang đăng nhập"
      className="settings-preview flex flex-col rounded-xl bg-primary p-5 text-on-primary"
    >
      <p className="mb-4 flex items-center gap-2 text-label-lg">
        <Icon name="visibility" size={18} />
        Người dùng sẽ thấy
      </p>
      <div className="flex flex-1 flex-col justify-center rounded-xl bg-surface-container-lowest p-5 text-on-surface">
        <p className="break-words text-title-lg">{draft.organizationName.trim() || 'Tên đơn vị'}</p>
        <p className="mb-4 text-body-sm text-on-surface-variant">Đăng nhập để tiếp tục</p>
        {draft.maintenanceEnabled && (
          <p className="settings-enter mb-3 flex items-start gap-2 rounded-lg border border-warning-outline bg-warning-container px-3 py-2 text-body-sm text-on-warning-container">
            <Icon name="warning" size={18} />
            <span className="min-w-0 break-words">{draft.maintenanceMessage.trim() || 'Nội dung thông báo…'}</span>
          </p>
        )}
        <div aria-hidden="true" className="grid gap-2">
          <span className="rounded-lg border border-outline-variant px-3 py-2 text-body-sm text-outline">Email</span>
          <span className="rounded-lg border border-outline-variant px-3 py-2 text-body-sm text-outline">Mật khẩu</span>
          <span className="rounded-lg bg-primary px-3 py-2 text-center text-label-lg text-on-primary">Đăng nhập</span>
        </div>
        <p className="mt-3 break-words text-center text-label-sm text-on-surface-variant">
          {phone || email ? `Liên hệ: ${[phone, email].filter(Boolean).join(' · ')}` : 'Chưa có thông tin liên hệ'}
        </p>
      </div>
    </section>
  )
}
