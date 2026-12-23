import { Link } from 'react-router-dom'
import Icon from '@/components/ui/Icon'
import type { TicketItem } from '../ticketItems'
import { TicketBadge } from './TicketParts'

/** Một phiếu trong danh sách, thông tin nằm thẳng cột với các dòng khác. Cả dòng bấm được. */
export default function TicketRow({ item, compact }: { item: TicketItem; compact?: boolean }) {
  const { step } = item
  return (
    <Link to={step.to} className="ticket-row" data-compact={compact}>
      <span className="ticket-row-icon" data-action={step.needsYou}>
        <Icon name={item.icon} size={20} />
      </span>
      <span className="ticket-row-main">
        <strong>{item.title}</strong>
        <small>
          {item.code}
          {!compact && item.fieldName && <span className="ticket-row-place"> · {item.fieldName}</span>}
        </small>
      </span>
      {!compact && (
        <>
          <span className="ticket-row-fact ticket-row-field">{item.fieldName ?? '—'}</span>
          <span className="ticket-row-fact">{item.day ?? '—'}</span>
        </>
      )}
      <span className="ticket-row-status">
        <TicketBadge status={item.status} step={step} />
      </span>
      <Icon name="chevron_right" size={20} className="ticket-row-arrow" />
    </Link>
  )
}
