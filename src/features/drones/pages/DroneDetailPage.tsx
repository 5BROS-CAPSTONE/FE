import { useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '@/auth/authContext'
import Button from '@/components/ui/Button'
import EmptyState from '@/components/ui/EmptyState'
import Notice from '@/components/ui/Notice'
import PageHeading from '@/components/ui/PageHeading'
import Panel from '@/components/ui/Panel'
import Tabs from '@/components/ui/Tabs'
import { DroneBadge, MaintenanceBadge } from '@/features/fleet/components/FleetBadges'
import { attachedTo, freeSlots, maintenanceProblem, openTicket, profileLabel } from '@/features/fleet/fleetRules'
import { droneStatusLabels } from '@/features/fleet/labels'
import { fleetPaths } from '@/features/fleet/paths'
import { useFleetWork } from '@/features/fleet/useFleetWork'
import { useListParams } from '@/features/fleet/useListParams'
import { LogBadge } from '@/features/manager/components/LogRow'
import { staffPaths } from '@/features/manager/paths'
import { slotText } from '@/features/manager/planning'
import { FactRows } from '@/features/requests/components/TicketParts'
import { formatDay, formatMoment } from '@/features/requests/dates'
import TicketNotFound from '@/features/requests/pages/TicketNotFound'
import type { Drone } from '@/types'
import BatterySet from '../components/BatterySet'
import DroneActionDialog, { type DroneAction } from '../components/DroneActionDialog'

const tabs = ['nhiem-vu', 'pin', 'bao-tri', 'lich-su'] as const
type Tab = (typeof tabs)[number]

export default function DroneDetailPage() {
  const { id = '' } = useParams()
  const { getDrone } = useFleetWork()
  const drone = getDrone(id)
  if (!drone)
    return <TicketNotFound backTo={fleetPaths.drones} title="Không tìm thấy drone" text="Không có drone này" />
  return <DroneDetail key={id} drone={drone} />
}

function DroneDetail({ drone }: { drone: Drone }) {
  const navigate = useNavigate()
  const { can, session } = useAuth()
  const { fleet, requests, flying, getProfile, held } = useFleetWork()
  const { get, set } = useListParams()
  const [action, setAction] = useState<DroneAction | null>(null)
  const tab: Tab = tabs.find((item) => item === get('muc')) ?? 'nhiem-vu'
  const profile = getProfile(drone.profileId)
  const editable = can('drone:update') && drone.status !== 'retired'
  const manager = !!session?.user.roles.includes('MANAGER')
  const station = requests.stations.find((item) => item.id === requests.droneStations[drone.id])
  const flights = held(drone.id)
  const tickets = fleet.maintenance.filter((ticket) => ticket.droneId === drone.id)
  const open = openTicket(fleet, drone.id)
  const missing = freeSlots(fleet, drone).length
  const startMaintenance = () =>
    maintenanceProblem(fleet, drone, flying) ? setAction('maintenance') : navigate(fleetPaths.newMaintenance(drone.id))
  return (
    <>
      <PageHeading
        crumbs={[{ label: 'Danh sách drone', to: '/drones' }, { label: drone.name }]}
        title={drone.name}
        subtitle={profile && `Dòng ${profile.manufacturer} ${profile.model}`}
        badge={<DroneBadge drone={drone} detailed />}
        actions={
          editable && (
            <>
              <Button variant="outline" icon="edit" onClick={() => navigate(fleetPaths.editDrone(drone.id))}>
                Sửa thông tin
              </Button>
              {!open && (
                <Button variant="outline" icon="build" onClick={startMaintenance}>
                  Bắt đầu bảo trì
                </Button>
              )}
            </>
          )
        }
      />
      <NextStep
        drone={drone}
        editable={editable}
        actions={
          open ? (
            <Button
              icon="assignment_turned_in"
              onClick={() => navigate(fleetPaths.maintenanceResult(drone.id, open.id))}
            >
              Ghi kết quả bảo trì
            </Button>
          ) : missing ? (
            <Button icon="battery_charging_full" onClick={() => set('muc', 'pin')}>
              Đi tới gắn pin
            </Button>
          ) : (
            <Button icon="play_arrow" onClick={() => setAction('reopen')}>
              Mở lại drone
            </Button>
          )
        }
        next={
          open
            ? 'Xong việc thì ghi kết quả, drone đủ pin sẽ tự về Sẵn sàng.'
            : missing
              ? `Còn thiếu ${missing} pin. Gắn đủ pin rồi mở lại drone.`
              : 'Pin đã đủ. Xử lý xong thì mở lại để Manager chọn được drone.'
        }
      />
      <div className="ticket-layout">
        <Panel title="Chi tiết drone">
          <div className="p-5">
            <Tabs
              label="Các phần của drone"
              value={tab}
              onChange={(value) => set('muc', value)}
              tabs={[
                { value: 'nhiem-vu', label: 'Chuyến đang giữ chỗ', count: flights.length },
                { value: 'pin', label: 'Bộ pin', count: attachedTo(fleet, drone.id).length },
                { value: 'bao-tri', label: 'Bảo trì', count: tickets.length },
                { value: 'lich-su', label: 'Lịch sử' },
              ]}
            />
            <div role="tabpanel" aria-label="Nội dung phần đang chọn">
              {tab === 'nhiem-vu' &&
                (flights.length ? (
                  <ul className="divide-y divide-outline-variant">
                    {flights.map(({ ticket, log }) => (
                      <li
                        key={`${ticket.code}-${log.number}`}
                        className="flex flex-wrap items-center justify-between gap-3 py-3"
                      >
                        <span className="min-w-0">
                          <strong className="block font-semibold">
                            {manager ? (
                              <Link to={staffPaths.log(ticket.code, log.number)} className="text-primary underline">
                                {ticket.title}
                              </Link>
                            ) : (
                              ticket.title
                            )}
                          </strong>
                          <small className="text-body-sm text-on-surface-variant">
                            {ticket.code} · Chuyến {log.number} · {slotText(log)}
                          </small>
                        </span>
                        <LogBadge ticket={ticket} log={log} />
                      </li>
                    ))}
                  </ul>
                ) : (
                  <EmptyState icon="event_available" title="Chưa có chuyến bay nào giữ chỗ drone này" />
                ))}
              {tab === 'pin' && (
                <BatterySet drone={drone} editable={editable} onUnavailable={() => setAction('unavailable')} />
              )}
              {tab === 'bao-tri' && (
                <div className="space-y-4">
                  {tickets.length ? (
                    <ul className="divide-y divide-outline-variant border-y border-outline-variant">
                      {tickets.map((ticket) => (
                        <li key={ticket.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                          <span className="min-w-0">
                            <Link
                              to={fleetPaths.maintenance(drone.id, ticket.id)}
                              className="block font-semibold text-primary underline"
                            >
                              {ticket.content}
                            </Link>
                            <small className="text-body-sm text-on-surface-variant">
                              {ticket.id} · {formatDay(ticket.startDate)}
                              {ticket.endDate && ` đến ${formatDay(ticket.endDate)}`} · {ticket.openedBy}
                              {ticket.closedBy && ticket.closedBy !== ticket.openedBy && ` / ${ticket.closedBy}`}
                            </small>
                          </span>
                          <MaintenanceBadge ticket={ticket} />
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <EmptyState icon="build" title="Chưa có phiếu bảo trì nào" />
                  )}
                </div>
              )}
              {tab === 'lich-su' && <History drone={drone} />}
            </div>
          </div>
        </Panel>
        <Panel title="Thông tin drone">
          <div className="p-5">
            <FactRows
              items={[
                ['Serial', drone.serial],
                [
                  'UAV Profile',
                  profile && (
                    <Link to={fleetPaths.profile(profile.id)} className="text-primary underline">
                      {profileLabel(profile)}
                    </Link>
                  ),
                ],
                [
                  'Trạm gốc',
                  station &&
                    (manager ? (
                      <Link to={staffPaths.station(station.id)} className="text-primary underline">
                        {station.name}
                      </Link>
                    ) : (
                      station.name
                    )),
                ],
                ['Ngày thêm', formatMoment(drone.addedAt)],
                ['Ghi chú', drone.note],
              ]}
            />
          </div>
          {editable && (
            <div className="space-y-3 border-t border-outline-variant p-5">
              {drone.status !== 'unavailable' && (
                <Button variant="outline" icon="pause" className="w-full" onClick={() => setAction('unavailable')}>
                  Chuyển Không khả dụng
                </Button>
              )}
              <Button variant="danger-outline" className="w-full" onClick={() => setAction('retire')}>
                Ngưng sử dụng
              </Button>
            </div>
          )}
        </Panel>
      </div>
      {action && <DroneActionDialog drone={drone} action={action} onClose={() => setAction(null)} />}
    </>
  )
}

/** Drone chưa bay được thì nói vì sao và làm gì tiếp, thay vì để người dùng tự tìm. */
function NextStep({
  drone,
  editable,
  next,
  actions,
}: {
  drone: Drone
  editable: boolean
  next: string
  actions: ReactNode
}) {
  if (drone.status !== 'unavailable') return null
  return (
    <Notice tone="warning" title={drone.unavailableReason ?? 'Không khả dụng'}>
      {editable && (
        <span className="mt-1 flex flex-wrap items-center justify-between gap-3">
          <span>{next}</span>
          {actions}
        </span>
      )}
    </Notice>
  )
}

function History({ drone }: { drone: Drone }) {
  const { requests } = useFleetWork()
  const stationName = (id: string | null) =>
    id ? (requests.stations.find((station) => station.id === id)?.name ?? id) : 'Chưa gán trạm'
  const changes = [
    ...drone.changes.map((item) => ({ at: item.at, by: item.by, text: `${item.field}: ${item.from} → ${item.to}` })),
    ...(requests.droneMoves ?? [])
      .filter((move) => move.droneId === drone.id)
      .map((move) => ({
        at: move.at,
        by: move.actor,
        text: `Trạm gốc: ${stationName(move.from)} → ${stationName(move.to)}`,
      })),
  ].toSorted((a, b) => b.at.localeCompare(a.at))
  return (
    <div className="grid gap-8 md:grid-cols-2">
      <section>
        <h3 className="mb-3 font-semibold">Trạng thái</h3>
        <ol className="ticket-timeline">
          {drone.history.map((item, index) => (
            <li key={index}>
              {item.from === 'new' ? 'Thêm mới' : droneStatusLabels[item.from]} → {droneStatusLabels[item.to]}
              <small>{item.reason}</small>
              <small>
                {item.by} · {formatMoment(item.at)}
              </small>
            </li>
          ))}
        </ol>
      </section>
      <section>
        <h3 className="mb-3 font-semibold">Thông tin và trạm</h3>
        {changes.length ? (
          <ol className="ticket-timeline">
            {changes.map((item, index) => (
              <li key={index}>
                {item.text}
                <small>
                  {item.by} · {formatMoment(item.at)}
                </small>
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-body-sm text-on-surface-variant">Chưa thay đổi lần nào.</p>
        )}
      </section>
    </div>
  )
}
