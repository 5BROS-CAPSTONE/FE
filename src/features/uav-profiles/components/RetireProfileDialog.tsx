import { retireProfile } from '@/features/fleet/fleetCommands'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '@/auth/authContext'
import BlockedDialog from '@/features/fleet/components/BlockedDialog'
import { activeDrones } from '@/features/fleet/fleetRules'
import { droneStatusLabels } from '@/features/fleet/labels'
import { fleetPaths } from '@/features/fleet/paths'
import { useFleetWork } from '@/features/fleet/useFleetWork'
import ActionDialog from '@/features/manager/components/ActionDialog'
import { FactRows } from '@/features/requests/components/TicketParts'
import type { UavProfile } from '@/types'

export default function RetireProfileDialog({ profile, onClose }: { profile: UavProfile; onClose: () => void }) {
  const navigate = useNavigate()
  const { can } = useAuth()
  const { drones, act } = useFleetWork()
  const using = profile.using ?? activeDrones({ drones }, profile.id)
  const count = profile.activeDroneCount ?? using.length
  if (count)
    return (
      <BlockedDialog
        title={`Không thể ngưng sử dụng ${profile.model}`}
        action={
          can('drone:read')
            ? { label: 'Đi tới danh sách drone', onClick: () => navigate(`${fleetPaths.drones}?profile=${profile.id}`) }
            : undefined
        }
        onClose={onClose}
      >
        Còn {count} drone chưa ngưng sử dụng thuộc profile này.{' '}
        {can('drone:update')
          ? 'Hãy ngưng sử dụng các drone này hoặc đổi UAV Profile cho chúng trước.'
          : 'Liên hệ Kỹ thuật viên để ngưng sử dụng hoặc đổi UAV Profile cho các drone này.'}
        <ul className="mt-2 list-inside list-disc">
          {using.map((drone) => (
            <li key={drone.id}>
              {drone.name} · {drone.serial} · {droneStatusLabels[drone.status]}
            </li>
          ))}
        </ul>
      </BlockedDialog>
    )
  return (
    <ActionDialog
      title={`Ngưng sử dụng ${profile.model}?`}
      description="Profile không bị xóa, các phiên bản và đánh giá cũ vẫn giữ nguyên, nhưng không chọn được khi thêm drone mới."
      confirm="Xác nhận ngưng"
      danger
      onClose={onClose}
      onConfirm={() => act(retireProfile(profile.id), `Đã ngưng sử dụng ${profile.model}.`)}
    >
      <FactRows items={[['Drone thuộc profile', '0']]} />
    </ActionDialog>
  )
}
