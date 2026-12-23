import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import Button from '@/components/ui/Button'
import EmptyState from '@/components/ui/EmptyState'
import { Field, Select } from '@/components/ui/FormFields'
import { inputClass } from '@/components/ui/inputClass'
import Notice from '@/components/ui/Notice'
import BlockedDialog from '@/features/fleet/components/BlockedDialog'
import FlightImpact from '@/features/fleet/components/FlightImpact'
import {
  attachBattery,
  attachedTo,
  batteryCount,
  currentSoh,
  detachBattery,
  freeSlots,
  isSohExpired,
  replaceBattery,
  spareBatteries,
} from '@/features/fleet/fleetRules'
import { plannedFlights, reviewFlights } from '@/features/fleet/flightImpact'
import { fleetPaths } from '@/features/fleet/paths'
import { useFleetWork } from '@/features/fleet/useFleetWork'
import ActionDialog from '@/features/manager/components/ActionDialog'
import { formatMoment } from '@/features/requests/dates'
import type { Battery, Drone } from '@/types'

type Dialog = { kind: 'attach' } | { kind: 'replace' | 'detach'; battery: Battery }

const spareLabel = (battery: Battery) =>
  `${battery.code} · ${battery.capacityAh} Ah · SoH ${currentSoh(battery).value}%`

