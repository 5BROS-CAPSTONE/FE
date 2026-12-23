import { Link } from 'react-router-dom'
import Icon from '@/components/ui/Icon'
import type { TicketItem } from '../ticketItems'
import { TicketBadge } from './TicketParts'

interface TicketRowProps {
  item: Pick<TicketItem, 'code' | 'title' | 'icon' | 'fieldName' | 'day' | 'status' | 'step'>
  compact?: boolean
  /** Hai cột giữa; bỏ trống thì là cánh đồng và ngày. */
  columns?: [string | undefined, string | undefined]
  /** Việc cần làm, ghi cạnh mã phiếu. */
  hint?: string
}

/** Một phiếu trong danh sách, thông tin nằm thẳng cột với các dòng khác. Cả dòng bấm được. */
export default function TicketRow({ item, compact, columns = [item.fieldName, item.day], hint }: TicketRowProps) {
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
          {hint && ` · ${hint}`}
          {!compact && columns[0] && <span className="ticket-row-place"> · {columns[0]}</span>}
        </small>
      </span>
      {!compact && (
        <>
          <span className="ticket-row-fact ticket-row-field">{columns[0] || '—'}</span>
          <span className="ticket-row-fact">{columns[1] || '—'}</span>
        </>
      )}
      <span className="ticket-row-status">
        <TicketBadge status={item.status} step={step} />
      </span>
      <Icon name="chevron_right" size={20} className="ticket-row-arrow" />
    </Link>
  )
}
