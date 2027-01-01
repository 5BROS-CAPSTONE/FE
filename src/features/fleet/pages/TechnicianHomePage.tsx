import { Link } from 'react-router-dom'
import { useAuth } from '@/auth/authContext'
import EmptyState from '@/components/ui/EmptyState'
import Icon from '@/components/ui/Icon'
import MetricCard from '@/components/ui/MetricCard'
import Panel from '@/components/ui/Panel'
import { fieldName } from '@/features/manager/common'
import ActionCard from '@/features/requests/components/ActionCard'
import FlightList from '@/features/requests/components/FlightList'
import { formatDay } from '@/features/requests/dates'
import { flightStatusLabels, flightStatusTones } from '@/features/requests/labels'
import { useRequests } from '@/features/requests/requestsContext'
import type { DroneStatus } from '@/types'
import { MaintenanceBadge } from '../components/FleetBadges'
import { isSohExpired } from '../fleetRules'
import { fleetPaths } from '../paths'
import { technicianItems } from '../technicianItems'
import { useFleetWork } from '../useFleetWork'

const maxCards = 6
const maxRows = 3

export default function TechnicianHomePage() {
  const { can } = useAuth()
  const { userName } = useRequests()
  const { fleet, requests, drones, held } = useFleetWork()
  const now = new Date()
  const items = technicianItems(fleet, now, can)
  const count = (status: DroneStatus) => drones.filter((drone) => drone.status === status).length
  const listed = (status: DroneStatus) => `${fleetPaths.drones}?tinhTrang=${status}`
  const old = fleet.batteries.filter(
    (battery) => !battery.retired && !battery.retiredAt && isSohExpired(battery, now),
  ).length
  const flights = drones
    .flatMap((drone) => held(drone.id).map((flight) => ({ ...flight, drone })))
    .toSorted((a, b) => `${a.log.date} ${a.log.start}`.localeCompare(`${b.log.date} ${b.log.start}`))
  const nameOf = (id: string) => drones.find((drone) => drone.id === id)?.name ?? id
  return (
    <>
      <section className="customer-hero">
        <img src="/images/terraces-detail.webp" alt="" />
        <div className="min-w-0">
          <h1>Xin chào, {userName}</h1>
          <p>{items.length ? `Có ${items.length} việc cần bạn xử lý.` : 'Đội drone và pin đều ổn.'}</p>
        </div>
        {can('drone:read') && (
          <Link to={fleetPaths.drones} className="site-button site-button--lime">
            <Icon name="flight" size={20} />
            Danh sách drone
          </Link>
        )}
      </section>
      <section className="home-metrics" aria-label="Số liệu nhanh">
        {can('drone:read') && (
          <>
            <MetricCard label="Drone sẵn sàng" value={count('available')} to={listed('available')} />
            <MetricCard label="Drone đang bay" value={count('in-mission')} to={listed('in-mission')} />
            <MetricCard label="Drone không khả dụng" value={count('unavailable')} to={listed('unavailable')} />
          </>
        )}
        {can('battery:read') && (
          <MetricCard label="Pin cần đo lại SoH" value={old} to={`${fleetPaths.batteries}?tinhTrang=can-do`} />
        )}
      </section>
      <section className="mb-8" aria-labelledby="home-action-title">
        <h2 id="home-action-title" className="mb-3 text-title-lg">
          Cần tôi làm
        </h2>
        {items.length ? (
          <div className="grid gap-4 md:grid-cols-2 md:[&>:last-child:nth-child(odd)]:col-span-2">
            {items.slice(0, maxCards).map((item) => (
              <ActionCard key={item.title} item={item} />
            ))}
          </div>
        ) : (
          <EmptyState icon="task_alt" title="Không có việc nào đang chờ bạn" />
        )}
      </section>
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel
          title="Drone sắp bay"
          className="h-full"
          aside={can('drone:read') && <Link to={fleetPaths.drones}>Xem tất cả</Link>}
        >
          {flights.length ? (
            <FlightList
              flights={flights.slice(0, maxRows).map(({ ticket, log, drone }) => ({
                code: `${ticket.code}-${log.number}`,
                title: drone.name,
                date: log.date,
                shift: `${log.start}–${log.end} · ${ticket.code}`,
                fieldName: fieldName(requests, ticket.terms.fieldId),
                state: { label: flightStatusLabels[log.status], tone: flightStatusTones[log.status] },
                to: fleetPaths.drone(drone.id),
              }))}
            />
          ) : (
            <p className="p-5 text-sm text-on-surface-variant">Chưa có chuyến bay nào giữ drone.</p>
          )}
        </Panel>
        <Panel title="Phiếu bảo trì gần đây" className="h-full">
          {fleet.maintenance.length ? (
            <ul className="divide-y divide-outline-variant">
              {fleet.maintenance.slice(0, maxRows).map((ticket) => (
                <li key={ticket.id}>
                  <Link
                    to={
                      can('drone:update')
                        ? fleetPaths.maintenance(ticket.id)
                        : fleetPaths.maintenanceView(ticket.droneId, ticket.id)
                    }
                    className="flex items-center justify-between gap-4 px-5 py-4 hover:bg-surface-container-low"
                  >
                    <span className="min-w-0">
                      <strong className="block font-semibold">{ticket.content}</strong>
                      <small className="text-body-sm text-on-surface-variant">
                        {nameOf(ticket.droneId)} · {formatDay(ticket.startDate)}
                      </small>
                    </span>
                    <MaintenanceBadge ticket={ticket} />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="p-5 text-sm text-on-surface-variant">Chưa có phiếu bảo trì nào.</p>
          )}
        </Panel>
      </div>
    </>
  )
}
