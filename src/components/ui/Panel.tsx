import type { ReactNode } from 'react'
import Icon from '@/components/ui/Icon'

interface PanelProps {
  title: string
  icon?: string
  aside?: ReactNode
  children: ReactNode
  className?: string
}

/** Thẻ nội dung có tiêu đề, dùng chung cho mọi role. */
export default function Panel({ title, icon, aside, children, className = '' }: PanelProps) {
  return (
    <section className={`operation-panel overflow-hidden bg-surface-container-lowest ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3">
        <h2 className="flex items-center gap-2 text-on-surface">
          {icon && <Icon name={icon} className="text-primary" />}
          {title}
        </h2>
        {aside && <div className="text-xs text-on-surface-variant">{aside}</div>}
      </div>
      {children}
    </section>
  )
}
