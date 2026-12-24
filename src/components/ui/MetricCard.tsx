import { Link } from 'react-router-dom'
import Icon from '@/components/ui/Icon'

interface MetricCardProps {
  label: string
  value: string | number
  note?: string
  icon?: string
  /** Có onClick thì thẻ trở thành nút lọc danh sách. */
  selected?: boolean
  onClick?: () => void
  /** Đường dẫn tới danh sách của con số; dạng #ten-muc thì cuộn tới mục đó trong trang. */
  to?: string
}

export default function MetricCard({ label, value, note, icon, selected, onClick, to }: MetricCardProps) {
  const text = (
    <>
      <span className="block text-body-sm text-on-surface-variant">{label}</span>
      <span className="mt-1 block text-headline-lg text-on-surface">{value}</span>
      {note && <span className="mt-1 block text-xs text-on-surface-variant">{note}</span>}
    </>
  )
  const body = icon ? (
    <span className="flex items-center justify-between gap-4">
      <span className="min-w-0">{text}</span>
      <span className="ui-icon-tile">
        <Icon name={icon} size={22} />
      </span>
    </span>
  ) : (
    text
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
