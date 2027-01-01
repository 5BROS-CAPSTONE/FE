import { Link } from 'react-router-dom'
import { useAuth } from '@/auth/authContext'
import ChartLegend from '@/components/ui/ChartLegend'
import EmptyState from '@/components/ui/EmptyState'
import Icon from '@/components/ui/Icon'
import Panel from '@/components/ui/Panel'
import { Donut } from '@/components/ui/RingCharts'
import RepairCalendar from '@/features/drones/components/RepairCalendar'
import { daysBetween } from '@/features/drones/repairCalendar'
import { fieldName } from '@/features/manager/common'
import { LiveState, OverviewTile } from '@/features/manager/components/OverviewParts'
import RankBars from '@/features/manager/components/RankBars'
import { useNow } from '@/features/operator/useNow'
import FlightList from '@/features/requests/components/FlightList'
import { vnDate } from '@/features/requests/dates'
import { flightStatusLabels, flightStatusTones } from '@/features/requests/labels'
import { useRequests } from '@/features/requests/requestsContext'
import type { DroneStatus, UnavailableKind } from '@/types'
import { BatteryStock, FlightWeek, SohScatter } from '../components/OverviewCharts'
import { batteryStatus, isSohExpired } from '../fleetRules'
import { droneStatusLabels, unavailableLabels } from '../labels'
import { fleetPaths } from '../paths'
import { technicianItems } from '../technicianItems'
import { batteryStock, fleetFlights, flightWeek, repairDays, sohDots } from '../technicianOverview'
import { useFleetWork } from '../useFleetWork'

const maxFlights = 3
const maxDrones = 6

const droneTones = { available: 'green', 'in-mission': 'blue', unavailable: 'amber' } as const

