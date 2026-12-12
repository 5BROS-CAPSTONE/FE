import type { ReactNode } from 'react'
import Icon from '@/components/ui/Icon'

/** Nhãn cho màn chạy bằng dữ liệu tạm, kèm mã chức năng để biết phải nối API nào. */
export function PreviewBanner({ code, children }: { code: string; children?: ReactNode }) {
  return (
    <div
      role="note"
      className="mb-5 flex items-start gap-3 rounded-xl border border-warning-outline bg-warning-container px-4 py-3 text-sm text-on-warning-container"
    >
      <Icon name="construction" size={20} className="mt-0.5 shrink-0" />
      <p>
        <strong>Chưa nối API ({code}).</strong> Màn này đang chạy bằng dữ liệu tạm trong trình duyệt, tải lại trang là
        mất. {children}
      </p>
    </div>
  )
}

const badgeTones = {
  success: 'bg-primary-fixed/40 text-primary',
  warning: 'bg-warning-container text-on-warning-container',
  danger: 'bg-error-container text-error',
  info: 'bg-tertiary-fixed text-tertiary',
  muted: 'bg-surface-container text-on-surface-variant',
} as const

export type BadgeTone = keyof typeof badgeTones

export function Badge({ tone = 'muted', children }: { tone?: BadgeTone; children: ReactNode }) {
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-semibold ${badgeTones[tone]}`}
    >
      {children}
    </span>
  )
}

export function Tabs<T extends string>({
  label,
  tabs,
  value,
  onChange,
}: {
  label: string
  tabs: { value: T; label: string; count?: number }[]
  value: T
  onChange: (value: T) => void
}) {
  return (
    <div role="tablist" aria-label={label} className="mb-5 flex gap-1 border-b border-outline-variant/40">
      {tabs.map((tab) => (
        <button
          key={tab.value}
          type="button"
          role="tab"
          aria-selected={tab.value === value}
          onClick={() => onChange(tab.value)}
          className={`-mb-px border-b-2 px-4 py-2.5 text-sm font-semibold transition-colors ${
            tab.value === value
              ? 'border-primary text-primary'
              : 'border-transparent text-on-surface-variant hover:text-on-surface'
          }`}
        >
          {tab.label}
          {tab.count !== undefined && <span className="ml-2 text-xs opacity-70">{tab.count}</span>}
        </button>
      ))}
    </div>
  )
}

export function EmptyState({ icon, title, children }: { icon: string; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
      <span className="grid h-12 w-12 place-items-center rounded-xl bg-surface-container-low text-on-surface-variant">
        <Icon name={icon} size={26} />
      </span>
      <p className="font-semibold text-on-surface">{title}</p>
      {children && <div className="max-w-md text-sm text-on-surface-variant">{children}</div>}
    </div>
  )
}
