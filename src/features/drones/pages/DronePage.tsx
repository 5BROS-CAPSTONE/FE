import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '@/auth/authContext'
import Button from '@/components/ui/Button'
import Icon from '@/components/ui/Icon'
import Notice from '@/components/ui/Notice'
import Skeleton from '@/components/ui/Skeleton'
import { DroneBadge, MaintenanceBadge } from '@/features/fleet/components/FleetBadges'
import {
  compareMaintenance,
  freeSlots,
  maintenanceProblem,
  openTicket,
  profileLabel,
} from '@/features/fleet/fleetRules'
import { droneStatusLabels } from '@/features/fleet/labels'
import { fleetPaths } from '@/features/fleet/paths'
import { useFleetWork } from '@/features/fleet/useFleetWork'
import { useListParams } from '@/features/fleet/useListParams'
import { staffPaths } from '@/features/manager/paths'
import { formatDay, formatMoment } from '@/features/requests/dates'
import TicketNotFound from '@/features/requests/pages/TicketNotFound'
import type { Drone } from '@/types'
import BatterySet from '../components/BatterySet'
import DroneActionDialog, { type DroneAction } from '../components/DroneActionDialog'
import DroneWorkspace from '../components/DroneWorkspace'
import { useDroneFilter } from '../useDroneFilter'
import { useDroneFlights } from '../useDroneFlights'

/** Số dòng lịch sử hiện sẵn; muốn xem hết thì bấm nút. */
const shortHistory = 3

export default function DronePage() {
  const { id } = useParams()
  const { getDrone, refreshing, remote } = useFleetWork()
  const { rows, query } = useDroneFilter()
  const drone = id ? getDrone(id) : rows[0]
  // Máy chủ chỉ trả lịch sử và phiếu bảo trì theo từng drone, nên phải mở đúng địa chỉ của drone đó.
  if (!id && drone && remote) return <Navigate to={{ pathname: fleetPaths.drone(drone.id), search: query }} replace />
  if (id && !drone && !refreshing)
    return <TicketNotFound backTo={fleetPaths.drones} title="Không tìm thấy drone" text="Không có drone này" />
  return (
    <DroneWorkspace current={drone?.id}>
      {drone ? <DroneView drone={drone} /> : refreshing && <Skeleton>Đang tải drone</Skeleton>}
    </DroneWorkspace>
  )
}

