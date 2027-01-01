import { Link } from 'react-router-dom'

type Tone = 'green' | 'amber' | 'blue' | 'gray' | 'red'

interface DonutProps {
  label: string
  unit: string
  parts: { label: string; tone: Tone; count: number; to?: string }[]
}

/** Vòng tròn chia phần, tổng ở giữa, tên và số từng phần ghi bên cạnh. */
export function Donut({ label, unit, parts }: DonutProps) {
  const total = parts.reduce((sum, part) => sum + part.count, 0)
  const shown = parts.filter((part) => part.count)
  const gap = shown.length > 1 ? 1.2 : 0
  return (
    <div className="donut">
      <div className="donut-ring" aria-hidden="true">
        <svg viewBox="0 0 42 42">
          <circle cx="21" cy="21" r="15.915" />
          {shown.map((part) => {
            const before = shown.slice(0, shown.indexOf(part)).reduce((sum, item) => sum + item.count, 0)
            const size = (part.count / total) * 100
            return (
              <circle
                key={part.label}
                cx="21"
                cy="21"
                r="15.915"
                data-stroke={part.tone}
                strokeDasharray={`${Math.max(0.5, size - gap)} 100`}
                strokeDashoffset={-(before / total) * 100}
              />
            )
          })}
        </svg>
        <p>
          <strong>{total}</strong>
          {unit}
        </p>
      </div>
      <ul className="split-list" aria-label={label}>
        {parts.map((part) => (
          <li key={part.label}>
            <i data-tone={part.tone} aria-hidden="true" />
            {part.to ? <Link to={part.to}>{part.label}</Link> : part.label}
            <strong>{part.count}</strong>
            <small>{total ? `${Math.round((part.count / total) * 100)}%` : '–'}</small>
          </li>
        ))}
      </ul>
    </div>
  )
}

const point = (angle: number) => `${50 - 40 * Math.cos(angle)} ${48 - 40 * Math.sin(angle)}`

interface GaugeProps {
  label: string
  /** Chữ dưới con số, ví dụ "mục đã xong". */
  unit: string
  done: number
  total: number
}

/** Đồng hồ nửa vòng, mỗi nấc là một mục đã xong. */
export function Gauge({ label, unit, done, total }: GaugeProps) {
  const step = Math.PI / total
  return (
    <div
      className="gauge"
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={done}
    >
      <svg viewBox="0 0 100 54" aria-hidden="true">
        {Array.from({ length: total }, (_, index) => (
          <path
            key={index}
            data-done={index < done || undefined}
            d={`M${point(index * step + 0.04)}A40 40 0 0 1 ${point((index + 1) * step - 0.04)}`}
          />
        ))}
      </svg>
      <p>
        <strong>
          {done}/{total}
        </strong>
        {unit}
      </p>
    </div>
  )
}
