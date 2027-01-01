interface SplitBarProps {
  label: string
  parts: { label: string; tone: 'green' | 'amber' | 'blue' | 'gray'; count: number }[]
}

/** Một tổng chia thành vài phần, kèm số và tỉ lệ từng phần. */
export default function SplitBar({ label, parts }: SplitBarProps) {
  const total = parts.reduce((sum, part) => sum + part.count, 0)
  return (
    <>
      <div className="split-bar" aria-hidden="true">
        {parts.map((part) => (
          <i key={part.label} data-tone={part.tone} style={{ flexGrow: part.count }} hidden={!part.count} />
        ))}
      </div>
      <ul className="split-list" aria-label={label}>
        {parts.map((part) => (
          <li key={part.label}>
            <i data-tone={part.tone} aria-hidden="true" />
            {part.label}
            <strong>{part.count}</strong>
            <small>{total ? `${Math.round((part.count / total) * 100)}%` : '–'}</small>
          </li>
        ))}
      </ul>
    </>
  )
}
