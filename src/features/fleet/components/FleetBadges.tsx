import { Badge } from '@/components/ui/Badge'
import type { Battery, Drone, MaintenanceTicket } from '@/types'
import { formatDay } from '@/features/requests/dates'
import { batteryStatus, currentSoh, isSohExpired } from '../fleetRules'
import {
  batteryStatusLabels,
  batteryStatusTones,
  droneStatusLabels,
  droneStatusTones,
  maintenanceState,
  unavailableLabels,
} from '../labels'

export function DroneBadge({
  drone,
  detailed,
}: {
  drone: Pick<Drone, 'status'> & Partial<Pick<Drone, 'unavailableKind'>>
  detailed?: boolean
}) {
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

/** SoH hiện hành kèm ngày đo; bản đo quá hạn thì báo ngay bên dưới. */
export function SohValue({ battery }: { battery: Battery }) {
  const { value, date } = currentSoh(battery)
  return (
    <>
      {value == null ? 'Chưa đo' : value + '%'}{' '}
      {date && <span className="text-on-surface-variant">· {formatDay(date)}</span>}
      {date && !battery.retired && !battery.retiredAt && isSohExpired(battery, new Date()) && (
        <span className="mt-1 block">
          <Badge tone="warning">SoH quá hạn</Badge>
        </span>
      )}
    </>
  )
}
