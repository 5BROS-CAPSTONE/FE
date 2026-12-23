import { useNavigate } from 'react-router-dom'
import BlockedDialog from '@/features/fleet/components/BlockedDialog'
import { retireBattery, retireBatteryProblem } from '@/features/fleet/fleetRules'
import { fleetPaths } from '@/features/fleet/paths'
import { useFleetWork } from '@/features/fleet/useFleetWork'
import { ConfirmDialog } from '@/features/requests/components/TicketParts'
import type { Battery } from '@/types'

export default function RetireBatteryDialog({ battery, onClose }: { battery: Battery; onClose: () => void }) {
  const navigate = useNavigate()
  const { fleet, act } = useFleetWork()
  const problem = retireBatteryProblem(fleet, battery)
  const { droneId } = battery
  if (problem)
    return (
      <BlockedDialog
        title={`Chưa ngưng ${battery.code} được`}
        action={droneId ? { label: 'Mở bộ pin', onClick: () => navigate(fleetPaths.drone(droneId, 'pin')) } : undefined}
        onClose={onClose}
      >
        {problem}
      </BlockedDialog>
    )
  return (
    <ConfirmDialog
      title={`Ngưng sử dụng ${battery.code}?`}
      description="Pin đã ngưng không gắn được nữa và chỉ còn xem lại."
      confirm="Ngưng sử dụng"
      onClose={onClose}
      onConfirm={() =>
        act((draft, actor) => retireBattery(draft, actor, battery.code), `Đã ngưng sử dụng ${battery.code}.`)
      }
    />
  )
}
