import Icon from '@/components/ui/Icon'

interface ChoiceCardsProps<T extends string> {
  name: string
  label: string
  options: { value: T; label: string; hint: string; icon: string }[]
  value: T | null
  onChange: (value: T) => void
}

/** Chọn một trong vài lựa chọn cần giải thích thêm; mỗi lựa chọn là một thẻ lớn dễ bấm. */
export default function ChoiceCards<T extends string>({ name, label, options, value, onChange }: ChoiceCardsProps<T>) {
  return (
    <div role="radiogroup" aria-label={label} className="ui-choices">
      {options.map((option) => (
        <label key={option.value}>
          <input
            type="radio"
            className="sr-only"
            name={name}
            value={option.value}
            checked={option.value === value}
            aria-label={option.label}
            onChange={() => onChange(option.value)}
          />
          <Icon name={option.icon} size={24} className="text-primary" />
          <span className="min-w-0">
            <strong>{option.label}</strong>
            <small>{option.hint}</small>
          </span>
        </label>
      ))}
    </div>
  )
}
