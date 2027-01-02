import { createDrone, updateDrone } from '@/features/fleet/fleetCommands'
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import Button from '@/components/ui/Button'
import { Field, Select } from '@/components/ui/FormFields'
import { inputClass } from '@/components/ui/inputClass'
import Notice from '@/components/ui/Notice'
import { DroneBadge } from '@/features/fleet/components/FleetBadges'
import FlightImpact from '@/features/fleet/components/FlightImpact'
import { attachedTo, batteryCount, profileLabel } from '@/features/fleet/fleetRules'
import { plannedFlights } from '@/features/fleet/flightImpact'
import { fleetPaths } from '@/features/fleet/paths'
import { useFleetWork } from '@/features/fleet/useFleetWork'
import ActionDialog from '@/features/manager/components/ActionDialog'
import { FactRows } from '@/features/requests/components/TicketParts'
import TicketNotFound from '@/features/requests/pages/TicketNotFound'
import type { Drone } from '@/types'
import DroneStage from '../components/DroneStage'
import DroneWorkspace from '../components/DroneWorkspace'
import { poseOf } from '../dronePose'

export default function DroneFormPage() {
  const { id } = useParams()
  const { getDrone, fleet } = useFleetWork()
  const drone = id ? getDrone(id) : undefined
  if (id && (!drone || drone.status === 'retired'))
    return (
      <TicketNotFound
        backTo={fleetPaths.drones}
        title={drone ? 'Drone đã ngưng sử dụng' : 'Không tìm thấy drone'}
        text={drone ? `${drone.name} chỉ còn xem được, không sửa được` : 'Không có drone này'}
      />
    )
  if (!drone && !fleet.profiles.some((p) => p.status === 'active'))
    return (
      <TicketNotFound
        backTo={fleetPaths.profiles}
        title="Chưa thể thêm drone"
        text="Hãy tạo UAV Profile trước khi thêm drone."
      />
    )
  return (
    <DroneWorkspace current={id} editing>
      <div className="drone-view">
        <div className="drone-main">
          <DroneStage
            id={id ?? 'new'}
            pose={drone ? poseOf(drone) : 'waiting'}
            slots={[]}
            label={drone ? undefined : 'Drone mới'}
          />
        </div>
        <DroneForm key={id ?? 'new'} drone={drone} />
      </div>
    </DroneWorkspace>
  )
}

