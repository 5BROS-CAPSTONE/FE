import type { ReactNode } from 'react'
import Icon from '@/components/ui/Icon'

export default function EmptyState({ icon, title, children }: { icon: string; title: string; children?: ReactNode }) {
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
