import { Navigate, useParams } from 'react-router-dom'
import { useAuth } from '@/auth/authContext'
import PageHeading from '@/components/ui/PageHeading'
import { fleetPaths } from '@/features/fleet/paths'
import { useFleetWork } from '@/features/fleet/useFleetWork'
import TicketNotFound from '@/features/requests/pages/TicketNotFound'
import MaintenanceSheet from '../components/MaintenanceSheet'
import RepairCalendar from '../components/RepairCalendar'
import RepairStage from '../components/RepairStage'

/** Phiếu bảo trì cho người chỉ xem: các lần bảo trì của đúng drone đó. Người làm bảo trì thì vào tab Bảo trì. */
export default function MaintenanceViewPage() {
  const { id = '', ticket: ticketId = '' } = useParams()
  const { can } = useAuth()
  const { fleet, getDrone } = useFleetWork()
  const drone = getDrone(id)
  const tickets = fleet.maintenance.filter((item) => item.droneId === id)
  const ticket = tickets.find((item) => item.id === ticketId)
  if (can('drone:update')) return <Navigate to={fleetPaths.maintenance(ticketId)} replace />
  if (!drone || !ticket)
    return (
      <TicketNotFound
        backTo={fleetPaths.drones}
        title="Không tìm thấy phiếu bảo trì"
        text="Không có phiếu bảo trì này"
      />
    )
  return (
    <>
      <PageHeading
        title="Bảo trì"
        subtitle={`Các lần bảo trì của ${drone.name}.`}
        back={fleetPaths.drone(id, 'bao-tri')}
      />
      <RepairCalendar
        drones={[drone]}
        tickets={tickets}
        current={ticket}
        droneId={id}
        pathOf={(item) => fleetPaths.maintenanceView(id, item.id)}
      />
      <div className="drone-view repair-view">
        <RepairStage drone={drone} ticket={ticket} />
        <MaintenanceSheet key={ticket.id} ticket={ticket} droneName={drone.name} />
      </div>
    </>
  )
}
