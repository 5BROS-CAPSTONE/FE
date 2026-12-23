import { useSearchParams } from 'react-router-dom'
import Button from '@/components/ui/Button'
import EmptyState from '@/components/ui/EmptyState'
import { inputClass } from '@/components/ui/inputClass'
import PageHeading from '@/components/ui/PageHeading'
import { fieldName } from '@/features/manager/common'
import LogRow from '@/features/manager/components/LogRow'
import { useDroneResources } from '@/features/manager/useDroneResources'
import { useRequests } from '@/features/requests/requestsContext'
import { flightGroupLabels, flightItems, type FlightGroup } from '../operatorItems'
import { operatorPaths } from '../paths'
import { useNow } from '../useNow'

const groups = Object.keys(flightGroupLabels) as FlightGroup[]

export default function OperatorFlightsPage() {
  const { data, userName } = useRequests()
  const drones = useDroneResources()
  const [params, setParams] = useSearchParams()
  const group = groups.find((value) => value === params.get('nhom')) ?? ''
  const day = params.get('ngay') ?? ''
  const all = flightItems(data, userName, useNow())
  const items = all.filter((item) => (!group || item.group === group) && (!day || item.log.date === day))
  const filter = (next: Record<string, string>) =>
    setParams(
      Object.entries({ nhom: group, ngay: day, ...next }).filter(([, value]) => value),
      { replace: true },
    )
  return (
    <>
      <PageHeading title="Chuyến bay của tôi" subtitle="Các chuyến Manager đã giao cho bạn." />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label="Lọc theo việc" className="ui-chips">
          <button type="button" aria-pressed={!group} onClick={() => filter({ nhom: '' })}>
            Tất cả <span>{all.length}</span>
          </button>
          {groups.map((value) => (
            <button key={value} type="button" aria-pressed={group === value} onClick={() => filter({ nhom: value })}>
              {flightGroupLabels[value]} <span>{all.filter((item) => item.group === value).length}</span>
            </button>
          ))}
        </div>
        <label className="flex items-center gap-3 text-sm">
          <span className="shrink-0">Ngày bay</span>
          <input
            type="date"
            className={inputClass()}
            value={day}
            onChange={(event) => filter({ ngay: event.target.value })}
          />
        </label>
      </div>
      <div className="operation-panel overflow-hidden bg-surface-container-lowest">
        {items.length ? (
          <div className="ticket-rows ticket-rows--staff">
            <div className="ticket-row-head" aria-hidden="true">
              <span>Chuyến bay</span>
              <span>Cánh đồng</span>
              <span>Drone</span>
              <span>Trạng thái</span>
            </div>
            {items.map(({ key, ticket, log }) => (
              <LogRow
                key={key}
                ticket={ticket}
                log={log}
                droneName={drones.find((drone) => drone.id === log.droneId)?.name ?? log.droneId}
                showDate
                to={operatorPaths.flight(ticket.code, log.number)}
                fact={fieldName(data, ticket.terms.fieldId)}
              />
            ))}
          </div>
        ) : (
          <EmptyState icon="event_busy" title="Không có chuyến bay nào khớp">
            {(group || day) && (
              <Button variant="outline" className="mt-2" onClick={() => setParams({}, { replace: true })}>
                Xem tất cả chuyến bay
              </Button>
            )}
          </EmptyState>
        )}
      </div>
    </>
  )
}
