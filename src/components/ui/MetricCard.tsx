import { Link } from 'react-router-dom'

interface MetricCardProps {
  label: string
  value: string | number
  note?: string
  /** Có onClick thì thẻ trở thành nút lọc danh sách. */
  selected?: boolean
  onClick?: () => void
  /** Đường dẫn tới danh sách của con số; dạng #ten-muc thì cuộn tới mục đó trong trang. */
  to?: string
}

export default function MetricCard({ label, value, note, selected, onClick, to }: MetricCardProps) {
  const body = (
    <>
      <span className="block text-body-sm text-on-surface-variant">{label}</span>
      <span className="mt-1 block text-headline-lg text-on-surface">{value}</span>
      {note && <span className="mt-1 block text-xs text-on-surface-variant">{note}</span>}
    </>
  )
  if (to)
    return (
      <Link to={to} className="ui-metric">
        {body}
      </Link>
    )
  return onClick ? (
    <button type="button" className="ui-metric" aria-pressed={!!selected} onClick={onClick}>
      {body}
    </button>
  ) : (
    <div className="ui-metric">{body}</div>
  )
}
