import { useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import Button from '@/components/ui/Button'
import { Field, NumberInput, Select } from '@/components/ui/FormFields'
import { inputClass } from '@/components/ui/inputClass'
import Notice from '@/components/ui/Notice'
import PageHeading from '@/components/ui/PageHeading'
import Panel from '@/components/ui/Panel'
import FlightImpact from '@/features/fleet/components/FlightImpact'
import { addBattery, currentSoh, editBatteryProblem, updateBattery } from '@/features/fleet/fleetRules'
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
  const set = (patch: Partial<typeof form>) => setForm((current) => ({ ...current, ...patch }))
  const drone = battery?.droneId ? getDrone(battery.droneId) : undefined
  const capacityChanged = !!battery && Number(form.capacityAh.replace(',', '.')) !== battery.capacityAh
  const back = () => navigate(battery ? fleetPaths.battery(battery.code) : fleetPaths.batteries)
  const save = () =>
    battery
      ? act(
          (draft, actor) => updateBattery(draft, actor, battery.code, form),
          'Đã lưu thay đổi của pin.',
          (draft, actor, affects) => {
            if (affects && drone)
              reviewFlights(draft, actor, [drone.id], `Dung lượng pin của ${drone.name} vừa thay đổi.`)
          },
          () => navigate(fleetPaths.battery(form.code.trim().toUpperCase())),
        )
      : act(
          (draft, actor) => addBattery(draft, actor, form),
          'Đã thêm pin, đang ở trạng thái Chưa gán.',
          undefined,
          (code) => navigate(fleetPaths.battery(code)),
        )
  return (
    <>
      <PageHeading
        crumbs={[
          { label: 'Pin', to: '/pin' },
          ...(battery
            ? [{ label: battery.code, to: `/pin/${encodeURIComponent(battery.code)}` }, { label: 'Sửa' }]
            : [{ label: 'Thêm pin' }]),
        ]}
        title={battery ? `Sửa ${battery.code}` : 'Thêm pin'}
      />
      {error && (
        <Notice tone="error" alert>
          {error}
        </Notice>
      )}
      <form
        className="ticket-layout"
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          setError(save() ?? '')
        }}
      >
        <Panel title="Thông tin pin">
          <div className="grid gap-4 p-5 sm:grid-cols-2">
            <div className={battery ? undefined : 'sm:col-span-2'}>
              <Field label="Mã pin (serial)" htmlFor="battery-code" required hint="Không trùng với pin đã có">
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
              required
              hint={drone ? `Đang gắn vào ${drone.name}, vị trí ${battery?.slot}. Tháo pin mới đổi được.` : undefined}
            >
              <Select
                id="battery-profile"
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
              required
              hint={battery ? undefined : 'Điền sẵn theo UAV Profile'}
            >
              <NumberInput
                id="battery-capacity"
                unit="Ah"
                value={form.capacityAh}
                onChange={(capacityAh) => set({ capacityAh })}
              />
            </Field>
            {!battery && (
              <>
                <Field label="SoH ban đầu" htmlFor="battery-soh" required hint="Pin mới thường là 100%, sửa nếu đã đo">
                  <NumberInput id="battery-soh" unit="%" value={form.soh} onChange={(soh) => set({ soh })} />
                </Field>
                <Field label="Ngày đo SoH" htmlFor="battery-soh-date" required>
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
                <FlightImpact flights={plannedFlights(requests, [drone.id])} />
              </div>
            )}
          </div>
        </Panel>
        <Panel title={battery ? 'Lưu thay đổi' : 'Lưu pin'}>
          <div className="space-y-3 p-5">
            <p className="text-body-sm text-on-surface-variant">
              {battery
                ? `SoH hiện hành ${currentSoh(battery).value}%. Đo lại thì dùng Cập nhật SoH.`
                : 'Pin mới ở trạng thái Chưa gán. Gắn vào drone ở mục Bộ pin của drone.'}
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
