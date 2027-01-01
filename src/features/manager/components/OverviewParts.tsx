import { Link } from 'react-router-dom'
import Icon from '@/components/ui/Icon'
import { useRequests } from '@/features/requests/requestsContext'

/** Dòng báo số liệu có đang tự cập nhật không; chỉ có khi nối máy chủ. */
export function LiveState() {
  const { live } = useRequests()
  if (!live) return null
  const time = new Date(live.at).toLocaleTimeString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })
  return (
    <span className="overview-live" data-connected={live.connected}>
      <i aria-hidden="true" />
      {live.connected ? 'Đang cập nhật trực tiếp' : 'Đang nối lại'} · số liệu lúc {time}
    </span>
  )
}

interface TileProps {
  label: string
  value: string | number
  note: string
  icon: string
  to: string
  tone?: 'main' | 'warning'
}

/** Ô số liệu lớn, bấm vào để mở danh sách của con số đó. */
export function OverviewTile({ label, value, note, icon, to, tone }: TileProps) {
  return (
    <Link to={to} className="overview-tile" data-tone={tone}>
      <span className="overview-tile-icon">
        <Icon name={icon} size={22} />
      </span>
      <span>
        <span>{label}</span>
        {/* Đổi key để số mới hiện ra có chuyển động. */}
        <strong key={value}>{value}</strong>
      </span>
      <small>{note}</small>
    </Link>
  )
}
