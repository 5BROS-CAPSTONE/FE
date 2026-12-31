import type { ReactNode } from 'react'
import PageHeading, { type PageHeadingProps } from '@/components/ui/PageHeading'

export function PageIntro({
  title,
  description,
  actions,
  scene,
}: {
  title: string
  description?: string
  actions?: ReactNode
  scene?: PageHeadingProps['scene']
}) {
  return <PageHeading title={title} subtitle={description} actions={actions} scene={scene} />
}

export const inputClass =
  'ui-input min-h-11 w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2 text-sm text-on-surface outline-none disabled:bg-surface-container-low'
export const textareaClass = `${inputClass} min-h-24 resize-y`
export const labelClass = 'mb-1.5 block text-sm font-semibold text-on-surface'
export const tableClass = 'w-full min-w-[750px] text-left text-sm'
export const thClass = 'px-4 py-2.5 text-xs font-semibold'
export const tdClass = 'border-t border-outline-variant/30 px-4 py-3 align-top'

export { default as Notice } from '@/components/ui/Notice'
export { default as Panel } from '@/components/ui/Panel'

export function LabeledValue({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-on-surface-variant">{label}</dt>
      <dd className="mt-1 text-sm font-medium text-on-surface">{value || '—'}</dd>
    </div>
  )
}
