import type { CSSProperties } from 'react'
import Icon from '@/components/ui/Icon'
import { roundButton } from './settingsStyles'
import { operatingFields, operatingText, type OperatingKey } from './operatingConfigApi'

/** Một con số an toàn: gõ thẳng, kéo thanh, hoặc bấm trừ cộng. Để trống được cho tới khi Expert chọn. */
export function OperatingNumber({
  name,
  value,
  saved,
  error,
  onChange,
}: {
  name: OperatingKey
  value: string
  saved?: number
  error?: string
  onChange: (next: string) => void
}) {
  const { label, unit, stops, integer } = operatingFields[name]
  const number = value.trim() ? Number(value) : null
  const last = stops.length - 1
  const above = number === null ? 0 : stops.findIndex((stop) => stop >= number)
  const index = above === -1 ? last : above
  const lower = number === null ? undefined : stops.filter((stop) => stop < number).pop()
  const higher = number === null ? stops[0] : stops.find((stop) => stop > number)
  const changed = saved !== undefined && number !== saved
  return (
    <div>
      <div className="flex min-h-14 flex-wrap items-center justify-between gap-2">
        <div className="flex items-baseline gap-2">
          <input
            id={name}
            type="number"
            inputMode="decimal"
            className={`w-28 rounded-lg border bg-surface-container-lowest px-3 py-1 text-headline-sm tabular-nums text-on-surface ${
              error ? 'border-error' : 'border-outline-variant'
            }`}
            aria-label={`${label} (${unit})`}
            aria-invalid={!!error}
            aria-describedby={error ? `${name}-error` : undefined}
            placeholder="—"
            min={stops[0]}
            max={stops[last]}
            step={integer ? 1 : 0.1}
            value={value}
            onChange={(event) => onChange(event.target.value)}
          />
          <span className="text-body-lg text-on-surface-variant">{unit}</span>
        </div>
        {changed && (
          <span className="settings-enter rounded-full bg-primary-fixed px-2.5 py-1 text-label-sm text-on-primary-fixed">
            Trước: {operatingText(name, saved)}
          </span>
        )}
      </div>
      <div className="mt-2 flex items-center gap-3">
        <button
          type="button"
          className={roundButton}
          aria-label={`Giảm ${label.toLowerCase()}`}
          disabled={lower === undefined}
          onClick={() => onChange(String(lower))}
        >
          <Icon name="remove" size={18} />
        </button>
        <input
          type="range"
          className="settings-range"
          style={{ '--fill': `${(index / last) * 100}%` } as CSSProperties}
          aria-label={`Kéo để chọn ${label.toLowerCase()}`}
          aria-valuetext={number === null ? 'Chưa nhập' : `${value} ${unit}`}
          min={0}
          max={last}
          step={1}
          value={index}
          onChange={(event) => onChange(String(stops[Number(event.target.value)]))}
        />
        <button
          type="button"
          className={roundButton}
          aria-label={`Tăng ${label.toLowerCase()}`}
          disabled={higher === undefined}
          onClick={() => onChange(String(higher))}
        >
          <Icon name="add" size={18} />
        </button>
      </div>
      {error && (
        <p id={`${name}-error`} className="mt-2 text-body-sm text-error">
          {error}
        </p>
      )}
    </div>
  )
}

/** Viên pin chia hai phần: phần được bay và phần chừa lại. */
export function BatteryBar({ reserve }: { reserve: number }) {
  return (
    <div className="flex items-center gap-1" aria-hidden="true">
      <div className="flex h-7 flex-1 overflow-hidden rounded-lg border border-outline-variant bg-surface-container-lowest">
        <span className="bg-warning transition-all duration-300" style={{ width: `${reserve}%` }} />
        <span className="flex-1 bg-success" />
      </div>
      <span className="h-3 w-1 rounded-full bg-outline" />
    </div>
  )
}
