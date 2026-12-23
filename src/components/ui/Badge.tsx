import type { ReactNode } from 'react'

const badgeTones = {
  success: 'border-transparent bg-success-container text-on-success-container',
  warning: 'border-transparent bg-warning-container text-on-warning-container',
  danger: 'border-transparent bg-error-container text-on-error-container',
  info: 'border-transparent bg-primary-fixed text-on-primary-fixed',
  outline: 'border-primary bg-surface-container-lowest text-primary',
  muted: 'border-outline-variant bg-surface-container-low text-on-surface-variant',
} as const

export type BadgeTone = keyof typeof badgeTones

/** Nhãn trạng thái dùng chung cho mọi role. `code` là mã trạng thái gốc, hiện nhỏ bên cạnh. */
export function Badge({ tone = 'muted', code, children }: { tone?: BadgeTone; code?: string; children: ReactNode }) {
  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded border px-2 py-0.5 text-xs font-medium ${badgeTones[tone]}`}
    >
      {children}
      {code && <span className="font-mono text-[11px] opacity-75">{code}</span>}
    </span>
  )
}
