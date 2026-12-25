import { retireBattery } from '@/features/fleet/fleetCommands'
import { useNavigate } from 'react-router-dom'
import BlockedDialog from '@/features/fleet/components/BlockedDialog'
import { retireBatteryProblem } from '@/features/fleet/fleetRules'
import { fleetPaths } from '@/features/fleet/paths'
import { useFleetWork } from '@/features/fleet/useFleetWork'
import ActionDialog from '@/features/manager/components/ActionDialog'
import { FactRows } from '@/features/requests/components/TicketParts'
import type { Battery } from '@/types'

export default function RetireBatteryDialog({ battery, onClose }: { battery: Battery; onClose: () => void }) {
  const navigate = useNavigate()
  const { fleet, getProfile, act } = useFleetWork()
  const problem = retireBatteryProblem(fleet, battery)
  const { droneId } = battery
  if (problem)
    return (
      <BlockedDialog
        title={`Không thể ngưng sử dụng ${battery.code}`}
        action={droneId ? { label: 'Mở bộ pin', onClick: () => navigate(fleetPaths.drone(droneId, 'pin')) } : undefined}
        onClose={onClose}
      >
        {problem}
      </BlockedDialog>
    )
  return (
    <ActionDialog
      title={`Ngưng sử dụng ${battery.code}?`}
      description="Pin đã ngưng không gán được nữa và chỉ còn xem."
      confirm="Xác nhận ngưng"
      danger
      onClose={onClose}
      onConfirm={() => act(retireBattery(battery.code), `Đã ngưng sử dụng ${battery.code}.`)}
    >
      <FactRows
        items={[
          ['Mã pin', battery.code],
          ['Dòng drone', getProfile(battery.profileId)?.model],
        ]}
      />
    </ActionDialog>
  )
}
