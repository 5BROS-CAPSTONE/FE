import { Link } from 'react-router-dom'
import Icon from '@/components/ui/Icon'
import type { TicketItem } from '../ticketItems'

/** Một việc đang chờ người dùng: phiếu nào, cần làm gì, bấm vào đâu. */
export default function ActionCard({ item }: { item: Pick<TicketItem, 'code' | 'title' | 'icon' | 'step'> }) {
  return (
    <Link to={item.step.to} className="action-card">
      <span className="ticket-row-icon" data-action="true">
        <Icon name={item.icon} size={20} />
      </span>
      <span className="min-w-0">
        <small>{item.code}</small>
        <strong>{item.title}</strong>
        <span>{item.step.title}</span>
      </span>
      <span className="action-card-cta">
        {item.step.cta}
        <Icon name="arrow_forward" size={18} />
      </span>
    </Link>
  )
}
