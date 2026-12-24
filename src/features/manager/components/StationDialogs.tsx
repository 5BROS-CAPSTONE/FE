import { useState } from 'react'
import { Badge } from '@/components/ui/Badge'
import Button from '@/components/ui/Button'
import DataTable from '@/components/ui/DataTable'
import { Field, Select } from '@/components/ui/FormFields'
import { inputClass } from '@/components/ui/inputClass'
import Notice from '@/components/ui/Notice'
import { ConfirmDialog } from '@/features/requests/components/TicketParts'
import { formatDay } from '@/features/requests/dates'
import { flightStatusLabels } from '@/features/requests/labels'
import { useRequests } from '@/features/requests/requestsContext'
import { problemOf } from '@/features/requests/ticketRules'
import type { Station } from '@/features/requests/types'
import { landingLabel, type DroneResource, type ScheduledLog } from '../planning'
import {
  deactivateStation,
  droneLock,
  dronesAt,
  moveDrones,
  plansNeedingDrone,
  reopenStation,
  stationLogs,
  stationRole,
  type DroneMove,
} from '../stationRules'
import { useDroneResources } from '../useDroneResources'
import ActionDialog from './ActionDialog'

export type StationDialog = 'assign' | 'deactivate' | 'reopen'

interface StationDialogsProps {
  open: StationDialog | null
  station: Station
  onClose: () => void
}

/** Các hộp thoại của trạm, mở được từ danh sách lẫn trang chi tiết. */
export default function StationDialogs({ open, station, onClose }: StationDialogsProps) {
  const { run } = useRequests()
  if (open === 'assign') return <AssignDialog station={station} onClose={onClose} />
  if (open === 'deactivate') return <DeactivateDialog station={station} onClose={onClose} />
  if (open === 'reopen')
    return (
      <ConfirmDialog
        title={`Mở lại ${station.name}?`}
        description="Trạm sẽ chọn được khi lập kế hoạch bay."
        confirm="Mở lại"
        onClose={onClose}
        onConfirm={() => problemOf(run((draft, actor) => reopenStation(draft, actor, station.id), 'Đã mở lại trạm.'))}
      />
    )
  return null
}

