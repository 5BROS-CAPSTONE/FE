import type { CSSProperties, ReactNode } from 'react'
import Icon from '@/components/ui/Icon'
import {
  numberSettings,
  settingLabels,
  settingText,
  type SettingsDraft,
  type SystemSettings,
} from './systemSettingsApi'

export type NumberKey = keyof typeof numberSettings

const roundButton =
  'flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-outline-variant bg-surface-container-lowest text-on-surface transition-colors hover:bg-primary-fixed disabled:cursor-not-allowed disabled:opacity-40'

/** Một con số: kéo thanh trượt hoặc bấm trừ, cộng. Không thể ra ngoài mức cho phép. */
export function SettingSlider({
  name,
  draft,
  saved,
  onChange,
}: {
  name: NumberKey
  draft: SettingsDraft
  saved: SystemSettings
  onChange: (next: Partial<SettingsDraft>) => void
}) {
  const { min, max, unit } = numberSettings[name]
  const value = Number(draft[name])
  const set = (next: number) => onChange({ [name]: String(Math.min(max, Math.max(min, next))) })
  const label = settingLabels[name]
  const changed = value !== saved[name]
  return (
    <div>
      <div className="flex items-end justify-between gap-3">
        <p>
          <span className="text-display tabular-nums text-on-surface">{value}</span>
          <span className="ml-1.5 text-body-lg text-on-surface-variant">{unit}</span>
        </p>
        {changed && (
          <span className="settings-enter mb-2 rounded-full bg-primary-fixed px-2.5 py-1 text-label-sm text-on-primary-fixed">
            Trước: {settingText(name, saved[name])}
          </span>
        )}
      </div>
      <div className="mt-2 flex items-center gap-3">
        <button
          type="button"
          className={roundButton}
          aria-label={`Giảm ${label.toLowerCase()}`}
          disabled={value <= min}
          onClick={() => set(value - 1)}
        >
          <Icon name="remove" size={18} />
        </button>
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
    <section aria-label="Xem trước trang đăng nhập" className="flex flex-col rounded-xl bg-primary p-5 text-on-primary">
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

/** Vẽ số lần gõ sai rồi tới ổ khóa, để thấy ngay luật chặn. */
export function LockSteps({ failures, minutes }: { failures: number; minutes: number }) {
  return (
    <div aria-hidden="true" className="flex flex-wrap items-center gap-1.5">
      {Array.from({ length: failures }, (_, index) => (
        <span
          key={index}
          className="settings-enter flex h-7 w-7 items-center justify-center rounded-full bg-error-container text-error"
        >
          <Icon name="close" size={16} />
        </span>
      ))}
      <Icon name="arrow_forward" size={18} className="mx-1 text-on-surface-variant" />
      <span className="flex h-7 items-center gap-1 rounded-full bg-primary px-3 text-label-sm text-on-primary">
        <Icon name="lock" size={16} />
        {minutes} phút
      </span>
    </div>
  )
}
