import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '@/auth/api'
import { useAuth } from '@/auth/authContext'
import Loading from '@/components/ui/Loading'
import Panel from '@/components/ui/Panel'
import { useRequests } from '@/features/requests/requestsContext'
import { formatRelative } from '@/portals/admin/adminHelpers'
import { actorLabel, emptyAuditFilter, listAuditRecords, type AuditRecord } from '@/portals/admin/auditApi'
import { useFleet } from '@/store/fleetContext'
import { namesFrom, sentence } from './activityLog'

const shown = 30
const refreshMs = 30_000

/** Những việc vừa xảy ra. Tải lại khi phiếu có thay đổi và mỗi 30 giây, vì việc ở drone không có tin báo. */
export default function RecentActivity() {
  const { session, expire } = useAuth()
  const { data, live } = useRequests()
  const { data: fleet } = useFleet()
  const [records, setRecords] = useState<AuditRecord[]>()
  const [failed, setFailed] = useState(false)
  const [now, setNow] = useState(() => Date.now())
  const token = session?.accessToken
  const changedAt = live?.at

  useEffect(() => {
    let active = true
    const load = async () => {
      if (document.visibilityState !== 'visible') return
      try {
        // Lấy dư vài dòng vì việc đánh dấu đã đọc không đáng hiện ở đây.
        const page = await listAuditRecords('api', token, emptyAuditFilter, 0, shown + 10)
        if (!active) return
        setRecords(page.items.filter((item) => item.actionCode !== 'MARK_READ').slice(0, shown))
        setNow(Date.now())
        setFailed(false)
      } catch (error) {
        if (!active) return
        if (error instanceof ApiError && error.status === 401) expire()
        else setFailed(true)
      }
    }
    void load()
    const timer = window.setInterval(() => void load(), refreshMs)
    return () => {
      active = false
      window.clearInterval(timer)
    }
  }, [token, changedAt, expire])

  const names = useMemo(() => namesFrom(data, fleet, records ?? []), [data, fleet, records])
  return (
    <Panel title="Hoạt động mới nhất" aside={<Link to="/staff/nhat-ky">Xem nhật ký</Link>}>
      {records?.length ? (
        <ol className="recent-activity" aria-label="Hoạt động mới nhất" tabIndex={0}>
          {records.map((record) => {
            const { text, name } = sentence(record, names)
            const path = record.ticketId ? names.get(record.ticketId)?.path : undefined
            return (
              <li key={record.id}>
                <p>
                  <strong>{actorLabel(record)}</strong> {text}{' '}
                  {name && (path ? <Link to={path}>{name}</Link> : <strong>{name}</strong>)}
                </p>
                <time dateTime={record.occurredAt}>{formatRelative(record.occurredAt, now)}</time>
              </li>
            )
          })}
        </ol>
      ) : records ? (
        <p className="p-5 text-sm text-on-surface-variant">Chưa có hoạt động nào.</p>
      ) : failed ? (
        <p className="p-5 text-sm text-on-surface-variant">Chưa tải được, sẽ thử lại sau ít giây.</p>
      ) : (
        <Loading>Đang tải hoạt động</Loading>
      )}
    </Panel>
  )
}
