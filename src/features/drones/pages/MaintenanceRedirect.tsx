import { Navigate, useParams } from 'react-router-dom'
import { fleetPaths } from '@/features/fleet/paths'

/** Đường dẫn cũ của phiếu bảo trì, nay mở ngay trong tab Bảo trì. */
export default function MaintenanceRedirect() {
  const { id, ticket } = useParams()
  return <Navigate to={ticket ? fleetPaths.maintenanceResult(ticket) : fleetPaths.newMaintenance(id)} replace />
}
