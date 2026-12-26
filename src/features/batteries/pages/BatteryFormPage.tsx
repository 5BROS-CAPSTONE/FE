import { addBattery, updateBattery } from '@/features/fleet/fleetCommands'
import { useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import Button from '@/components/ui/Button'
import { Field, NumberInput, Select } from '@/components/ui/FormFields'
import { inputClass } from '@/components/ui/inputClass'
import Notice from '@/components/ui/Notice'
import PageHeading from '@/components/ui/PageHeading'
import Panel from '@/components/ui/Panel'
import FlightImpact from '@/features/fleet/components/FlightImpact'
import { batteryErrors, currentSoh, editBatteryProblem } from '@/features/fleet/fleetRules'
import { plannedFlights, reviewFlights } from '@/features/fleet/flightImpact'
import { fleetPaths } from '@/features/fleet/paths'
import { useFleetWork } from '@/features/fleet/useFleetWork'
import { vnDate } from '@/features/requests/dates'
import TicketNotFound from '@/features/requests/pages/TicketNotFound'
import type { Battery } from '@/types'

export default function BatteryFormPage() {
  const { code } = useParams()
  const { fleet, flying } = useFleetWork()
  const battery = fleet.batteries.find((item) => item.code === code)
  const problem = battery && editBatteryProblem(fleet, battery, flying)
  if (code && (!battery || problem))
    return (
      <TicketNotFound
        backTo={battery ? fleetPaths.battery(battery.code) : fleetPaths.batteries}
        title={battery ? `Chưa sửa ${battery.code} được` : 'Không tìm thấy pin'}
        text={problem || 'Không có pin này'}
      />
    )
  if (!battery && !fleet.profiles.some((p) => p.status === 'active'))
    return (
      <TicketNotFound
        backTo={fleetPaths.profiles}
        title="Chưa thể thêm pin"
        text="Cần có UAV Profile đang hoạt động trước khi thêm pin."
      />
    )
  return <BatteryForm key={code ?? 'new'} battery={battery} />
}

function BatteryForm({ battery }: { battery?: Battery }) {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const { fleet, requests, getDrone, getProfile, act } = useFleetWork()
  const active = fleet.profiles.filter((profile) => profile.status === 'active' || profile.id === battery?.profileId)
  const suggested = active.find((profile) => profile.id === params.get('dong')) ?? active[0]
  const [form, setForm] = useState(() => ({
    code: battery?.code ?? '',
    profileId: battery?.profileId ?? suggested.id,
    capacityAh: String(battery?.capacityAh ?? suggested.batteryCapacityAh),
    soh: '100',
    sohDate: vnDate(new Date()),
  }))
  const [error, setError] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const errors = submitted ? batteryErrors(fleet, form, vnDate(new Date()), battery) : {}
  const set = (patch: Partial<typeof form>) => setForm((current) => ({ ...current, ...patch }))
  const drone = battery?.droneId ? getDrone(battery.droneId) : undefined
  const capacityChanged = !!battery && Number(form.capacityAh.replace(',', '.')) !== battery.capacityAh
  const back = () => navigate(battery ? fleetPaths.battery(battery.code) : fleetPaths.batteries)
  const save = () =>
    battery
      ? act(
          updateBattery(battery.code, form),
          'Đã lưu thay đổi của pin.',
          (draft, actor, affects) => {
            if (affects && drone)
              reviewFlights(draft, actor, [drone.id], `Dung lượng pin của ${drone.name} vừa thay đổi.`)
          },
          () => navigate(fleetPaths.battery(form.code.trim().toUpperCase())),
        )
      : act(addBattery(form), 'Đã thêm pin, đang ở trạng thái Chưa gán.', undefined, (code) =>
          navigate(fleetPaths.battery(code)),
        )
  return (
    <>
      <PageHeading
        crumbs={[
          { label: 'Pin', to: '/pin' },
          ...(battery
            ? [{ label: battery.code, to: `/pin/${encodeURIComponent(battery.code)}` }, { label: 'Chỉnh sửa' }]
            : [{ label: 'Thêm pin' }]),
        ]}
        title={battery ? `Chỉnh sửa pin ${battery.code}` : 'Thêm pin'}
      />
      {error && (
        <Notice tone="error" alert>
          {error}
        </Notice>
      )}
      <form
        className="ticket-layout"
        noValidate
        onSubmit={async (event) => {
          event.preventDefault()
          setSubmitted(true)
          setError('')
          if (Object.keys(batteryErrors(fleet, form, vnDate(new Date()), battery)).length) return
          setError((await save()) ?? '')
        }}
      >
        <Panel title="Thông tin pin">
          <div className="grid gap-4 p-5 sm:grid-cols-2">
            <div className={battery ? undefined : 'sm:col-span-2'}>
              <Field
                label="Mã pin (serial)"
                htmlFor="battery-code"
                error={errors.code}
                required
                hint="Không được trùng"
              >
                <input
                  id="battery-code"
                  className={inputClass()}
                  maxLength={40}
                  placeholder="Ví dụ: PIN-T20P-05"
                  value={form.code}
                  onChange={(event) => set({ code: event.target.value })}
                />
              </Field>
            </div>
            <Field
              label="Dòng drone"
              htmlFor="battery-profile"
              error={errors.profileId}
              required
              hint={
                drone ? `Không đổi được khi pin đang gắn vào drone ${drone.name}, vị trí ${battery?.slot}` : undefined
              }
            >
              <Select
                id="battery-profile"
                error={errors.profileId}
                value={form.profileId}
                disabled={!!drone}
                onChange={(profileId) =>
                  set({
                    profileId,
                    capacityAh: battery ? form.capacityAh : String(getProfile(profileId)?.batteryCapacityAh ?? ''),
                  })
                }
                options={active.map((profile) => ({ value: profile.id, label: profile.model }))}
              />
            </Field>
            <Field
              label="Dung lượng danh định"
              htmlFor="battery-capacity"
              error={errors.capacityAh}
              required
              hint={
                battery
                  ? 'Đổi dung lượng sẽ làm các đánh giá liên quan hết hiệu lực'
                  : 'Điền sẵn theo UAV Profile, sửa nếu pin khác'
              }
            >
              <NumberInput
                id="battery-capacity"
                error={errors.capacityAh}
                unit="Ah"
                value={form.capacityAh}
                onChange={(capacityAh) => set({ capacityAh })}
              />
            </Field>
            {!battery && (
              <>
                <Field
                  label="SoH ban đầu"
                  htmlFor="battery-soh"
                  error={errors.soh}
                  required
                  hint="Gợi ý 100%, Kỹ thuật viên xác nhận"
                >
                  <NumberInput
                    id="battery-soh"
                    error={errors.soh}
                    unit="%"
                    value={form.soh}
                    onChange={(soh) => set({ soh })}
                  />
                </Field>
                <Field label="Ngày đo SoH ban đầu" htmlFor="battery-soh-date" error={errors.sohDate} required>
                  <input
                    id="battery-soh-date"
                    type="date"
                    className={inputClass()}
                    max={vnDate(new Date())}
                    value={form.sohDate}
                    onChange={(event) => set({ sohDate: event.target.value })}
                  />
                </Field>
              </>
            )}
            {capacityChanged && drone && (
              <div className="sm:col-span-2">
                <FlightImpact target={'/drones/' + drone.id} flights={plannedFlights(requests, [drone.id])} />
              </div>
            )}
          </div>
        </Panel>
        <Panel title={battery ? 'Lưu thay đổi' : 'Lưu pin'}>
          <div className="space-y-3 p-5">
            <p className="text-body-sm text-on-surface-variant">
              {battery
                ? `SoH hiện hành ${currentSoh(battery).value}%. Đo lại thì dùng Cập nhật SoH.`
                : 'Pin mới được lưu ở trạng thái Chưa gán. Gắn vào drone ở mục Bộ pin của drone.'}
            </p>
            <Button type="submit" icon="save" className="w-full">
              {battery ? 'Lưu thay đổi' : 'Lưu pin'}
            </Button>
            <Button variant="secondary" className="w-full" onClick={back}>
              Hủy
            </Button>
          </div>
        </Panel>
      </form>
    </>
  )
}
