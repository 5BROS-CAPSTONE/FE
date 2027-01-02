import { attachBattery, replaceBattery, detachBattery } from '@/features/fleet/fleetCommands'
import { useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '@/auth/authContext'
import Button from '@/components/ui/Button'
import { Field, Select } from '@/components/ui/FormFields'
import { useReducedMotion } from '@/hooks/useMotion'
import { inputClass } from '@/components/ui/inputClass'
import Notice from '@/components/ui/Notice'
import BlockedDialog from '@/features/fleet/components/BlockedDialog'
import FlightImpact from '@/features/fleet/components/FlightImpact'
import {
  attachedTo,
  batteryCount,
  currentSoh,
  freeSlots,
  isSohExpired,
  spareBatteries,
} from '@/features/fleet/fleetRules'
import { plannedFlights, reviewFlights } from '@/features/fleet/flightImpact'
import { fleetPaths } from '@/features/fleet/paths'
import { useFleetWork } from '@/features/fleet/useFleetWork'
import ActionDialog from '@/features/manager/components/ActionDialog'
import { FactRows } from '@/features/requests/components/TicketParts'
import { formatDay, formatMoment } from '@/features/requests/dates'
import type { Battery, Drone } from '@/types'
import { poseOf, slotsOf } from '../dronePose'
import DroneStage from './DroneStage'

type Dialog = { kind: 'attach' } | { kind: 'replace' | 'detach'; battery: Battery }

const spareLabel = (battery: Battery) =>
  `${battery.code} · ${battery.capacityAh} Ah · SoH ${currentSoh(battery).value}%`

export default function BatterySet({
  drone,
  editable,
  target,
  onUnavailable,
  children,
}: {
  drone: Drone
  editable: boolean
  /** Mở từ thông báo thiếu pin hay từ tab Pin thì nhấp nháy phần này. */
  target?: boolean
  /** Phần đặt đè lên mô hình 3D: tên drone và nút chuyển drone. */
  children?: ReactNode
  /** Mở hộp thoại chuyển Không khả dụng, vì tháo pin cần làm bước đó trước. */
  onUnavailable: () => void
}) {
  const { can } = useAuth()
  const { fleet, refreshing } = useFleetWork()
  const reduced = useReducedMotion()
  const rows = useRef<HTMLUListElement>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const batteries = attachedTo(fleet, drone.id)
  const free = freeSlots(fleet, drone)
  const missing = free.length
  const flying = drone.status === 'in-mission'
  const close = () => setDialog(null)
  const pick = (slot: number) => {
    const battery = batteries.find((item) => item.slot === slot)
    if (battery) {
      setSelected(battery.code === selected ? null : battery.code)
      // Nút Thay, Tháo nằm ở dòng của pin, có thể đang khuất dưới màn.
      rows.current
        ?.querySelector(`[data-row="${slot}"]`)
        ?.scrollIntoView?.({ behavior: reduced ? 'auto' : 'smooth', block: 'nearest' })
    } else if (editable && free.includes(slot)) setDialog({ kind: 'attach' })
  }
  return (
    <div className="drone-main">
      <DroneStage
        id={drone.id}
        pose={poseOf(drone)}
        slots={slotsOf(fleet, drone)}
        selected={batteries.find((item) => item.code === selected)?.slot}
        onPick={pick}
      >
        {children}
      </DroneStage>
      <section data-section="pin" data-target={target || undefined}>
        <div className="drone-title">
          <h3>Bộ pin {batteryCount(fleet, drone)}</h3>
          {editable && (
            <Button variant={missing ? 'primary' : 'outline'} icon="add" onClick={() => setDialog({ kind: 'attach' })}>
              Gắn pin
            </Button>
          )}
        </div>
        <ul ref={rows} className="drone-slots" aria-label="Bộ pin">
          {batteries.map((battery) => {
            const soh = currentSoh(battery)
            const expired = isSohExpired(battery, new Date())
            return (
              <li
                key={battery.code}
                data-row={battery.slot}
                data-expired={expired || undefined}
                data-current={battery.code === selected || undefined}
              >
                <span className="pin-body" data-low={(soh?.value ?? 0) < 65 || undefined}>
                  <i aria-hidden="true" style={{ height: `${soh?.value ?? 0}%` }} />
                  <b>{soh?.value == null ? '—' : `${soh.value}%`}</b>
                </span>
                <div>
                  {can('battery:read') ? (
                    <Link to={fleetPaths.battery(battery.code)}>{battery.code}</Link>
                  ) : (
                    <b>{battery.code}</b>
                  )}
                  <small>
                    Vị trí {battery.slot} · {battery.capacityAh} Ah
                  </small>
                  {battery.attachedAt && <small>Gắn {formatMoment(battery.attachedAt)}</small>}
                  {soh?.date && <small>Đo SoH {formatDay(soh.date)}</small>}
                  {expired && <em>SoH quá hạn</em>}
                </div>
                {editable && (
                  <span>
                    <Button variant="outline" onClick={() => setDialog({ kind: 'replace', battery })}>
                      Thay
                    </Button>
                    <Button variant="danger-outline" onClick={() => setDialog({ kind: 'detach', battery })}>
                      Tháo
                    </Button>
                  </span>
                )}
              </li>
            )
          })}
          {drone.status !== 'retired' &&
            !refreshing &&
            free.map((slot) => (
              <li key={`trong-${slot}`} data-empty>
                <span className="pin-body" />
                <div>
                  <b>Vị trí {slot}</b>
                  <small>Chưa có pin</small>
                </div>
              </li>
            ))}
        </ul>
        {drone.status === 'retired' && !batteries.length && <p className="drone-none">Drone chưa gắn pin nào.</p>}
        {editable && !flying && batteries.length > 0 && drone.status === 'available' && (
          <p className="text-body-sm text-on-surface-variant">
            Thay pin làm được ngay. Tháo pin chỉ khi drone ở trạng thái Không khả dụng.
          </p>
        )}
      </section>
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
          <BlockedDialog title={`Không thể gắn thêm pin cho ${drone.name}`} onClose={close}>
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
            action={
              can('drone:update')
                ? {
                    label: 'Chuyển Không khả dụng',
                    onClick: () => {
                      close()
                      onUnavailable()
                    },
                  }
                : undefined
            }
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
  const { can } = useAuth()
  const { getProfile } = useFleetWork()
  return (
    <BlockedDialog
      title="Không còn pin rảnh"
      action={
        can('battery:create')
          ? { label: 'Thêm pin', onClick: () => navigate(`${fleetPaths.newBattery}?dong=${drone.profileId}`) }
          : undefined
      }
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
      description={`Bộ pin ${batteryCount(fleet, drone)}, còn thiếu ${slots.length} pin.`}
      confirm="Gắn pin"
      disabled={!code}
      onClose={onClose}
      onConfirm={() => act(attachBattery(drone.id, code, Number(slot)), `Đã gắn ${code}.`)}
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
      description="Pin cũ sẽ về trạng thái Chưa gán."
      confirm="Thay pin"
      disabled={!code}
      onClose={onClose}
      onConfirm={() =>
        act(
          replaceBattery(drone.id, battery.code, code, reason),
          `Đã thay ${battery.code} bằng ${code}.`,
          (draft, actor) => reviewFlights(draft, actor, [drone.id], `${drone.name} vừa thay pin.`),
        )
      }
    >
      <FactRows
        items={[
          ['Pin đang thay', battery.code],
          ['Vị trí lắp', `Vị trí ${battery.slot}`],
          ['SoH hiện hành', `${currentSoh(battery).value}%`],
        ]}
      />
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
      <FlightImpact target={'/drones/' + drone.id} flights={plannedFlights(requests, [drone.id])} showEmpty />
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
        act(detachBattery(drone.id, battery.code, reason), `Đã tháo ${battery.code} khỏi ${drone.name}.`)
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