/** Gán, gỡ, chuyển nhiều drone một lượt; chỉ áp dụng khi bấm Xác nhận. */
function AssignDialog({ station, onClose }: { station: Station; onClose: () => void }) {
  const { data, run } = useRequests()
  const drones = useDroneResources()
  const [moves, setMoves] = useState<Record<string, string | null>>({})
  const here = drones.filter((drone) => data.droneStations[drone.id] === station.id)
  const free = drones.filter((drone) => !data.droneStations[drone.id])
  const others = data.stations.filter((item) => item.active && item.id !== station.id)
  const list = drones.flatMap((drone): DroneMove[] => (drone.id in moves ? [{ drone, to: moves[drone.id] }] : []))
  const leaving = list.filter((move) => move.to !== station.id).length
  const after = dronesAt(data, station.id).length - leaving + (list.length - leaving)
  const plans = list.flatMap(({ drone }) => plansNeedingDrone(data, drone.id))
  const nameOf = (id: string | null) => others.find((item) => item.id === id)?.name ?? station.name
  const set = (id: string, to: string | null) => setMoves((current) => ({ ...current, [id]: to }))
  const undo = (id: string) =>
    setMoves((current) => Object.fromEntries(Object.entries(current).filter(([key]) => key !== id)))
  const row = (drone: DroneResource) => (
    <span className="min-w-0 flex-1">
      <strong className="block font-semibold">{drone.name}</strong>
      <small className="block text-body-sm text-on-surface-variant">
        {drone.model} · {droneLock(data, drone.id) || drone.problem || 'Sẵn sàng'}
      </small>
    </span>
  )
  return (
    <ActionDialog
      title="Gán, gỡ, chuyển drone"
      description={`${station.name} đang dùng ${dronesAt(data, station.id).length}/${station.capacity} chỗ.`}
      confirm="Xác nhận"
      disabled={!list.length}
      onClose={onClose}
      onConfirm={() =>
        problemOf(run((draft, actor) => moveDrones(draft, actor, list), `Đã cập nhật ${list.length} drone.`))
      }
    >
      <section aria-label="Drone đang ở trạm">
        <h3 className="mb-2 text-sm font-semibold">Drone đang ở trạm</h3>
        {here.length ? (
          <ul className="divide-y divide-outline-variant rounded-lg border border-outline-variant">
            {here.map((drone) => (
              <li key={drone.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                {row(drone)}
                {droneLock(data, drone.id) ? (
                  <Badge>Chưa chuyển được</Badge>
                ) : (
                  <div className="w-full sm:w-52">
                    <Select
                      id={`move-${drone.id}`}
                      label={`Thao tác với ${drone.name}`}
                      value={drone.id in moves ? (moves[drone.id] ?? 'remove') : ''}
                      placeholder="Giữ ở trạm"
                      options={[
                        { value: 'remove', label: 'Gỡ khỏi trạm' },
                        ...others.map((item) => ({ value: item.id, label: `Chuyển tới ${item.name}` })),
                      ]}
                      onChange={(value) => (value ? set(drone.id, value === 'remove' ? null : value) : undo(drone.id))}
                    />
                  </div>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-body-sm text-on-surface-variant">Trạm chưa có drone nào.</p>
        )}
      </section>
      <section aria-label="Drone chưa có trạm">
        <h3 className="mb-2 text-sm font-semibold">Drone chưa có trạm (không tính drone đã ngưng)</h3>
        {free.length ? (
          <ul className="divide-y divide-outline-variant rounded-lg border border-outline-variant">
            {free.map((drone) => (
              <li key={drone.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                {row(drone)}
                <Button
                  variant={drone.id in moves ? 'secondary' : 'outline'}
                  aria-label={`${drone.id in moves ? 'Bỏ gán' : 'Gán'} ${drone.name}`}
                  onClick={() => (drone.id in moves ? undo(drone.id) : set(drone.id, station.id))}
                >
                  {drone.id in moves ? 'Bỏ gán' : 'Gán'}
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-body-sm text-on-surface-variant">Mọi drone đều đã có trạm.</p>
        )}
      </section>
      <div role="status" className="rounded-lg bg-surface-container-low px-4 py-3 text-body-sm">
        {list.length ? (
          <>
            <ul className="space-y-1">
              {list.map(({ drone, to }) => (
                <li key={drone.id}>
                  {drone.name}:{' '}
                  {to === null ? 'gỡ khỏi trạm' : to === station.id ? 'gán vào trạm này' : `chuyển tới ${nameOf(to)}`}
                </li>
              ))}
            </ul>
            <p className="mt-2 font-semibold">
              Sau khi xác nhận: {after}/{station.capacity} chỗ.
            </p>
          </>
        ) : (
          'Chưa chọn thao tác nào.'
        )}
      </div>
      {plans.length > 0 && (
        <Notice tone="warning" className="">
          Chuyến bay {plans.map(({ ticket }) => ticket.code).join(', ')} đang lấy drone từ trạm hiện tại và sẽ cần chọn
          lại drone.
        </Notice>
      )}
    </ActionDialog>
  )
}

function DeactivateDialog({ station, onClose }: { station: Station; onClose: () => void }) {
  const { data, run } = useRequests()
  const drones = useDroneResources()
  const [reason, setReason] = useState('')
  const logs = stationLogs(data, station.id)
  const flying = logs.find(({ log }) => log.status === 'IN_FLIGHT')
  const planned = logs.filter(({ log }) => log.status === 'PLANNED')
  return (
    <ActionDialog
      title={`Ngưng ${station.name}?`}
      description="Trạm đã ngưng không chọn được khi lập kế hoạch. Có thể mở lại sau."
      confirm="Ngưng trạm"
      danger
      disabled={!!flying}
      onClose={onClose}
      onConfirm={() =>
        problemOf(run((draft, actor) => deactivateStation(draft, actor, station.id, reason), 'Đã ngưng trạm.'))
      }
    >
      {flying && (
        <Notice tone="error" className="" title="Chưa ngưng được">
          Nhiệm vụ {flying.ticket.code} đang bay bằng{' '}
          {drones.find((drone) => drone.id === flying.log.droneId)?.name ?? flying.log.droneId}, hạ cánh tại{' '}
          {landingLabel(data, flying.log)}. Chờ chuyến bay kết thúc.
        </Notice>
      )}
      {planned.length > 0 && (
        <div>
          <p className="mb-2 text-body-sm">{planned.length} chuyến chưa bay sẽ phải lập lại kế hoạch:</p>
          <div className="rounded-lg border border-outline-variant">
            <AffectedPlans logs={planned} stationId={station.id} />
          </div>
        </div>
      )}
      <Field label="Lý do ngưng" htmlFor="station-stop-reason" required>
        <textarea
          id="station-stop-reason"
          className={inputClass()}
          maxLength={500}
          placeholder="Ví dụ: Bảo trì tủ sạc, mất điện kéo dài…"
          value={reason}
          onChange={(event) => setReason(event.target.value)}
        />
      </Field>
    </ActionDialog>
  )
}

/** Các chuyến bị ảnh hưởng khi trạm thay đổi. */
export function AffectedPlans({ logs, stationId }: { logs: ScheduledLog[]; stationId: string }) {
  return (
    <DataTable
      label="Chuyến bay bị ảnh hưởng"
      rows={logs}
      keyOf={({ ticket, log }) => `${ticket.code}-${log.number}`}
      columns={[
        { label: 'Nhiệm vụ', cell: ({ ticket, log }) => `${ticket.code} · Chuyến ${log.number}` },
        { label: 'Ngày bay', cell: ({ log }) => formatDay(log.date) },
        { label: 'Vai trò của trạm', cell: ({ log }) => stationRole(log, stationId) },
        { label: 'Trạng thái', cell: ({ log }) => flightStatusLabels[log.status] },
      ]}
    />
  )
}
