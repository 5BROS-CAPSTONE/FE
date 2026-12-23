import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Field } from '@/components/ui/FormFields'
import { inputClass } from '@/components/ui/inputClass'
import BlockedDialog from '@/features/fleet/components/BlockedDialog'
import FlightImpact from '@/features/fleet/components/FlightImpact'
import {
  attachedTo,
  batteryCount,
  maintenanceProblem,
  markUnavailable,
  openTicket,
  reopenDrone,
  reopenProblem,
  retireDrone,
} from '@/features/fleet/fleetRules'
import { leaveStation, plannedFlights, releaseFlights } from '@/features/fleet/flightImpact'
import { unavailableLabels } from '@/features/fleet/labels'
import { fleetPaths } from '@/features/fleet/paths'
import { useFleetWork } from '@/features/fleet/useFleetWork'
import ActionDialog from '@/features/manager/components/ActionDialog'
import { FactRows } from '@/features/requests/components/TicketParts'
import { formatMoment } from '@/features/requests/dates'
import type { Drone } from '@/types'

export type DroneAction = 'unavailable' | 'reopen' | 'retire' | 'maintenance'

interface DroneActionDialogProps {
  drone: Drone
  action: DroneAction
  onClose: () => void
}

/** Mở đúng hộp thoại cho thao tác, chưa làm được thì nói lý do và chỉ chỗ xử lý. */
export default function DroneActionDialog({ drone, action, onClose }: DroneActionDialogProps) {
  const navigate = useNavigate()
  const { fleet, flying, held } = useFleetWork()
  const ticket = openTicket(fleet, drone.id)
  if (flying.includes(drone.id)) {
    const flight = held(drone.id).find(({ log }) => log.status === 'IN_FLIGHT')
    return (
      <BlockedDialog
        title={action === 'maintenance' ? `Chưa bảo trì ${drone.name} được` : `Chưa đổi trạng thái ${drone.name} được`}
        onClose={onClose}
      >
        Drone đang bay{flight && ` nhiệm vụ ${flight.ticket.code}, chuyến ${flight.log.number}`}.{' '}
        {action === 'maintenance'
          ? 'Chỉ bắt đầu bảo trì sau khi chuyến bay kết thúc.'
          : 'Chỉ chuyển sang Không khả dụng hoặc ngưng sử dụng sau khi chuyến bay kết thúc. Trạm gốc cũng chỉ gán, gỡ hoặc chuyển được sau khi lần bay kết thúc.'}
      </BlockedDialog>
    )
  }
  if (ticket && action !== 'unavailable')
    return (
      <BlockedDialog
        title={`${drone.name} đang bảo trì`}
        action={{
          label: 'Ghi kết quả bảo trì',
          onClick: () => navigate(fleetPaths.maintenanceResult(drone.id, ticket.id)),
        }}
        onClose={onClose}
      >
        Phiếu {ticket.id} chưa đóng. Ghi kết quả bảo trì trước, drone đủ pin sẽ tự về Sẵn sàng khi hoàn thành.
      </BlockedDialog>
    )
  if (action === 'maintenance')
    return (
      <BlockedDialog title="Chưa bắt đầu bảo trì được" onClose={onClose}>
        {maintenanceProblem(fleet, drone, flying)}
      </BlockedDialog>
    )
  if (action === 'unavailable') return <UnavailableDialog drone={drone} onClose={onClose} />
  if (action === 'reopen') return <ReopenDialog drone={drone} onClose={onClose} />
  return <RetireDialog drone={drone} onClose={onClose} />
}

