import { Badge } from '@/components/ui/Badge'
import type { Battery, Drone, MaintenanceTicket } from '@/types'
import { batteryStatus } from '../fleetRules'
import {
  batteryStatusLabels,
  batteryStatusTones,
  droneStatusLabels,
  droneStatusTones,
  maintenanceState,
  unavailableLabels,
} from '../labels'

export function DroneBadge({ drone, detailed }: { drone: Drone; detailed?: boolean }) {
  return (
    <Badge tone={droneStatusTones[drone.status]}>
      {droneStatusLabels[drone.status]}
      {detailed && drone.status === 'unavailable' && drone.unavailableKind
        ? ` · ${unavailableLabels[drone.unavailableKind]}`
        : ''}
    </Badge>
  )
}

export function BatteryBadge({ battery }: { battery: Battery }) {
  const status = batteryStatus(battery)
  return <Badge tone={batteryStatusTones[status]}>{batteryStatusLabels[status]}</Badge>
}

export function MaintenanceBadge({ ticket }: { ticket: MaintenanceTicket }) {
  const { label, tone } = maintenanceState(ticket)
  return <Badge tone={tone}>{label}</Badge>
}
