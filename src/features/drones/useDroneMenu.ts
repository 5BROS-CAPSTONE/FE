import { useNavigate } from 'react-router-dom'
import type { MenuItem } from '@/components/ui/RowMenu'
import { useAuth } from '@/auth/authContext'
import { maintenanceProblem, openTicket } from '@/features/fleet/fleetRules'
import { fleetPaths } from '@/features/fleet/paths'
import { useFleetWork } from '@/features/fleet/useFleetWork'
import type { Drone } from '@/types'
import type { DroneAction } from './components/DroneActionDialog'

/** Thao tác làm được với một drone, dùng chung cho danh sách và trang chi tiết. */
export function useDroneMenu(open: (drone: Drone, action: DroneAction) => void) {
  const navigate = useNavigate()
  const { can } = useAuth()
  const { fleet, flying } = useFleetWork()
  return (drone: Drone): MenuItem[] => {
    if (!can('drone:update') || drone.status === 'retired') return []
    const ticket = openTicket(fleet, drone.id)
    return [
      { label: 'Sửa thông tin', onClick: () => navigate(fleetPaths.editDrone(drone.id)) },
      ticket
        ? {
            label: 'Ghi kết quả bảo trì',
            onClick: () => navigate(fleetPaths.maintenanceResult(drone.id, ticket.id)),
          }
        : {
            label: 'Bắt đầu bảo trì',
            onClick: () =>
              maintenanceProblem(fleet, drone, flying)
                ? open(drone, 'maintenance')
                : navigate(fleetPaths.newMaintenance(drone.id)),
          },
      drone.status === 'unavailable'
        ? { label: 'Mở lại', onClick: () => open(drone, 'reopen') }
        : { label: 'Chuyển Không khả dụng', onClick: () => open(drone, 'unavailable') },
      { label: 'Ngưng sử dụng', danger: true, onClick: () => open(drone, 'retire') },
    ]
  }
}
