interface RankBarsProps {
  label: string
  /** `text` thay cho con số khi cần kèm đơn vị. */
  items: { label: string; value: number; text?: string; note?: string }[]
  /** Dòng cần làm nổi, ví dụ chính người đang xem. */
  highlight?: string
}

/** Thanh ngang so các mục với nhau, số ghi sẵn ở cuối dòng. */
export default function RankBars({ label, items, highlight }: RankBarsProps) {
  const widest = Math.max(1, ...items.map((item) => item.value))
  return (
    <ul className="rank-bars" aria-label={label}>
      {items.map((item) => (
        <li key={item.label}>
          <span>
            {item.label}
            {item.label === highlight && ' (bạn)'}
            {item.note && <small>{item.note}</small>}
          </span>
          <strong>{item.text ?? item.value}</strong>
          <span className="rank-bars-track" aria-hidden="true">
            <i style={{ width: `${(item.value / widest) * 100}%` }} />
          </span>
        </li>
      ))}
    </ul>
  )
}
