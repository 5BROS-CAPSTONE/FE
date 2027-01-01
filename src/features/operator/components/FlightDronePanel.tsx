import { useState } from 'react'
import DroneStage from '@/features/drones/components/DroneStage'
import { slotsOf } from '@/features/drones/dronePose'
import { customerName } from '@/features/manager/common'
import TakeoffMap from '@/features/manager/components/TakeoffMap'
import { landingLabel, sampleAssessment, startPlace, takeoffLabel } from '@/features/manager/planning'
import { FactRows } from '@/features/requests/components/TicketParts'
import { formatDay } from '@/features/requests/dates'
import { useRequests } from '@/features/requests/requestsContext'
import type { FlightLog, MissionTicket } from '@/features/requests/types'
import { useFleet } from '@/store/fleetContext'
import { useFlightDrone } from '../useFlightDrone'
import FlightClock from './FlightClock'

const labelOf = (log: FlightLog) =>
  log.status === 'PLANNED'
    ? 'Trước giờ bay'
    : log.status === 'CANCELLED'
      ? 'Chuyến đã hủy'
      : log.status === 'IN_FLIGHT' && !log.safeAt
        ? 'Đang bay'
        : 'Đã hạ cánh'

/** Drone của chuyến ở dạng 3D, đồng hồ của chuyến và kế hoạch bay. */
export default function FlightDronePanel({ ticket, log }: { ticket: MissionTicket; log: FlightLog }) {
  const { data } = useRequests()
  const { data: fleet, getDrone, getProfile } = useFleet()
  const drone = useFlightDrone(log.droneId)
  const [shownId] = useState(`${ticket.code}-${log.number}`)
  const entry = getDrone(log.droneId)
  const charges = new Map(log.status === 'PLANNED' || !log.safeAt ? log.checks?.[0]?.inputs : [])
  const slots =
    entry && getProfile(entry.profileId)
      ? slotsOf(fleet, entry).map((slot) => {
          const charge = slot.code && charges.get(slot.code)
          return { ...slot, note: slot.filled ? (charge ? `Pin ${charge}` : 'Pin') : undefined }
        })
      : []
  return (
    <div className="drone-main flight-drone">
      <DroneStage
        id={shownId}
        pose={log.status === 'IN_FLIGHT' && !log.safeAt ? 'flying' : 'ready'}
        slots={slots}
        label={labelOf(log)}
      >
        <header>
          <h2>{drone.name}</h2>
          <p>{drone.model}</p>
        </header>
        <FlightClock log={log} />
      </DroneStage>
      <section>
        <div className="flight-plan-title">
          <h3>Kế hoạch bay</h3>
          <small>Phiên bản {log.version}</small>
        </div>
        <FactRows
          items={[
            ['Ngày bay', formatDay(log.date)],
            ['Giờ bay', `${log.start}–${log.end}`],
            ['Xuất phát', startPlace],
            ['Cất cánh', takeoffLabel(log)],
            ['Hạ cánh', landingLabel(log)],
            ['Pin', drone.batteries.join(', ')],
            ['Đánh giá lúc lập', sampleAssessment({ ...log, conditional: null })],
            ['Khách hàng', customerName(data, ticket.customerId)],
            ['Manager', ticket.manager],
          ]}
        />
        <TakeoffMap data={data} ticket={ticket} plan={log} note="Vị trí minh họa, chốt lại tại ruộng." />
      </section>
    </div>
  )
}
