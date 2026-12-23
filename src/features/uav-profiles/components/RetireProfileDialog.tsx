import { useNavigate } from 'react-router-dom'
import { useAuth } from '@/auth/authContext'
import BlockedDialog from '@/features/fleet/components/BlockedDialog'
import { activeDrones, retireProfile } from '@/features/fleet/fleetRules'
import { droneStatusLabels } from '@/features/fleet/labels'
import { fleetPaths } from '@/features/fleet/paths'
import { useFleetWork } from '@/features/fleet/useFleetWork'
import { ConfirmDialog } from '@/features/requests/components/TicketParts'
import type { UavProfile } from '@/types'

export default function RetireProfileDialog({ profile, onClose }: { profile: UavProfile; onClose: () => void }) {
  const navigate = useNavigate()
  const { can } = useAuth()
  const { drones, act } = useFleetWork()
  const using = activeDrones({ drones }, profile.id)
  if (using.length)
    return (
      <BlockedDialog
        title={`Chưa ngưng ${profile.model} được`}
        action={
          can('drone:read')
            ? { label: 'Xem các drone này', onClick: () => navigate(`${fleetPaths.drones}?profile=${profile.id}`) }
            : undefined
        }
        onClose={onClose}
      >
        Còn {using.length} drone đang dùng profile này. Ngưng sử dụng hoặc đổi UAV Profile cho chúng trước.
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
    <ConfirmDialog
      title={`Ngưng sử dụng ${profile.model}?`}
      description="Không có drone nào đang dùng profile này. Profile không bị xóa, các phiên bản và đánh giá cũ vẫn giữ nguyên, nhưng không chọn được khi thêm drone mới."
      confirm="Ngưng sử dụng"
      onClose={onClose}
      onConfirm={() =>
        act((draft, actor) => retireProfile(draft, actor, profile.id), `Đã ngưng sử dụng ${profile.model}.`)
      }
    />
  )
}
