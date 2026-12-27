import { Badge } from '@/components/ui/Badge'
import Panel from '@/components/ui/Panel'
import { formatArea } from '@/features/operations/geometry'
import { formatDay } from '../dates'
import { flightStatusLabels } from '../labels'
import { rescheduling, sharedExecution } from '../sharedFlights'
import type { MissionTicket } from '../types'
import { Facts } from './TicketParts'

/** Lịch và kết quả các chuyến bay cho khách xem. Pin, sự cố và ghi chú của tổ bay là nội bộ nên không hiện ở đây. */
export default function SharedFlights({ ticket }: { ticket: MissionTicket }) {
  if (!ticket.logs.length) return null
  return (
    <Panel title="Các chuyến bay" aside={`${ticket.logs.length} chuyến`}>
      <ul className="divide-y divide-outline-variant">
        {ticket.logs.toReversed().map((log) => {
          const done = sharedExecution(ticket, log)
          const waiting = rescheduling(ticket, log)
          return (
            <li key={log.number} className="space-y-3 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-body-md">
                  Chuyến bay {log.number} · {formatDay(log.date)}
                  {log.status === 'PLANNED' && !waiting && `, ${log.start}–${log.end}`} · {log.operator}
                </p>
                <Badge tone={log.status === 'COMPLETED' ? 'success' : waiting ? 'warning' : 'muted'}>
                  {waiting ? 'Đang xếp lại lịch' : flightStatusLabels[log.status]}
                </Badge>
              </div>
              {done && (
                <Facts
                  items={[
                    ['Phần việc đã làm', done.summary],
                    ['Diện tích đã làm', `${formatArea(done.areaHa)} ha`],
                    ['Thời lượng bay', `${done.minutes} phút`],
                    ...(done.material ? ([['Vật tư đã dùng', done.material]] as [string, string][]) : []),
                    ...(done.stopReason ? ([['Lý do dừng', done.stopReason]] as [string, string][]) : []),
                  ]}
                />
              )}
            </li>
          )
        })}
      </ul>
    </Panel>
  )
}
