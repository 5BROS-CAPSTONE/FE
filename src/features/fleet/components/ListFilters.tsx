import type { ReactNode } from 'react'
import Icon from '@/components/ui/Icon'
import { inputClass } from '@/components/ui/inputClass'

interface ListFiltersProps<T extends string> {
  label?: string
  /** Bỏ trống khi trang đã có thẻ số liệu để lọc. */
  chips?: { value: T | ''; label: string; count: number }[]
  value?: string
  onChip?: (value: T | '') => void
  search: string
  placeholder: string
  onSearch: (value: string) => void
  children?: ReactNode
}

export default function ListFilters<T extends string>({
  label,
  chips,
  value,
  onChip,
  search,
  placeholder,
  onSearch,
  children,
}: ListFiltersProps<T>) {
  return (
    <div className="mb-4 space-y-3">
      {chips && (
        <div role="group" aria-label={label} className="ui-chips">
          {chips.map((chip) => (
            <button
              key={chip.value}
              type="button"
              aria-pressed={value === chip.value}
              onClick={() => onChip?.(chip.value)}
            >
              {chip.label} <span>{chip.count}</span>
            </button>
          ))}
        </div>
      )}
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
        <div className="relative sm:min-w-48 sm:flex-1">
          <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-secondary" />
          <input
            type="search"
            aria-label={placeholder}
            placeholder={placeholder}
            className={`${inputClass()} pl-10`}
            value={search}
            onChange={(event) => onSearch(event.target.value)}
          />
        </div>
        {children}
      </div>
    </div>
  )
}