function DroneForm({ drone }: { drone?: Drone }) {
  const navigate = useNavigate()
  const { fleet, requests, getProfile, act } = useFleetWork()
  const active = fleet.profiles.filter((profile) => profile.status === 'active')
  const [form, setForm] = useState({
    name: drone?.name ?? '',
    serial: drone?.serial ?? '',
    profileId: drone?.profileId ?? '',
  })
  const [submitted, setSubmitted] = useState(false)
  const [problem, setProblem] = useState('')
  const [confirming, setConfirming] = useState(false)
  const set = (patch: Partial<typeof form>) => setForm((current) => ({ ...current, ...patch }))

  const profile = getProfile(form.profileId)
  const before = drone && getProfile(drone.profileId)
  const profileChanged = !!drone && form.profileId !== drone.profileId
  const hasBatteries = !!drone && attachedTo(fleet, drone.id).length > 0
  const errors = {
    name: form.name.trim() ? '' : 'Vui lòng nhập tên drone',
    serial: !form.serial.trim()
      ? 'Vui lòng nhập serial'
      : fleet.drones.some(
            (item) => item.id !== drone?.id && item.serial.toLowerCase() === form.serial.trim().toLowerCase(),
          )
        ? 'Serial đã có trong đội drone'
        : '',
    profileId: form.profileId ? '' : 'Vui lòng chọn UAV Profile',
  }
  const errorOf = (key: keyof typeof errors) => (submitted && errors[key]) || undefined

  const changes: [label: string, from: string, to: string][] = [
    ...(drone && form.name.trim() !== drone.name
      ? [['Tên drone', drone.name, form.name.trim()] as [string, string, string]]
      : []),
    ...(profileChanged && before && profile
      ? [['UAV Profile', profileLabel(before), profileLabel(profile)] as [string, string, string]]
      : []),
  ]

  const persist = () =>
    drone
      ? act(updateDrone(drone.id, form), `Đã lưu thay đổi của ${form.name.trim()}.`, undefined, () =>
          navigate(fleetPaths.drone(drone.id)),
        )
      : act(createDrone(form), `Đã thêm ${form.name.trim()}. Gắn pin rồi mở lại để bay.`, undefined, (id) =>
          navigate(fleetPaths.drone(id, 'pin')),
        )
  const save = async () => {
    setSubmitted(true)
    if (Object.values(errors).some(Boolean)) return
    if (!drone) setProblem((await persist()) ?? '')
    else if (changes.length) setConfirming(true)
    else setProblem('Chưa có thay đổi nào để lưu.')
  }

  return (
    <>
      <form
        className="profile-sheet"
        aria-label={drone ? `Chỉnh sửa drone ${drone.name}` : 'Thêm drone'}
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          save()
        }}
      >
        <header>
          <div>
            <h2>{drone ? `Chỉnh sửa drone ${drone.name}` : 'Thêm drone'}</h2>
            {drone ? (
              <DroneBadge drone={drone} detailed />
            ) : (
              <p>Drone mới ở trạng thái Không khả dụng. Gắn pin rồi bấm Mở lại drone.</p>
            )}
          </div>
        </header>
        {problem && (
          <Notice tone="error" alert>
            {problem}
          </Notice>
        )}
        <div className="profile-row">
          <div className="grid gap-4">
            <Field label="Tên drone" htmlFor="drone-name" required error={errorOf('name')}>
              <input
                id="drone-name"
                className={inputClass(errorOf('name'))}
                maxLength={60}
                placeholder="Ví dụ: T20P(4)"
                value={form.name}
                onChange={(event) => set({ name: event.target.value })}
              />
            </Field>
            <Field
              label="Serial"
              htmlFor="drone-serial"
              required
              hint={drone ? 'Không thể sửa serial' : 'Serial không được trùng với drone đã có'}
              error={errorOf('serial')}
            >
              <input
                id="drone-serial"
                className={inputClass(errorOf('serial'))}
                maxLength={60}
                placeholder="Ví dụ: 1581F6T20P0004"
                disabled={!!drone}
                value={form.serial}
                onChange={(event) => set({ serial: event.target.value })}
              />
            </Field>
            <Field
              label="UAV Profile"
              htmlFor="drone-profile"
              required
              error={errorOf('profileId')}
              hint={
                profileChanged && before && profile
                  ? `Đã thay đổi: ${profileLabel(before)} → ${profileLabel(profile)}`
                  : drone
                    ? `Chỉ đổi khi khai báo nhầm dòng drone và drone không còn pin gắn (bộ pin hiện ${batteryCount(fleet, drone)})`
                    : 'Chỉ hiển thị UAV Profile đang hoạt động'
              }
            >
              <Select
                id="drone-profile"
                value={form.profileId}
                disabled={hasBatteries}
                placeholder={drone ? undefined : 'Chọn UAV Profile'}
                error={errorOf('profileId')}
                onChange={(profileId) => set({ profileId })}
                options={active.map((item) => ({ value: item.id, label: profileLabel(item) }))}
              />
            </Field>
          </div>
        </div>
        {profile && (
          <section className="profile-row">
            <h3>Thông số theo {profileLabel(profile)}</h3>
            <FactRows
              items={[
                ['Tải trọng tối đa', `${profile.maxPayloadKg} kg`],
                ['Sức chịu gió tối đa', `${profile.maxWindMs} m/s`],
                ['Thời gian bay', `${profile.maxFlightTimeMin} phút`],
                ['Số pin trên một drone', String(profile.batteriesPerDrone)],
              ]}
            />
          </section>
        )}
        <div className="flex flex-wrap justify-end gap-3 border-t border-outline-variant p-5">
          <Button variant="secondary" onClick={() => navigate(drone ? fleetPaths.drone(drone.id) : fleetPaths.drones)}>
            Hủy
          </Button>
          <Button type="submit" icon="save">
            {drone ? 'Lưu thay đổi' : 'Lưu drone'}
          </Button>
        </div>
      </form>
      {confirming && drone && (
        <ActionDialog
          title={
            profileChanged ? `Xác nhận đổi UAV Profile của ${drone.name}` : `Xác nhận lưu thay đổi của ${drone.name}`
          }
          confirm="Xác nhận lưu"
          onClose={() => setConfirming(false)}
          onConfirm={persist}
        >
          <div>
            <h3 className="mb-2 font-semibold">Thay đổi</h3>
            <FactRows items={changes.map(([label, from, to]) => [label, `${from} → ${to}`])} />
          </div>
          {profileChanged && (
            <>
              <FlightImpact target={'/drones/' + drone.id} flights={plannedFlights(requests, [drone.id])} showEmpty />
              <Notice className="">Drone giữ trạng thái Không khả dụng · {drone.unavailableReason || 'Khác'}.</Notice>
            </>
          )}
        </ActionDialog>
      )}
    </>
  )
}