function UnavailableDialog({ drone, onClose }: Omit<DroneActionDialogProps, 'action'>) {
  const { requests, act } = useFleetWork()
  const [reason, setReason] = useState('')
  return (
    <ActionDialog
      title={`Chuyển ${drone.name} sang Không khả dụng`}
      description="Dùng khi drone tạm hỏng hoặc chờ linh kiện. Đưa đi bảo trì thì chọn Bắt đầu bảo trì để có phiếu theo dõi."
      confirm="Chuyển sang Không khả dụng"
      onClose={onClose}
      onConfirm={() =>
        act(
          (draft, actor) => markUnavailable(draft, actor, drone.id, reason),
          `${drone.name} đã chuyển sang Không khả dụng.`,
          (draft, actor) => releaseFlights(draft, actor, drone.id, `${drone.name} không khả dụng: ${reason.trim()}.`),
        )
      }
    >
      <Field label="Lý do" htmlFor="unavailable-reason" required hint="Bắt buộc nhập lý do">
        <textarea
          id="unavailable-reason"
          className={inputClass()}
          maxLength={500}
          placeholder="Ví dụ: Gãy cánh quạt số 3, chờ thay"
          value={reason}
          onChange={(event) => setReason(event.target.value)}
        />
      </Field>
      <FlightImpact flights={plannedFlights(requests, [drone.id])} release showEmpty />
    </ActionDialog>
  )
}

function ReopenDialog({ drone, onClose }: Omit<DroneActionDialogProps, 'action'>) {
  const navigate = useNavigate()
  const { fleet, getProfile, act } = useFleetWork()
  const problem = reopenProblem(fleet, drone)
  const since = drone.history.find((item) => item.to === 'unavailable')
  if (problem)
    return (
      <BlockedDialog
        title={`Chưa mở lại ${drone.name} được`}
        action={{ label: 'Đi tới gắn pin', onClick: () => navigate(fleetPaths.drone(drone.id, 'pin')) }}
        onClose={onClose}
      >
        {problem} Drone vẫn ở trạng thái Không khả dụng, gắn đủ pin rồi mở lại.
      </BlockedDialog>
    )
  return (
    <ActionDialog
      title={`Mở lại ${drone.name}?`}
      description="Drone sẽ về Sẵn sàng và Manager chọn được cho chuyến bay mới."
      confirm="Mở lại"
      onClose={onClose}
      onConfirm={() => act((draft, actor) => reopenDrone(draft, actor, drone.id), `${drone.name} đã sẵn sàng bay.`)}
    >
      <FactRows
        items={[
          [
            'Lý do Không khả dụng trước đó',
            `${unavailableLabels[drone.unavailableKind ?? 'OTHER']} – ${drone.unavailableReason ?? ''}`,
          ],
          ['Từ lúc', since && formatMoment(since.at)],
          ['Bộ pin', `${batteryCount(fleet, drone)}, đủ theo ${getProfile(drone.profileId)?.model}`],
        ]}
      />
    </ActionDialog>
  )
}

function RetireDialog({ drone, onClose }: Omit<DroneActionDialogProps, 'action'>) {
  const { fleet, requests, act } = useFleetWork()
  const batteries = attachedTo(fleet, drone.id)
  const station = requests.stations.find((item) => item.id === requests.droneStations[drone.id])
  return (
    <ActionDialog
      title={`Ngưng sử dụng ${drone.name}?`}
      description="Drone không bị xóa, nhưng không dùng lại được và không chọn được cho chuyến bay mới."
      confirm="Ngưng sử dụng"
      danger
      onClose={onClose}
      onConfirm={() =>
        act(
          (draft, actor) => retireDrone(draft, actor, drone.id),
          `Đã ngưng sử dụng ${drone.name}.`,
          (draft, actor) => {
            releaseFlights(draft, actor, drone.id, `${drone.name} đã ngưng sử dụng.`)
            leaveStation(draft, actor, drone)
          },
        )
      }
    >
      <FactRows
        items={[
          [
            'Pin được tháo khỏi drone',
            batteries.length ? `${batteries.map((battery) => battery.code).join(', ')} → Chưa gán` : 'Không có pin',
          ],
          ['Gỡ khỏi trạm gốc', station ? `${station.name} · ${station.id}` : 'Chưa gán trạm'],
        ]}
      />
      <FlightImpact flights={plannedFlights(requests, [drone.id])} release showEmpty />
    </ActionDialog>
  )
}
