interface Bar {
  key: string
  label: string
  value: number
}

interface ChartProps {
  label: string
  items: Bar[]
  selected?: string
  /** Bấm vào một cột để xem danh sách của con số đó. */
  onSelect?: (key: string) => void
}

const share = (value: number, items: Bar[]) => (value / Math.max(1, ...items.map((item) => item.value))) * 100

export function BarChart({ label, items, selected, onSelect }: ChartProps) {
  return (
    <ul className="bar-chart" aria-label={label}>
      {items.map((item) => {
        const body = (
          <>
            <span>{item.label}</span>
            <span className="bar-chart-track">
              {item.value > 0 && <i aria-hidden="true" style={{ width: `${share(item.value, items)}%` }} />}
              <strong>{item.value}</strong>
            </span>
          </>
        )
        return (
          <li key={item.key}>
            {onSelect ? (
              <button type="button" aria-pressed={selected === item.key} onClick={() => onSelect(item.key)}>
                {body}
              </button>
            ) : (
              <div>{body}</div>
            )}
          </li>
        )
      })}
    </ul>
  )
}

export function ColumnChart({ label, items, selected, onSelect }: ChartProps & { onSelect: (key: string) => void }) {
  return (
    <ul className="column-chart" aria-label={label}>
      {items.map((item) => (
        <li key={item.key}>
          <button type="button" aria-pressed={selected === item.key} onClick={() => onSelect(item.key)}>
            <span className="column-chart-track">
              <strong>{item.value}</strong>
              {/* Chừa chỗ cho con số phía trên cột. */}
              {item.value > 0 && <i aria-hidden="true" style={{ height: `${share(item.value, items) * 0.85}%` }} />}
            </span>
            {item.label}
          </button>
        </li>
      ))}
    </ul>
  )
}
