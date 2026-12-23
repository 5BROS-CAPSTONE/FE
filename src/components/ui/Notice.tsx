import type { ReactNode } from 'react'
import Icon from '@/components/ui/Icon'

const tones = {
  info: { box: 'border-outline-variant bg-surface-container-low text-on-surface', icon: 'info' },
  success: { box: 'border-success bg-success-container text-on-success-container', icon: 'check_circle' },
  warning: { box: 'border-warning-outline bg-warning-container text-on-warning-container', icon: 'warning' },
  error: { box: 'border-error bg-error-container text-on-error-container', icon: 'error' },
} as const

interface NoticeProps {
  tone?: keyof typeof tones
  title?: string
  /** Đọc ngay cho trình đọc màn hình, dùng cho lỗi vừa xuất hiện. */
  alert?: boolean
  className?: string
  children: ReactNode
}

export default function Notice({ tone = 'info', title, alert, className = 'mb-5', children }: NoticeProps) {
  return (
    <div
      role={alert ? 'alert' : undefined}
      className={`flex items-start gap-2 rounded-lg border px-3 py-2.5 text-body-sm ${tones[tone].box} ${className}`}
    >
      <Icon name={tones[tone].icon} size={18} className="mt-px" />
      <div className="min-w-0 flex-1 break-words">
        {title && <strong className="font-semibold">{title}: </strong>}
        {children}
      </div>
    </div>
  )
}
