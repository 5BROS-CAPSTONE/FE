import { Link } from 'react-router-dom'
import { Badge } from '@/components/ui/Badge'
import { formatArea } from '@/features/operations/geometry'
import { formatDay } from '@/features/requests/dates'
import type { MissionTicket } from '@/features/requests/types'
import { staffPaths } from '../paths'
import { flownLogs } from '../reports'

/** Tóm tắt các chuyến đã bay để Manager xem lại trước khi gửi kết quả cho khách. */
export default function PostFlightReview({ ticket }: { ticket: MissionTicket }) {
  const logs = flownLogs(ticket)
  if (!logs.length) return null
  return (
    <section aria-labelledby="post-flight" className="mb-6">
      <h3 id="post-flight" className="mb-2 text-sm font-semibold">
        Rà soát sau bay
      </h3>
      <ul className="divide-y divide-outline-variant rounded-lg border border-outline-variant">
        {logs.map((log) => (
          <li key={log.number} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <span className="min-w-0 flex-1">
              <Link to={staffPaths.log(ticket.code, log.number)} className="font-semibold underline">
                Mở kết quả chuyến {log.number} · {formatDay(log.date)}
              </Link>
              <small className="block text-body-sm text-on-surface-variant">
                {log.execution
                  ? `${formatArea(log.execution.areaHa)} ha · ${log.execution.minutes} phút · ${log.execution.summary}`
                  : 'Operator chưa ghi kết quả chi tiết.'}
              </small>
            </span>
            {log.status === 'ABORTED' && <Badge tone="danger">Dừng giữa chừng</Badge>}
            {!!log.incidents?.length && <Badge tone="warning">{log.incidents.length} sự cố</Badge>}
          </li>
        ))}
      </ul>
    </section>
  )
}