export default function BatterySet({
  drone,
  editable,
  onUnavailable,
}: {
  drone: Drone
  editable: boolean
  /** Mở hộp thoại chuyển Không khả dụng, vì tháo pin cần làm bước đó trước. */
  onUnavailable: () => void
}) {
  const { fleet, getProfile } = useFleetWork()
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const batteries = attachedTo(fleet, drone.id)
  const missing = freeSlots(fleet, drone).length
  const flying = drone.status === 'in-mission'
  const close = () => setDialog(null)
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-body-md">
          Đang gắn <strong className="font-semibold">{batteryCount(fleet, drone)}</strong> pin theo{' '}
          {getProfile(drone.profileId)?.model}
        </p>
        {editable && (
          <Button variant={missing ? 'primary' : 'outline'} icon="add" onClick={() => setDialog({ kind: 'attach' })}>
            Gắn pin
          </Button>
        )}
      </div>
      {batteries.length ? (
        <ul className="divide-y divide-outline-variant border-y border-outline-variant">
          {batteries.map((battery) => (
            <li key={battery.code} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <span className="min-w-0">
                <strong className="block font-semibold">
                  {editable ? (
                    <Link to={fleetPaths.battery(battery.code)} className="text-primary underline">
                      {battery.code}
                    </Link>
                  ) : (
                    battery.code
                  )}
                </strong>
                <small className="text-body-sm text-on-surface-variant">
                  Vị trí {battery.slot} · {battery.capacityAh} Ah · SoH {currentSoh(battery).value}%
                  {isSohExpired(battery, new Date()) && ' (cần đo lại)'}
                  {battery.attachedAt && ` · gắn ${formatMoment(battery.attachedAt)}`}
                </small>
              </span>
              {editable && (
                <span className="flex gap-3">
                  <Button variant="outline" onClick={() => setDialog({ kind: 'replace', battery })}>
                    Thay
                  </Button>
                  <Button variant="danger-outline" onClick={() => setDialog({ kind: 'detach', battery })}>
                    Tháo
                  </Button>
                </span>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState icon="battery_alert" title="Drone chưa gắn pin nào" />
      )}
      {editable && !flying && batteries.length > 0 && drone.status === 'available' && (
        <p className="text-body-sm text-on-surface-variant">
          Thay pin làm được ngay. Muốn tháo hẳn thì chuyển drone sang Không khả dụng trước.
        </p>
      )}
      {dialog && flying && (
        <BlockedDialog title={`${drone.name} đang bay`} onClose={close}>
          Chỉ gắn, thay hoặc tháo pin sau khi chuyến bay kết thúc.
        </BlockedDialog>
      )}
      {dialog?.kind === 'attach' &&
        !flying &&
        (missing ? (
          <AttachDialog drone={drone} onClose={close} />
        ) : (
          <BlockedDialog title="Bộ pin đã đủ" onClose={close}>
            {drone.name} đã đủ {batteryCount(fleet, drone)} pin. Muốn đổi pin khác thì bấm Thay.
          </BlockedDialog>
        ))}
      {dialog?.kind === 'replace' && !flying && (
        <ReplaceDialog drone={drone} battery={dialog.battery} onClose={close} />
      )}
      {dialog?.kind === 'detach' &&
        !flying &&
        (drone.status === 'available' ? (
          <BlockedDialog
            title="Chưa tháo pin được"
            action={{
              label: 'Chuyển Không khả dụng',
              onClick: () => {
                close()
                onUnavailable()
              },
            }}
            onClose={close}
          >
            {drone.name} đang sẵn sàng bay. Chuyển drone sang Không khả dụng trước khi tháo pin.
          </BlockedDialog>
        ) : (
          <DetachDialog drone={drone} battery={dialog.battery} onClose={close} />
        ))}
    </div>
  )
}

function NoSpare({ drone, onClose }: { drone: Drone; onClose: () => void }) {
  const navigate = useNavigate()
  const { getProfile } = useFleetWork()
  return (
    <BlockedDialog
      title="Không còn pin rảnh"
      action={{ label: 'Thêm pin', onClick: () => navigate(`${fleetPaths.newBattery}?dong=${drone.profileId}`) }}
      onClose={onClose}
    >
      Không có pin nào của dòng {getProfile(drone.profileId)?.model} đang ở trạng thái Chưa gán.
    </BlockedDialog>
  )
}

function AttachDialog({ drone, onClose }: { drone: Drone; onClose: () => void }) {
  const { fleet, getProfile, act } = useFleetWork()
  const spare = spareBatteries(fleet, drone.profileId)
  const slots = freeSlots(fleet, drone)
  const [code, setCode] = useState(spare.length === 1 ? spare[0].code : '')
  const [slot, setSlot] = useState(String(slots[0]))
  if (!spare.length) return <NoSpare drone={drone} onClose={onClose} />
  return (
    <ActionDialog
      title={`Gắn pin cho ${drone.name}`}
      description={`Đang có ${batteryCount(fleet, drone)} pin, còn thiếu ${slots.length}.`}
      confirm="Gắn pin"
      onClose={onClose}
      onConfirm={() =>
        act((draft, actor) => attachBattery(draft, actor, drone.id, code, Number(slot)), `Đã gắn ${code}.`)
      }
    >
      <fieldset>
        <legend className="mb-2 text-sm font-medium">Pin chưa gán, dòng {getProfile(drone.profileId)?.model}</legend>
        <div className="pick-list">
          {spare.map((battery) => (
            <label key={battery.code}>
              <input
                type="radio"
                name="spare-battery"
                checked={code === battery.code}
                onChange={() => setCode(battery.code)}
              />
              <span>
                <strong>{battery.code}</strong>
                <small>
                  {battery.capacityAh} Ah · SoH {currentSoh(battery).value}%
                </small>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <Field label="Vị trí lắp" htmlFor="battery-slot" required>
        <Select
          id="battery-slot"
          value={slot}
          onChange={setSlot}
          options={slots.map((item) => ({ value: String(item), label: `Vị trí ${item}` }))}
        />
      </Field>
      <Notice className="">Gắn đủ pin chưa đưa drone về Sẵn sàng ngay, bạn cần bấm Mở lại drone.</Notice>
    </ActionDialog>
  )
}

function ReplaceDialog({ drone, battery, onClose }: { drone: Drone; battery: Battery; onClose: () => void }) {
  const { fleet, requests, act } = useFleetWork()
  const spare = spareBatteries(fleet, drone.profileId)
  const [code, setCode] = useState(spare.length === 1 ? spare[0].code : '')
  const [reason, setReason] = useState('')
  if (!spare.length) return <NoSpare drone={drone} onClose={onClose} />
  return (
    <ActionDialog
      title={`Thay pin ở vị trí ${battery.slot}`}
      description={`Đang gắn ${battery.code}, SoH ${currentSoh(battery).value}%. Pin này sẽ về Chưa gán.`}
      confirm="Thay pin"
      onClose={onClose}
      onConfirm={() =>
        act(
          (draft, actor) => replaceBattery(draft, actor, drone.id, battery.code, code, reason),
          `Đã thay ${battery.code} bằng ${code}.`,
          (draft, actor) => reviewFlights(draft, actor, [drone.id], `${drone.name} vừa thay pin.`),
        )
      }
    >
      <Field label="Pin mới" htmlFor="new-battery" required>
        <Select
          id="new-battery"
          value={code}
          placeholder="Chọn pin"
          onChange={setCode}
          options={spare.map((item) => ({ value: item.code, label: spareLabel(item) }))}
        />
      </Field>
      <Field label="Lý do thay" htmlFor="replace-reason" hint="Không bắt buộc">
        <input
          id="replace-reason"
          className={inputClass()}
          maxLength={200}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
        />
      </Field>
      <FlightImpact flights={plannedFlights(requests, [drone.id])} />
    </ActionDialog>
  )
}

function DetachDialog({ drone, battery, onClose }: { drone: Drone; battery: Battery; onClose: () => void }) {
  const { act } = useFleetWork()
  const [reason, setReason] = useState('')
  return (
    <ActionDialog
      title={`Tháo ${battery.code}?`}
      description={`Pin ở vị trí ${battery.slot} sẽ về Chưa gán, ${drone.name} sẽ thiếu pin.`}
      confirm="Tháo pin"
      danger
      onClose={onClose}
      onConfirm={() =>
        act(
          (draft, actor) => detachBattery(draft, actor, drone.id, battery.code, reason),
          `Đã tháo ${battery.code} khỏi ${drone.name}.`,
        )
      }
    >
      <Field label="Lý do tháo" htmlFor="detach-reason" hint="Không bắt buộc">
        <input
          id="detach-reason"
          className={inputClass()}
          maxLength={200}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
        />
      </Field>
    </ActionDialog>
  )
}
