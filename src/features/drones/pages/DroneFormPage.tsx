import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import Button from '@/components/ui/Button'
import { Field, Select } from '@/components/ui/FormFields'
import { inputClass } from '@/components/ui/inputClass'
import Notice from '@/components/ui/Notice'
import PageHeading from '@/components/ui/PageHeading'
import Panel from '@/components/ui/Panel'
import { DroneBadge } from '@/features/fleet/components/FleetBadges'
import FlightImpact from '@/features/fleet/components/FlightImpact'
import { attachedTo, batteryCount, createDrone, profileLabel, updateDrone } from '@/features/fleet/fleetRules'
import { plannedFlights } from '@/features/fleet/flightImpact'
import { fleetPaths } from '@/features/fleet/paths'
import { useFleetWork } from '@/features/fleet/useFleetWork'
import ActionDialog from '@/features/manager/components/ActionDialog'
import { dronesAt, moveDrone } from '@/features/manager/stationRules'
import { FactRows } from '@/features/requests/components/TicketParts'
import TicketNotFound from '@/features/requests/pages/TicketNotFound'
import type { Drone } from '@/types'

export default function DroneFormPage() {
  const { id } = useParams()
  const { getDrone } = useFleetWork()
  const drone = id ? getDrone(id) : undefined
  if (id && (!drone || drone.status === 'retired'))
    return (
      <TicketNotFound
        backTo={fleetPaths.drones}
        title={drone ? 'Drone đã ngưng sử dụng' : 'Không tìm thấy drone'}
        text={drone ? `${drone.name} chỉ còn xem được, không sửa được` : 'Không có drone này'}
      />
    )
  return <DroneForm key={id ?? 'new'} drone={drone} />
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
  const [stationId, setStationId] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const [problem, setProblem] = useState('')
  const [confirming, setConfirming] = useState(false)
  const set = (patch: Partial<typeof form>) => setForm((current) => ({ ...current, ...patch }))

  const profile = getProfile(form.profileId)
  const before = drone && getProfile(drone.profileId)
  const profileChanged = !!drone && form.profileId !== drone.profileId
  const hasBatteries = !!drone && attachedTo(fleet, drone.id).length > 0
  const home = drone && requests.stations.find((station) => station.id === requests.droneStations[drone.id])
  const open = requests.stations.filter(
    (station) => station.active && dronesAt(requests, station.id).length < station.capacity,
  )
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
      ? act(
          (draft, actor) => updateDrone(draft, actor, drone.id, form),
          `Đã lưu thay đổi của ${form.name.trim()}.`,
          undefined,
          () => navigate(fleetPaths.drone(drone.id)),
        )
      : act(
          (draft, actor) => createDrone(draft, actor, form),
          `Đã thêm ${form.name.trim()}. Gắn pin rồi mở lại để bay.`,
          (draft, actor, id) => {
            if (stationId) moveDrone(draft, actor, { id, name: form.name.trim() }, stationId)
          },
          (id) => navigate(fleetPaths.drone(id, 'pin')),
        )
  const save = () => {
    setSubmitted(true)
    if (Object.values(errors).some(Boolean)) return
    if (!drone) setProblem(persist() ?? '')
    else if (changes.length) setConfirming(true)
    else setProblem('Chưa có thay đổi nào để lưu.')
  }

  return (
    <>
      <PageHeading
        crumbs={[
          { label: 'Danh sách drone', to: '/drones' },
          ...(drone
            ? [{ label: drone.name, to: `/drones/${drone.id}` }, { label: 'Chỉnh sửa' }]
            : [{ label: 'Thêm drone' }]),
        ]}
        title={drone ? `Chỉnh sửa drone ${drone.name}` : 'Thêm drone'}
        badge={drone && <DroneBadge drone={drone} detailed />}
      />
      {problem && (
        <Notice tone="error" alert>
          {problem}
        </Notice>
      )}
      <form
        className="ticket-layout"
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          save()
        }}
      >
        <Panel title="Thông tin drone">
          <div className="grid gap-4 p-5 sm:grid-cols-2">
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
            {drone ? (
              <Field label="Trạm gốc" htmlFor="drone-station" hint="Manager gán, gỡ, chuyển trạm ở mục Trạm drone">
                <input
                  id="drone-station"
                  className={inputClass()}
                  disabled
                  value={home ? `${home.name} · ${home.id}` : 'Chưa gán trạm'}
                />
              </Field>
            ) : (
              <Field
                label="Trạm gốc"
                htmlFor="drone-station"
                hint="Không bắt buộc. Chỉ hiện trạm đang hoạt động còn chỗ. Manager gán, gỡ hoặc chuyển trạm sau ở mục Trạm drone."
              >
                <Select
                  id="drone-station"
                  value={stationId}
                  placeholder="Chưa gán trạm"
                  onChange={setStationId}
                  options={open.map((station) => ({
                    value: station.id,
                    label: `${station.name} (còn ${station.capacity - dronesAt(requests, station.id).length}/${station.capacity} chỗ)`,
                  }))}
                />
              </Field>
            )}
          </div>
        </Panel>
        <aside className="space-y-5 lg:sticky lg:top-24">
          {profile && (
            <Panel title="Thông số theo UAV Profile" aside={profileLabel(profile)}>
              <div className="p-5">
                <FactRows
                  items={[
                    ['Tải trọng tối đa', `${profile.maxPayloadKg} kg`],
                    ['Sức chịu gió tối đa', `${profile.maxWindMs} m/s`],
                    ['Thời gian bay', `${profile.maxFlightTimeMin} phút`],
                    ['Số pin trên một drone', String(profile.batteriesPerDrone)],
                  ]}
                />
              </div>
            </Panel>
          )}
          <Panel title={drone ? 'Lưu thay đổi' : 'Lưu drone'}>
            <div className="space-y-3 p-5">
              {!drone && (
                <Notice className="">
                  Drone mới được lưu ở trạng thái Không khả dụng · Chưa gắn pin. Gắn pin rồi bấm Mở lại drone.
                </Notice>
              )}
              <Button type="submit" icon="save" className="w-full">
                {drone ? 'Lưu thay đổi' : 'Lưu drone'}
              </Button>
              <Button
                variant="secondary"
                className="w-full"
                onClick={() => navigate(drone ? fleetPaths.drone(drone.id) : fleetPaths.drones)}
              >
                Hủy
              </Button>
            </div>
          </Panel>
        </aside>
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
              <FlightImpact flights={plannedFlights(requests, [drone.id])} showEmpty />
              <Notice className="">Drone giữ trạng thái Không khả dụng · Chưa gắn pin.</Notice>
            </>
          )}
        </ActionDialog>
      )}
    </>
  )
}