export default function TechnicianHomePage() {
  const { can } = useAuth()
  const { userName } = useRequests()
  const { fleet, requests, drones, held } = useFleetWork()
  const now = useNow(60_000)
  const today = vnDate(now)
  const seesDrones = can('drone:read')
  const seesBatteries = can('battery:read')
  const items = technicianItems(fleet, now, can)

  const active = drones.filter((drone) => drone.status !== 'retired')
  const count = (status: DroneStatus) => active.filter((drone) => drone.status === status).length
  const listed = (status: DroneStatus) => `${fleetPaths.drones}?tinhTrang=${status}`
  const down = active.filter((drone) => drone.status === 'unavailable')
  const reasons = (Object.keys(unavailableLabels) as UnavailableKind[])
    .map((kind) => ({
      label: unavailableLabels[kind].toLowerCase(),
      count: down.filter((drone) => drone.unavailableKind === kind).length,
    }))
    .filter((reason) => reason.count)
  const repairing = fleet.maintenance.filter((ticket) => !ticket.result)
  const longest = Math.max(0, ...repairing.map((ticket) => daysBetween(ticket.startDate, today)))

  const batteries = fleet.batteries.filter((battery) => batteryStatus(battery) !== 'retired')
  const old = batteries.filter((battery) => isSohExpired(battery, now)).length
  const spare = batteries.filter((battery) => batteryStatus(battery) === 'unassigned').length
  const dots = seesBatteries ? sohDots(batteries, now) : []

  const flights = fleetFlights(active, held)
  const week = flightWeek(flights, now)
  const repaired = repairDays(active, fleet.maintenance, today).slice(0, maxDrones)

  return (
    <div className="overview">
      <header className="overview-head">
        <div className="min-w-0">
          <h1>Xin chào, {userName}</h1>
          <p>{items.length ? `Có ${items.length} việc cần bạn xử lý.` : 'Không có việc nào đang chờ bạn.'}</p>
        </div>
        <LiveState />
      </header>

      <section className="overview-tiles" aria-label="Số liệu nhanh">
        {seesDrones && (
          <>
            <OverviewTile
              tone="main"
              icon="check_circle"
              label="Drone sẵn sàng"
              value={`${count('available')}/${active.length}`}
              note="Trên số drone đang sử dụng"
              to={listed('available')}
            />
            <OverviewTile
              icon="flight"
              label="Drone đang bay"
              value={count('in-mission')}
              note="Đang làm nhiệm vụ"
              to={listed('in-mission')}
            />
            <OverviewTile
              tone={down.length ? 'warning' : undefined}
              icon="flight_land"
              label="Drone không khả dụng"
              value={down.length}
              note={
                reasons.map((reason) => `${reason.count} ${reason.label}`).join(', ') ||
                'Không có drone nào phải nằm lại'
              }
              to={listed('unavailable')}
            />
            <OverviewTile
              tone={repairing.length ? 'warning' : undefined}
              icon="build"
              label="Phiếu bảo trì đang mở"
              value={repairing.length}
              note={repairing.length ? `Lâu nhất đã ${longest} ngày` : 'Không có phiếu nào đang mở'}
              to={can('drone:update') ? `${fleetPaths.maintenanceList}?tinhTrang=dang-bao-tri` : listed('unavailable')}
            />
          </>
        )}
        {seesBatteries && (
          <>
            <OverviewTile
              tone={old ? 'warning' : undefined}
              icon="monitor_heart"
              label="Pin cần đo lại"
              value={old}
              note="Bản đo SoH đã quá hạn"
              to={`${fleetPaths.batteries}?tinhTrang=can-do`}
            />
            <OverviewTile
              icon="battery_full"
              label="Pin chưa gán"
              value={spare}
              note={`Trên ${batteries.length} pin đang sử dụng`}
              to={`${fleetPaths.batteries}?tinhTrang=unassigned`}
            />
          </>
        )}
      </section>

      <div className="overview-row">
        <Panel title="Cần tôi làm" className="h-full">
          {items.length ? (
            // Nhiều việc thì cuộn trong khung, không đẩy các biểu đồ xuống xa.
            <ul className="attention-list technician-items">
              {items.map((item) => (
                <li key={`${item.code}-${item.title}`}>
                  <Link to={item.step.to}>
                    <Icon name={item.icon} size={22} />
                    <span>
                      <strong>{item.title}</strong>
                      <small>{item.step.title}</small>
                      {item.step.detail && <small>{item.step.detail}</small>}
                    </span>
                    <b>{item.step.cta}</b>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState icon="task_alt" title="Không có việc nào đang chờ bạn" />
          )}
        </Panel>
        {seesDrones && (
          <Panel title="Tình trạng đội drone" className="h-full">
            {active.length ? (
              <Donut
                label="Tình trạng đội drone"
                unit="drone"
                parts={(Object.keys(droneTones) as (keyof typeof droneTones)[]).map((status) => ({
                  label: droneStatusLabels[status],
                  tone: droneTones[status],
                  count: count(status),
                  to: listed(status),
                }))}
              />
            ) : (
              <p className="overview-empty">Chưa có drone nào.</p>
            )}
          </Panel>
        )}
      </div>

      {seesDrones && (
        <div className="overview-row">
          <Panel title="Lịch bay 7 ngày tới" className="h-full">
            {week.rows.length ? (
              <>
                <FlightWeek week={week} openable={seesDrones} />
                <ChartLegend
                  items={[
                    { tone: 'green', label: 'Đã lên lịch' },
                    { tone: 'blue', label: 'Đang bay' },
                    { tone: 'amber', label: 'Có lịch nhưng drone không khả dụng' },
                  ]}
                />
              </>
            ) : (
              <p className="overview-empty">Chưa có drone nào có lịch bay trong 7 ngày tới.</p>
            )}
          </Panel>
          <Panel title="Chuyến gần nhất" className="h-full">
            {flights.length ? (
              <FlightList
                flights={flights.slice(0, maxFlights).map((flight) => ({
                  code: flight.key,
                  title: flight.drone.name,
                  date: flight.date,
                  shift: `${flight.start}–${flight.end} · ${flight.code}`,
                  fieldName: flight.fieldId ? fieldName(requests, flight.fieldId) : '',
                  state: {
                    label: flightStatusLabels[flight.status] ?? flight.status,
                    tone: flightStatusTones[flight.status],
                  },
                  to: fleetPaths.drone(flight.drone.id),
                }))}
              />
            ) : (
              <p className="overview-empty">Chưa có chuyến bay nào giữ drone.</p>
            )}
          </Panel>
        </div>
      )}

      {seesBatteries && (
        <div className="overview-row">
          <Panel
            title="Sức khỏe pin (SoH)"
            className="h-full"
            aside={<Link to={fleetPaths.batteries}>Xem tất cả pin</Link>}
          >
            {dots.length ? <SohScatter dots={dots} /> : <p className="overview-empty">Chưa có pin nào.</p>}
          </Panel>
          <Panel title="Pin theo dòng drone" className="h-full">
            <BatteryStock rows={batteryStock(fleet)} />
          </Panel>
        </div>
      )}

      {seesDrones &&
        (repaired.length ? (
          <div className="overview-row">
            <Panel
              title="Lịch bảo trì"
              className="h-full"
              aside={can('drone:update') && <Link to={fleetPaths.maintenanceList}>Mở tab Bảo trì</Link>}
            >
              <RepairCalendar
                drones={repaired.map(({ drone }) => drone)}
                tickets={fleet.maintenance}
                pathOf={(ticket) =>
                  can('drone:update')
                    ? fleetPaths.maintenance(ticket.id)
                    : fleetPaths.maintenanceView(ticket.droneId, ticket.id)
                }
              />
              <ChartLegend
                items={[
                  { tone: 'green', label: 'Hoàn thành' },
                  { tone: 'red', label: 'Chưa hoàn thành' },
                  { tone: 'amber', label: 'Đang bảo trì' },
                ]}
              />
            </Panel>
            <Panel title="Số ngày nằm bảo trì" className="h-full">
              <RankBars
                label="Số ngày nằm bảo trì"
                items={repaired.map(({ drone, days, times }) => ({
                  label: drone.name,
                  value: days,
                  note: `${times} lần bảo trì`,
                }))}
              />
            </Panel>
          </div>
        ) : (
          <Panel title="Lịch bảo trì">
            <p className="overview-empty">Chưa có phiếu bảo trì nào.</p>
          </Panel>
        ))}
    </div>
  )
}
