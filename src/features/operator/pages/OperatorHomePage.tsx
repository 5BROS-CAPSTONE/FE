import { Link } from 'react-router-dom'
import EmptyState from '@/components/ui/EmptyState'
import Icon from '@/components/ui/Icon'
import MetricCard from '@/components/ui/MetricCard'
import Panel from '@/components/ui/Panel'
import { fieldName } from '@/features/manager/common'
import { useDroneResources } from '@/features/manager/useDroneResources'
import ActionCard from '@/features/requests/components/ActionCard'
import FlightList from '@/features/requests/components/FlightList'
import { flightStatusLabels, flightStatusTones } from '@/features/requests/labels'
import { useRequests } from '@/features/requests/requestsContext'
import { flightItems, type FlightItem } from '../operatorItems'
import { operatorPaths } from '../paths'
import { useNow } from '../useNow'

const maxCards = 6
const maxRows = 3

export default function OperatorHomePage() {
  const { data, userName } = useRequests()
  const drones = useDroneResources()
  const items = flightItems(data, userName, useNow())
  const action = items.filter((item) => item.group === 'action')
  const waiting = items.filter((item) => item.group === 'waiting')
  const done = items.filter((item) => item.group === 'done')
  const flying = items.filter(({ log }) => log.status === 'IN_FLIGHT').length
  const list = (flights: FlightItem[]) => (
    <FlightList
      flights={flights.slice(0, maxRows).map(({ ticket, log }) => ({
        code: ticket.code,
        title: ticket.title,
        date: log.date,
        shift: `${log.start}–${log.end} · ${drones.find((drone) => drone.id === log.droneId)?.name ?? log.droneId}`,
        fieldName: fieldName(data, ticket.terms.fieldId),
        state:
          log.conditional?.status === 'PENDING'
            ? { label: 'Chờ duyệt bay', tone: 'warning' as const }
            : { label: flightStatusLabels[log.status], tone: flightStatusTones[log.status] },
        to: operatorPaths.flight(ticket.code, log.number),
      }))}
    />
  )
  return (
    <>
      <section className="customer-hero">
        <img src="/images/terraces-detail.webp" alt="" />
        <div className="min-w-0">
          <h1>Xin chào, {userName}</h1>
          <p>{action.length ? `Bạn có ${action.length} chuyến cần xử lý.` : 'Không có chuyến nào đang chờ bạn.'}</p>
        </div>
        <Link to={operatorPaths.flights} className="site-button site-button--lime">
          <Icon name="flight_takeoff" size={20} />
          Chuyến bay của tôi
        </Link>
      </section>
      <section className="home-metrics" aria-label="Số liệu nhanh">
        <MetricCard label="Cần tôi làm" value={action.length} to="#home-action" />
        <MetricCard label="Đang bay" value={flying} to={`${operatorPaths.flights}?nhom=action`} />
        <MetricCard label="Sắp bay và đang chờ" value={waiting.length} to={`${operatorPaths.flights}?nhom=waiting`} />
        <MetricCard label="Đã kết thúc" value={done.length} to={`${operatorPaths.flights}?nhom=done`} />
      </section>
      <section id="home-action" className="mb-8" aria-labelledby="home-action-title">
        <h2 id="home-action-title" className="mb-3 text-title-lg">
          Cần tôi làm
        </h2>
        {action.length ? (
          <div className="grid gap-4 md:grid-cols-2">
            {action.slice(0, maxCards).map((item) => (
              <ActionCard key={item.key} item={item} />
            ))}
          </div>
        ) : (
          <EmptyState icon="task_alt" title="Không có chuyến nào đang chờ bạn" />
        )}
      </section>
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel
          title="Sắp bay và đang chờ"
          className="h-full"
          aside={<Link to={`${operatorPaths.flights}?nhom=waiting`}>Xem tất cả</Link>}
        >
          {waiting.length ? (
            list(waiting)
          ) : (
            <p className="p-5 text-sm text-on-surface-variant">Chưa có chuyến nào sắp tới.</p>
          )}
        </Panel>
        <Panel
          title="Đã kết thúc gần đây"
          className="h-full"
          aside={<Link to={`${operatorPaths.flights}?nhom=done`}>Xem tất cả</Link>}
        >
          {done.length ? list(done) : <p className="p-5 text-sm text-on-surface-variant">Bạn chưa bay chuyến nào.</p>}
        </Panel>
      </div>
    </>
  )
}
