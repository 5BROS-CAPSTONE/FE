import Icon from '@/components/ui/Icon'

interface SegmentedProps<T extends string> {
  /** Tên nhóm cho trình đọc màn hình và thuộc tính name của radio. */
  name: string
  label: string
  options: { value: T; label: string; icon?: string; disabled?: boolean }[]
  value: T | null
  onChange: (value: T) => void
  disabled?: boolean
}

/** Chọn một trong vài lựa chọn ngắn, hiển thị thành một thanh liền. */
export default function Segmented<T extends string>({
  name,
  label,
  options,
  value,
  onChange,
  disabled,
}: SegmentedProps<T>) {
  return (
    <div role="radiogroup" aria-label={label} className="ui-segmented">
      {options.map((option) => (
        <label key={option.value}>
          <input
            type="radio"
            className="sr-only"
            name={name}
            value={option.value}
            checked={option.value === value}
            disabled={disabled || option.disabled}
            onChange={() => onChange(option.value)}
          />
          {option.icon && <Icon name={option.icon} size={18} />}
          {option.label}
        </label>
      ))}
    </div>
  )
}