function DroneView({ drone }: { drone: Drone }) {
  const navigate = useNavigate()
  const { can, session } = useAuth()
  const { fleet, flying, refreshing, getProfile } = useFleetWork()
  const { query, rows } = useDroneFilter()
  const section = useListParams().get('muc')
  const flights = useDroneFlights()(drone)
  const sheet = useRef<HTMLElement>(null)
  const [action, setAction] = useState<DroneAction | null>(null)
  const profile = getProfile(drone.profileId)
  const editable = can('drone:update') && drone.status !== 'retired'
  const batteryEditable = can('battery:update') && drone.status !== 'retired'
  const manager = !!session?.user.roles.includes('MANAGER')
  const tickets = fleet.maintenance.filter((ticket) => ticket.droneId === drone.id).sort(compareMaintenance)
  const open = openTicket(fleet, drone.id)
  // Mở từ thông báo hay từ tab Pin thì cuộn thẳng tới phần cần xem.
  useEffect(() => {
    if (!section || refreshing) return
    const parts = sheet.current?.querySelectorAll<HTMLElement>('[data-section]') ?? []
    for (const part of parts) if (part.dataset.section === section) part.scrollIntoView?.({ block: 'nearest' })
  }, [section, refreshing])
  const place = rows.findIndex((item) => item.id === drone.id)
  const go = (step: number) =>
    navigate(
      { pathname: fleetPaths.drone(rows[(place + step + rows.length) % rows.length].id), search: query },
      { preventScrollReset: true },
    )
  const startMaintenance = () =>
    maintenanceProblem(fleet, drone, flying) ? setAction('maintenance') : navigate(fleetPaths.newMaintenance(drone.id))
  return (
    <article ref={sheet} className="drone-view" aria-label={drone.name}>
      <BatterySet
        drone={drone}
        editable={batteryEditable && !refreshing}
        target={section === 'pin'}
        onUnavailable={() => setAction('unavailable')}
      >
        <header>
          <h2>{drone.name}</h2>
          <DroneBadge
            drone={drone}
            detailed={drone.unavailableKind !== 'NO_BATTERY' || freeSlots(fleet, drone).length > 0}
          />
          <p>{profile && `${profile.manufacturer} ${profile.model}`}</p>
        </header>
        {place >= 0 && rows.length > 1 && (
          <div className="drone-turn">
            <button type="button" aria-label="Drone trước" onClick={() => go(-1)}>
              <Icon name="chevron_left" />
            </button>
            <button type="button" aria-label="Drone sau" onClick={() => go(1)}>
              <Icon name="chevron_right" />
            </button>
          </div>
        )}
      </BatterySet>
      <div key={drone.id} className="profile-sheet drone-info">
        {editable && (
          <div className="drone-actions">
            <Button variant="outline" icon="edit" onClick={() => navigate(fleetPaths.editDrone(drone.id))}>
              Chỉnh sửa
            </Button>
            {drone.status !== 'unavailable' && (
              <Button variant="outline" onClick={() => setAction('unavailable')}>
                Chuyển Không khả dụng
              </Button>
            )}
            <Button variant="danger-outline" onClick={() => setAction('retire')}>
              Ngưng sử dụng
            </Button>
          </div>
        )}
        {refreshing ? (
          <div className="profile-row">
            <Skeleton rows={4}>Đang tải chi tiết drone</Skeleton>
          </div>
        ) : (
          <>
            <NextStep drone={drone} editable={editable} batteryEditable={batteryEditable} onAction={setAction} />
            <section className="profile-row">
              <h3>Nhiệm vụ đang giữ chỗ</h3>
              {flights.length ? (
                <ul className="drone-lines">
                  {flights.map((flight) => (
                    <li key={`${flight.code}-${flight.number}`}>
                      <div>
                        <p>
                          {manager ? (
                            <Link to={staffPaths.log(flight.code, flight.number)}>{flight.code}</Link>
                          ) : (
                            <b>{flight.code}</b>
                          )}{' '}
                          · Lần {flight.number}
                        </p>
                        <small>{flight.when}</small>
                      </div>
                      <span>{flight.status}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="drone-none">Chưa có nhiệm vụ nào đang giữ chỗ drone này.</p>
              )}
            </section>
            <section className="profile-row">
              <h3>Thông tin</h3>
              <dl className="profile-facts">
                <div>
                  <dt>Serial</dt>
                  <dd>{drone.serial}</dd>
                </div>
                <div>
                  <dt>UAV Profile</dt>
                  <dd>{profile && <Link to={fleetPaths.profile(profile.id)}>{profileLabel(profile)}</Link>}</dd>
                </div>
                <div>
                  <dt>Ngày thêm</dt>
                  <dd>{formatMoment(drone.addedAt)}</dd>
                </div>
              </dl>
            </section>
            <section className="profile-row" data-section="bao-tri" data-target={section === 'bao-tri' || undefined}>
              <div className="drone-title">
                <h3>Bảo trì ({tickets.length})</h3>
                {editable && !open && (
                  <Button variant="outline" icon="build" onClick={startMaintenance}>
                    Bắt đầu bảo trì
                  </Button>
                )}
              </div>
              {tickets.length ? (
                <ul className="drone-lines">
                  {tickets.map((ticket) => (
                    <li key={ticket.id}>
                      <div>
                        <Link
                          to={
                            can('drone:update')
                              ? fleetPaths.maintenance(ticket.id)
                              : fleetPaths.maintenanceView(drone.id, ticket.id)
                          }
                        >
                          {ticket.content}
                        </Link>
                        <small>
                          {formatDay(ticket.startDate)} – {ticket.endDate ? formatDay(ticket.endDate) : 'nay'}
                        </small>
                        <small>
                          Mở: {ticket.openedBy}
                          {ticket.recordedAt && ' · ' + formatMoment(ticket.recordedAt)}
                          {ticket.closedBy && ` · Đóng: ${ticket.closedBy}`}
                        </small>
                      </div>
                      <MaintenanceBadge ticket={ticket} />
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="drone-none">Chưa có phiếu bảo trì nào.</p>
              )}
            </section>
            <History drone={drone} target={section === 'lich-su'} />
          </>
        )}
      </div>
      {action && <DroneActionDialog drone={drone} action={action} onClose={() => setAction(null)} />}
    </article>
  )
}

interface NextStepProps {
  drone: Drone
  editable: boolean
  batteryEditable: boolean
  onAction: (action: DroneAction) => void
}

/** Drone chưa bay được thì nói vì sao và làm gì tiếp, thay vì để người dùng tự tìm. */
function NextStep({ drone, editable, batteryEditable, onAction }: NextStepProps) {
  const navigate = useNavigate()
  const { fleet } = useFleetWork()
  if (drone.status !== 'unavailable') return null
  const open = openTicket(fleet, drone.id)
  const missing = freeSlots(fleet, drone).length
  const title = open
    ? 'Đang bảo trì'
    : !missing && drone.unavailableKind === 'NO_BATTERY'
      ? 'Chờ mở lại'
      : drone.unavailableReason
  const viewerHint =
    open || drone.unavailableKind === 'MAINTENANCE'
      ? 'Drone chưa thể dùng cho nhiệm vụ. Vui lòng chờ Kỹ thuật viên ghi kết quả bảo trì.'
      : missing
        ? `Drone còn thiếu ${missing} pin. Vui lòng chờ Kỹ thuật viên gắn pin và mở lại drone.`
        : 'Drone chưa thể dùng cho nhiệm vụ cho đến khi Kỹ thuật viên mở lại.'
  const editorHint = open
    ? 'Xong việc thì ghi kết quả, drone đủ pin sẽ tự về Sẵn sàng.'
    : missing
      ? batteryEditable
        ? `Còn thiếu ${missing} pin. Gắn đủ pin rồi mở lại drone.`
        : `Còn thiếu ${missing} pin. Bạn không có quyền gắn pin, hãy nhờ người phụ trách pin.`
      : 'Pin đã đủ. Xử lý xong thì mở lại để Manager chọn được drone.'
  return (
    <Notice tone="warning" title={title ?? 'Không khả dụng'} className="mx-4 mb-4 first:mt-4">
      <span className="mt-1 block">{editable ? editorHint : viewerHint}</span>
      {editable && (open || !missing) && (
        <span className="mt-3 block">
          {open ? (
            <Button icon="assignment_turned_in" onClick={() => navigate(fleetPaths.maintenanceResult(open.id))}>
              Ghi kết quả bảo trì
            </Button>
          ) : (
            <Button icon="play_arrow" onClick={() => onAction('reopen')}>
              Mở lại drone
            </Button>
          )}
        </span>
      )}
    </Notice>
  )
}

/** Đổi trạng thái và sửa thông tin gộp thành một dòng thời gian, mới nhất ở trên. */
function History({ drone, target }: { drone: Drone; target: boolean }) {
  const [all, setAll] = useState(target)
  const events = [
    ...drone.history.map((item) => ({
      at: item.at,
      by: item.by,
      what: `${item.from === 'new' ? 'Thêm mới' : droneStatusLabels[item.from]} → ${droneStatusLabels[item.to]}`,
      note: item.reason,
    })),
    ...drone.changes.map((item) => ({
      at: item.at,
      by: item.by,
      what: `${item.from} → ${item.to}`,
      note: `Sửa ${item.field}`,
    })),
  ].sort((a, b) => b.at.localeCompare(a.at))
  return (
    <section className="profile-row" data-section="lich-su" data-target={target || undefined}>
      <h3>Lịch sử ({events.length})</h3>
      <ol className="drone-history" aria-label="Lịch sử drone">
        {(all ? events : events.slice(0, shortHistory)).map((item, index) => (
          <li key={index}>
            <p>{item.what}</p>
            {item.note && <small>{item.note}</small>}
            <small>
              {formatMoment(item.at)} · {item.by}
            </small>
          </li>
        ))}
      </ol>
      {!all && events.length > shortHistory && (
        <div>
          <Button variant="outline" onClick={() => setAll(true)}>
            Xem cả {events.length} lần
          </Button>
        </div>
      )}
    </section>
  )
}
