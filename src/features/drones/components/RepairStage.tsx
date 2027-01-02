import { Link } from 'react-router-dom'
import { DroneBadge } from '@/features/fleet/components/FleetBadges'
import { batteryCount } from '@/features/fleet/fleetRules'
import { fleetPaths } from '@/features/fleet/paths'
import { useFleetWork } from '@/features/fleet/useFleetWork'
import { formatDay, formatMoment, vnDate } from '@/features/requests/dates'
import type { Drone, MaintenanceTicket } from '@/types'
import { poseOf, slotsOf } from '../dronePose'
import { daysBetween } from '../repairCalendar'
import DroneStage from './DroneStage'

/** Drone của phiếu đang xem, kèm ba bước của phiếu. Chưa chọn drone thì chỉ có mô hình. */
export default function RepairStage({ drone, ticket }: { drone?: Drone; ticket?: MaintenanceTicket }) {
  const { fleet, getProfile } = useFleetWork()
  if (!drone)
    return (
      <div className="drone-main">
        <DroneStage id="chon" pose="waiting" slots={[]} label="Chưa chọn drone" />
      </div>
    )
  const profile = getProfile(drone.profileId)
  return (
    <div className="drone-main">
      <DroneStage id={drone.id} pose={poseOf(drone)} slots={slotsOf(fleet, drone)}>
        <header>
          <h2>{drone.name}</h2>
          <DroneBadge drone={drone} detailed />
          <p>{profile && `${profile.manufacturer} ${profile.model}`}</p>
        </header>
      </DroneStage>
      <section>
        {ticket && <RepairSteps ticket={ticket} />}
        <dl className="profile-facts">
          <div>
            <dt>Serial</dt>
            <dd>{drone.serial}</dd>
          </div>
          <div>
            <dt>Bộ pin hiện tại</dt>
            <dd>{batteryCount(fleet, drone)}</dd>
          </div>
          <div>
            <dt>Hồ sơ drone</dt>
            <dd>
              <Link to={fleetPaths.drone(drone.id, 'bao-tri')}>Xem {drone.name}</Link>
            </dd>
          </div>
        </dl>
      </section>
    </div>
  )
}

function RepairSteps({ ticket }: { ticket: MaintenanceTicket }) {
  const days = daysBetween(ticket.startDate, ticket.endDate ?? vnDate(new Date()))
  const spent = days ? `${days} ngày` : 'Trong ngày'
  return (
    <ol className="repair-steps" aria-label="Các bước của phiếu">
      <li data-done>
        <b>Mở phiếu</b>
        <small>{formatDay(ticket.startDate)}</small>
        <small>
          {ticket.openedBy}
          {ticket.recordedAt && ' · ' + formatMoment(ticket.recordedAt)}
        </small>
      </li>
      <li data-done={!!ticket.result || undefined} data-now={!ticket.result || undefined}>
        <b>{ticket.result ? 'Thời gian làm' : 'Đang bảo trì'}</b>
        <small>{spent}</small>
      </li>
      <li data-done={!!ticket.result || undefined}>
        <b>Đóng phiếu</b>
        <small>{ticket.endDate ? formatDay(ticket.endDate) : 'Chờ ghi kết quả'}</small>
        {ticket.closedBy && <small>{ticket.closedBy}</small>}
      </li>
    </ol>
  )
}
