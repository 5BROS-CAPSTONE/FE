import type { ReactNode } from 'react'
import Icon from '@/components/ui/Icon'
import { capabilityLabels } from '@/features/fleet/labels'
import { Facts } from '@/features/requests/components/TicketParts'
import { formatDay } from '@/features/requests/dates'
import type { ProfileSpecs } from '@/types'
import { numericFields, specGroups, specText } from '../profileFields'

/** Đủ bảy nhóm thông số của một phiên bản; có `current` thì chỉ rõ mục nào khác bản hiện hành. */
export default function SpecFacts({ specs, current }: { specs: ProfileSpecs; current?: ProfileSpecs }) {
  const row = (label: string, textOf: (value: ProfileSpecs) => string, show?: ReactNode): [string, ReactNode] => {
    const text = textOf(specs)
    const now = current && textOf(current)
    return [
      label,
      now !== undefined && now !== text ? (
        <>
          {show ?? (text || '—')}
          <small className="block text-body-sm font-normal text-on-warning-container">
            Khác phiên bản hiện hành: {now || 'trống'}
          </small>
        </>
      ) : (
        (show ?? text)
      ),
    ]
  }
  const groups: [string, string, [string, ReactNode][]][] = [
    [
      'Định danh',
      'badge',
      [row('Hãng sản xuất', (value) => value.manufacturer), row('Tên model', (value) => value.model)],
    ],
    ...specGroups.map((group): [string, string, [string, ReactNode][]] => [
      group.title,
      group.icon,
      group.keys.map((key) => row(numericFields[key].label, (value) => specText(value, key))),
    ]),
    [
      'Năng lực',
      'verified',
      [row('Làm được', (value) => value.capabilities.map((item) => capabilityLabels[item]).join(', '))],
    ],
    [
      'Nguồn thông số',
      'link',
      [
        row(
          'Link nguồn thông số',
          (value) => value.sourceUrl,
          specs.sourceUrl ? (
            <a href={specs.sourceUrl} target="_blank" rel="noreferrer" className="text-primary underline">
              {specs.sourceUrl}
            </a>
          ) : undefined,
        ),
        row('Ngày truy cập nguồn', (value) => (value.sourceDate ? formatDay(value.sourceDate) : '')),
      ],
    ],
  ]
  return (
    <div className="space-y-3">
      {groups.map(([title, icon, items], index) => (
        <section key={title} className="rounded-lg bg-surface-container-low p-4">
          <h3 className="mb-3 flex items-center gap-2 font-semibold">
            <Icon name={icon} className="text-primary" />
            {index + 1}. {title}
          </h3>
          <Facts columns={3} items={items} />
        </section>
      ))}
    </div>
  )
}
