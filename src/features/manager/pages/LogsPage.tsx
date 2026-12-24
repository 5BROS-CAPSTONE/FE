import { Link, useSearchParams } from 'react-router-dom'
import Button from '@/components/ui/Button'
import DataTable from '@/components/ui/DataTable'
import EmptyState from '@/components/ui/EmptyState'
import PageHeading from '@/components/ui/PageHeading'
import ListFilters from '@/features/fleet/components/ListFilters'
import { flightStatusLabels } from '@/features/requests/labels'
import { useRequests } from '@/features/requests/requestsContext'
import type { FlightStatus } from '@/features/requests/types'
import { fieldName } from '../common'
import { LogBadge } from '../components/LogRow'
import { staffPaths } from '../paths'
import { allLogs, slotText } from '../planning'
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
      <ListFilters
        label="Lọc theo trạng thái"
        chips={[
          { value: '', label: 'Tất cả', count: all.length },
          ...statuses.map((value) => ({
            value,
            label: flightStatusLabels[value],
            count: all.filter(({ log }) => log.status === value).length,
          })),
        ]}
        value={status}
        onChip={(trangThai) => filter({ trangThai })}
        search={search}
        placeholder="Tìm theo phiếu, Operator, drone, ngày"
        onSearch={(tim) => filter({ tim })}
      />
      {logs.length ? (
        <div className="operation-panel overflow-hidden bg-surface-container-lowest">
          <DataTable
            label="Danh sách log bay"
            rows={logs}
            keyOf={({ ticket, log }) => `${ticket.code}-${log.number}`}
            unit="chuyến bay"
            resetKey={params.toString()}
            columns={[
              {
                label: 'Log bay',
                cell: ({ ticket, log }) => (
                  <>
                    <Link to={staffPaths.log(ticket.code, log.number)}>{ticket.title}</Link>
                    <small>
                      {ticket.code} · Chuyến {log.number}
                    </small>
                  </>
                ),
              },
              { label: 'Ngày và khung giờ', cell: ({ log }) => slotText(log) },
              { label: 'Cánh đồng', cell: ({ ticket }) => fieldName(data, ticket.terms.fieldId) },
              { label: 'Drone', cell: ({ log }) => droneName(log.droneId) },
              { label: 'Operator', cell: ({ log }) => log.operator },
              { label: 'Trạng thái', cell: ({ ticket, log }) => <LogBadge ticket={ticket} log={log} /> },
              {
                label: 'Thao tác',
                cell: ({ ticket, log }) => <Link to={staffPaths.log(ticket.code, log.number)}>Mở log</Link>,
              },
            ]}
          />
        </div>
      ) : (
        <EmptyState icon="search_off" title="Không có chuyến bay nào khớp">
          <Button variant="outline" className="mt-2" onClick={() => setParams({}, { replace: true })}>
            Xem tất cả chuyến bay
          </Button>
        </EmptyState>
      )}
    </>
  )
}
