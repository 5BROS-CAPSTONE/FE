import { inputClass } from '@/components/ui/inputClass'

interface DateRangeProps {
  from: string
  to: string
  onChange: (patch: { from?: string; to?: string }) => void
}

/** Hai ô Từ ngày, Đến ngày của báo cáo; để trống là không giới hạn. */
export default function DateRange({ from, to, onChange }: DateRangeProps) {
  return (
    <>
      <label className="text-body-sm text-on-surface-variant">
        Từ ngày
        <input
          type="date"
          className={`${inputClass()} mt-1`}
          max={to || undefined}
          value={from}
          onChange={(event) => onChange({ from: event.target.value })}
        />
      </label>
      <label className="text-body-sm text-on-surface-variant">
        Đến ngày
        <input
          type="date"
          className={`${inputClass()} mt-1`}
          min={from || undefined}
          value={to}
          onChange={(event) => onChange({ to: event.target.value })}
        />
      </label>
    </>
  )
}
