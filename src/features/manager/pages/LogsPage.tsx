import { useSearchParams } from 'react-router-dom'
import Button from '@/components/ui/Button'
import EmptyState from '@/components/ui/EmptyState'
import { inputClass } from '@/components/ui/inputClass'
import PageHeading from '@/components/ui/PageHeading'
import { flightStatusLabels } from '@/features/requests/labels'
import { useRequests } from '@/features/requests/requestsContext'
import type { FlightStatus } from '@/features/requests/types'
import LogRow from '../components/LogRow'
import { allLogs } from '../planning'
import { useDroneResources } from '../useDroneResources'
import { formatDay } from '@/features/requests/dates'

const statuses = Object.keys(flightStatusLabels) as FlightStatus[]

export default function LogsPage() {
  const { data } = useRequests()
  const drones = useDroneResources()
  const [params, setParams] = useSearchParams()
  const status = statuses.find((value) => value === params.get('trangThai')) ?? ''
  const search = params.get('tim') ?? ''
  const keyword = search.trim().toLocaleLowerCase('vi')
  const droneName = (id: string) => drones.find((drone) => drone.id === id)?.name ?? id
  const all = allLogs(data).toSorted((a, b) =>
    `${b.log.date} ${b.log.start}`.localeCompare(`${a.log.date} ${a.log.start}`),
  )
  const logs = all.filter(
    ({ ticket, log }) =>
      (!status || log.status === status) &&
      [ticket.code, ticket.title, log.operator, droneName(log.droneId), formatDay(log.date)]
        .join(' ')
        .toLocaleLowerCase('vi')
        .includes(keyword),
  )
  const filter = (next: Record<string, string>) =>
    setParams(
      Object.entries({ trangThai: status, tim: search, ...next }).filter(([, value]) => value),
      { replace: true },
    )
  return (
    <>
      <PageHeading title="Log bay" subtitle="Mọi chuyến bay đã lên lịch, đang bay và đã kết thúc." />
      <div role="group" aria-label="Lọc theo trạng thái" className="ui-chips mb-3">
        <button type="button" aria-pressed={!status} onClick={() => filter({ trangThai: '' })}>
          Tất cả <span>{all.length}</span>
        </button>
        {statuses.map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={status === value}
            onClick={() => filter({ trangThai: value })}
          >
            {flightStatusLabels[value]} <span>{all.filter(({ log }) => log.status === value).length}</span>
          </button>
        ))}
      </div>
      <input
        type="search"
        aria-label="Tìm chuyến bay"
        placeholder="Tìm theo phiếu, Operator, drone, ngày"
        className={`${inputClass()} mb-4 w-full`}
        value={search}
        onChange={(event) => filter({ tim: event.target.value })}
      />
      <div className="operation-panel overflow-hidden bg-surface-container-lowest">
        {logs.length ? (
          <div className="ticket-rows ticket-rows--staff">
            <div className="ticket-row-head" aria-hidden="true">
              <span>Chuyến bay</span>
              <span>Operator</span>
              <span>Drone</span>
              <span>Trạng thái</span>
            </div>
            {logs.map(({ ticket, log }) => (
              <LogRow
                key={`${ticket.code}-${log.number}`}
                ticket={ticket}
                log={log}
                droneName={droneName(log.droneId)}
                showDate
              />
            ))}
          </div>
        ) : (
          <EmptyState icon="search_off" title="Không có chuyến bay nào khớp">
            <Button variant="outline" className="mt-2" onClick={() => setParams({}, { replace: true })}>
              Xem tất cả chuyến bay
            </Button>
          </EmptyState>
        )}
      </div>
    </>
  )
}
