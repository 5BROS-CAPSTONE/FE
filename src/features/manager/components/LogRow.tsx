import { Link } from 'react-router-dom'
import { Badge } from '@/components/ui/Badge'
import Icon from '@/components/ui/Icon'
import { formatDay } from '@/features/requests/dates'
import { flightStatusLabels, flightStatusTones } from '@/features/requests/labels'
import type { FlightLog, MissionTicket } from '@/features/requests/types'
import { staffPaths } from '../paths'
import { isStale } from '../planning'

/** Nhãn của chuyến bay: việc đang vướng nói trước, không vướng thì hiện trạng thái. */
export function LogBadge({ ticket, log }: { ticket: MissionTicket; log: FlightLog }) {
  if (log.status === 'PLANNED' && log.returned) return <Badge tone="danger">Không cất cánh</Badge>
  if (isStale(ticket, log)) return <Badge tone="warning">Cần cập nhật</Badge>
  if (log.status === 'PLANNED' && log.conditional?.status === 'PENDING')
    return <Badge tone="warning">Chờ duyệt bay</Badge>
  if (log.handover?.at === null) return <Badge tone="warning">Chờ giao kết quả</Badge>
  if (log.landed?.stationId && !log.landed.receivedAt) return <Badge tone="warning">Chờ tiếp nhận drone</Badge>
  return <Badge tone={flightStatusTones[log.status]}>{flightStatusLabels[log.status]}</Badge>
}

interface LogRowProps {
  ticket: MissionTicket
  log: FlightLog
  droneName: string
  /** Trong trang của phiếu thì không cần nhắc lại tên phiếu. */
  withinTicket?: boolean
  /** Danh sách không chia theo ngày thì hiện ngày trên dòng. */
  showDate?: boolean
  /** Mặc định mở trang chuyến bay của Manager. */
  to?: string
  /** Cột thứ hai, mặc định là tên Operator. */
  fact?: string
}

export default function LogRow({ ticket, log, droneName, withinTicket, showDate, to, fact }: LogRowProps) {
  return (
    <Link to={to ?? staffPaths.log(ticket.code, log.number)} className="ticket-row">
      <span className="ticket-row-icon">
        <Icon name="flight_takeoff" size={20} />
      </span>
      <span className="ticket-row-main">
        <strong>{withinTicket ? `Chuyến ${log.number}` : ticket.title}</strong>
        <small>
          {[
            !withinTicket && `${ticket.code} · Chuyến ${log.number}`,
            (withinTicket || showDate) && formatDay(log.date),
            `${log.start}–${log.end}`,
          ]
            .filter(Boolean)
            .join(' · ')}
        </small>
      </span>
      <span className="ticket-row-fact ticket-row-field">{fact ?? log.operator}</span>
      <span className="ticket-row-fact">{droneName}</span>
      <span className="ticket-row-status">
        <LogBadge ticket={ticket} log={log} />
      </span>
      <Icon name="chevron_right" size={20} className="ticket-row-arrow" />
    </Link>
  )
}
