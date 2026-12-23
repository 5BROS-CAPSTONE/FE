import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import RowMenu, { type MenuItem } from '@/components/ui/RowMenu'
import Icon from '@/components/ui/Icon'

interface FleetRowProps {
  to: string
  icon: string
  title: string
  detail: string
  /** Màn hẹp không đủ cột: nội dung hai cột giữa, viết gọn dưới tên. */
  brief: string
  field: ReactNode
  fact: ReactNode
  status: ReactNode
  /** Nói rõ thêm dưới nhãn trạng thái, ví dụ lý do hoặc chuyến đang giữ chỗ. */
  statusNote?: string
  menu?: MenuItem[]
}

/** Dòng danh sách của đội drone: bấm cả dòng để mở, nút ⋮ cho thao tác nhanh. */
export function FleetRow({ to, icon, title, detail, brief, field, fact, status, statusNote, menu }: FleetRowProps) {
  return (
    <div className="ticket-row ticket-row--linked">
      <span className="ticket-row-icon">
        <Icon name={icon} size={20} />
      </span>
      <span className="ticket-row-main">
        <Link to={to}>{title}</Link>
        <small>
          {detail}
          <span className="ticket-row-place"> · {brief}</span>
        </small>
      </span>
      <span className="ticket-row-fact ticket-row-field">{field}</span>
      <span className="ticket-row-fact">{fact}</span>
      <span className="ticket-row-status">
        {status}
        {statusNote && <small>{statusNote}</small>}
      </span>
      {menu?.length ? (
        <RowMenu items={menu} label={`Thao tác với ${title}`} />
      ) : (
        <Icon name="chevron_right" size={20} className="ticket-row-arrow" />
      )}
    </div>
  )
}

export function FleetRows({ head, children }: { head: [string, string, string, string]; children: ReactNode }) {
  return (
    <div className="operation-panel overflow-hidden bg-surface-container-lowest">
      <div className="ticket-rows ticket-rows--fleet">
        <div className="ticket-row-head" aria-hidden="true">
          {head.map((label) => (
            <span key={label}>{label}</span>
          ))}
        </div>
        {children}
      </div>
    </div>
  )
}
