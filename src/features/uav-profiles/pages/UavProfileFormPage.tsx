import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import Button from '@/components/ui/Button'
import { Field, NumberInput } from '@/components/ui/FormFields'
import { inputClass } from '@/components/ui/inputClass'
import Notice from '@/components/ui/Notice'
import PageHeading from '@/components/ui/PageHeading'
import Panel from '@/components/ui/Panel'
import FlightImpact from '@/features/fleet/components/FlightImpact'
import { activeDrones, createProfile, updateProfile } from '@/features/fleet/fleetRules'
import { plannedFlights, reviewFlights } from '@/features/fleet/flightImpact'
import { capabilities, capabilityLabels } from '@/features/fleet/labels'
import { fleetPaths } from '@/features/fleet/paths'
import { useFleetWork } from '@/features/fleet/useFleetWork'
import ActionDialog from '@/features/manager/components/ActionDialog'
import { vnDate } from '@/features/requests/dates'
import { FactRows } from '@/features/requests/components/TicketParts'
import TicketNotFound from '@/features/requests/pages/TicketNotFound'
import type { Capability, UavProfile } from '@/types'
import ProfileVersions from '../components/ProfileVersions'
import {
  emptyForm,
  numericFields,
  requiredKeys,
  specGroups,
  toForm,
  toSpecs,
  validate,
  type FieldKey,
  type FormValues,
  type NumericKey,
} from '../profileFields'

const hints: Partial<Record<NumericKey, string>> = {
  batteryEnergyWh: 'Không bắt buộc. Để trống nếu hãng không công bố',
  batteriesPerDrone: 'Số viên lắp đồng thời khi bay',
  maxFlightTimeMin: 'Điều kiện không tải',
}

export default function UavProfileFormPage() {
  const { id } = useParams()
  const { getProfile } = useFleetWork()
  const profile = id ? getProfile(id) : undefined
  if (id && profile?.status !== 'active')
    return (
      <TicketNotFound
        backTo={profile ? fleetPaths.profile(profile.id) : fleetPaths.profiles}
        title={profile ? 'UAV Profile đã ngưng sử dụng' : 'Không tìm thấy UAV Profile'}
        text={profile ? `${profile.model} chỉ còn xem được, không sửa được` : 'Không có profile này'}
      />
    )
  return <ProfileForm key={id ?? 'new'} profile={profile} />
}

function ProfileForm({ profile }: { profile?: UavProfile }) {
  const navigate = useNavigate()
  const { fleet, requests, act } = useFleetWork()
  const original = profile ? toForm(profile) : emptyForm
  const [values, setValues] = useState<FormValues>(original)
  const [reason, setReason] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const [problem, setProblem] = useState('')
  const [confirming, setConfirming] = useState(false)

  const errors = validate(
    values,
    fleet.profiles.filter((item) => item.id !== profile?.id).map((item) => item.model),
  )
  /** Chưa bấm lưu thì chỉ báo lỗi ở ô đã nhập. */
  const errorOf = (key: FieldKey) => (submitted || values[key] !== '' ? errors[key] : undefined)
  const set = (key: FieldKey) => (value: string) => setValues((current) => ({ ...current, [key]: value }))
  const toggle = (item: Capability) =>
    setValues((current) => ({
      ...current,
      capabilities: current.capabilities.includes(item)
        ? current.capabilities.filter((value) => value !== item)
        : [...current.capabilities, item],
    }))
  const using = profile ? activeDrones(fleet, profile.id) : []
  const flights = plannedFlights(
    requests,
    using.map((drone) => drone.id),
  )
  const filled = requiredKeys.filter((key) => values[key].trim()).length
  const percent = Math.round((filled / requiredKeys.length) * 100)
  const ready = !Object.keys(errors).length
  const next = (profile?.version ?? 0) + 1
  const names = (items: Capability[]) =>
    capabilities
      .filter((item) => items.includes(item))
      .map((item) => capabilityLabels[item])
      .join(', ')
  const changes: [label: string, from: string, to: string][] = profile
    ? [
        ...Object.values(numericFields)
          .filter(({ key }) => values[key] !== original[key] && Number(values[key]) !== Number(original[key] || NaN))
          .map(({ key, label, unit }): [string, string, string] => [
            label,
            original[key] ? `${original[key]} ${unit}` : 'Trống',
            values[key] ? `${values[key]} ${unit}` : 'Trống',
          ]),
        ...(names(values.capabilities) !== names(original.capabilities)
          ? [['Năng lực', names(original.capabilities), names(values.capabilities)] as [string, string, string]]
          : []),
        ...(['sourceUrl', 'sourceDate'] as const)
          .filter((key) => values[key].trim() !== original[key])
          .map((key): [string, string, string] => [
            key === 'sourceUrl' ? 'Link nguồn thông số' : 'Ngày truy cập nguồn',
            original[key] || 'Trống',
            values[key] || 'Trống',
          ]),
      ]
    : []

  const save = () => {
    setSubmitted(true)
    const count = Object.keys(errors).length
    if (count) {
      setProblem(`Còn ${count} chỗ cần sửa, đã đánh dấu đỏ bên dưới.`)
      window.scrollTo({ top: 0, behavior: 'smooth' })
      return
    }
    setProblem('')
    if (!profile)
      setProblem(
        act(
          (draft, actor) => createProfile(draft, actor, toSpecs(values)),
          `Đã tạo UAV Profile ${values.model.trim()}.`,
          undefined,
          (id) => navigate(fleetPaths.profile(id)),
        ) ?? '',
      )
    else if (changes.length) setConfirming(true)
    else setProblem('Chưa có thay đổi nào để lưu.')
  }
  const confirmVersion = (current: UavProfile) =>
    act(
      (draft, actor) =>
        updateProfile(
          draft,
          actor,
          current.id,
          toSpecs(values),
          reason.trim() || `Sửa ${changes.map(([label]) => label.toLowerCase()).join(', ')}`,
        ),
      `Đã lưu ${current.model} thành phiên bản v${next}.`,
      (draft, actor) =>
        reviewFlights(
          draft,
          actor,
          using.map((drone) => drone.id),
          `Thông số ${current.model} vừa đổi sang v${next}.`,
        ),
      () => navigate(fleetPaths.profile(current.id)),
    )

  const numberField = (key: NumericKey) => {
    const { label, unit, required, step, sample } = numericFields[key]
    const locked = key === 'batteriesPerDrone' && using.length > 0
    const changed = !!profile && values[key] !== original[key]
    return (
      <Field
        key={key}
        label={label}
        htmlFor={key}
        required={required}
        hint={
          locked
            ? `Không đổi được khi còn ${using.length} drone hoạt động thuộc profile`
            : changed
              ? `Đã thay đổi: ${original[key] || 'trống'} → ${values[key] || 'trống'} ${unit}`
              : hints[key]
        }
        error={errorOf(key)}
      >
        <NumberInput
          id={key}
          unit={unit}
          step={step}
          disabled={locked}
          placeholder={`Ví dụ: ${sample}`}
          value={values[key]}
          error={errorOf(key)}
          onChange={set(key)}
        />
      </Field>
    )
  }
  return (
    <>
      <PageHeading
        crumbs={[
          { label: 'UAV Profile', to: '/uav-profiles' },
          ...(profile
            ? [{ label: profile.model, to: `/uav-profiles/${profile.id}` }, { label: 'Chỉnh sửa' }]
            : [{ label: 'Tạo mới' }]),
        ]}
        title={profile ? `Chỉnh sửa UAV Profile – ${profile.model}` : 'Tạo UAV Profile'}
        subtitle={
          profile
            ? `Phiên bản hiện tại: v${profile.version}`
            : 'Nhập thông số kỹ thuật chuẩn hóa từ tài liệu chính thức của nhà sản xuất.'
        }
      />
      {profile && (
        <Notice tone="warning" title="Lưu thay đổi sẽ ảnh hưởng tới đánh giá DSS">
          Phiên bản v{next} được tạo mới, phiên bản cũ giữ nguyên.{' '}
          {flights.length
            ? `${flights.length} đánh giá DSS chưa bay đang dùng drone thuộc dòng này sẽ hết hiệu lực và Mission Manager sẽ được thông báo.`
            : 'Hiện không có đánh giá DSS nào chưa bay đang dùng drone thuộc dòng này.'}
        </Notice>
      )}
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
        <div className="min-w-0 space-y-5">
          <Panel title="1. Định danh" aside="Tên thương hiệu và tên model chính thức">
            <div className="grid gap-4 p-5 sm:grid-cols-2">
              <Field
                label="Hãng sản xuất"
                htmlFor="manufacturer"
                required
                hint={profile && 'Không sửa hãng và model'}
                error={errorOf('manufacturer')}
              >
                <input
                  id="manufacturer"
                  className={inputClass(errorOf('manufacturer'))}
                  maxLength={60}
                  placeholder="Ví dụ: DJI, XAG, Hylio..."
                  disabled={!!profile}
                  value={values.manufacturer}
                  onChange={(event) => set('manufacturer')(event.target.value)}
                />
              </Field>
              <Field
                label="Tên model"
                htmlFor="model"
                required
                hint={profile ? 'Không sửa hãng và model' : 'Không trùng với dòng đã có'}
                error={errorOf('model')}
              >
                <input
                  id="model"
                  className={inputClass(errorOf('model'))}
                  maxLength={60}
                  placeholder="Ví dụ: Agras T40, P100 Pro..."
                  disabled={!!profile}
                  value={values.model}
                  onChange={(event) => set('model')(event.target.value)}
                />
              </Field>
            </div>
          </Panel>
          {specGroups.map((group, index) => (
            <Panel key={group.title} title={`${index + 2}. ${group.title}`} aside={group.hint}>
              <div className="grid gap-4 p-5 sm:grid-cols-2 sm:[&>:last-child:nth-child(odd)]:col-span-2">
                {group.keys.map(numberField)}
              </div>
            </Panel>
          ))}
          <Panel title="6. Năng lực *" aside="Chọn ít nhất 1 năng lực">
            <div className="space-y-3 p-5">
              {submitted && errors.capabilities && (
                <p role="alert" className="text-body-sm text-error">
                  {errors.capabilities}
                </p>
              )}
              <div className="pick-list" role="group" aria-label="Năng lực">
                {capabilities.map((item) => (
                  <label key={item}>
                    <input type="checkbox" checked={values.capabilities.includes(item)} onChange={() => toggle(item)} />
                    <strong>{capabilityLabels[item]}</strong>
                  </label>
                ))}
              </div>
            </div>
          </Panel>
          <Panel title="7. Nguồn thông số" aside="Không bắt buộc">
            <div className="grid gap-4 p-5 sm:grid-cols-2">
              <Field label="Link nguồn thông số" htmlFor="sourceUrl" error={errorOf('sourceUrl')}>
                <input
                  id="sourceUrl"
                  type="url"
                  className={inputClass(errorOf('sourceUrl'))}
                  maxLength={300}
                  placeholder="https://..."
                  value={values.sourceUrl}
                  onChange={(event) => set('sourceUrl')(event.target.value)}
                />
              </Field>
              <Field
                label="Ngày truy cập nguồn"
                htmlFor="sourceDate"
                hint="Không ở tương lai"
                error={errorOf('sourceDate')}
              >
                <input
                  id="sourceDate"
                  type="date"
                  className={inputClass(errorOf('sourceDate'))}
                  max={vnDate(new Date())}
                  value={values.sourceDate}
                  onChange={(event) => set('sourceDate')(event.target.value)}
                />
              </Field>
            </div>
          </Panel>
          {profile && <ProfileVersions profile={profile} />}
        </div>
        <aside className="space-y-5 lg:sticky lg:top-24">
          <Panel title={profile ? `Phiên bản dự kiến: v${next}` : 'Tổng kết hồ sơ'}>
            <div className="space-y-4 p-5">
              {profile ? (
                <>
                  <Field label="Lý do sửa" htmlFor="profile-reason" hint="Không bắt buộc">
                    <textarea
                      id="profile-reason"
                      className={inputClass()}
                      maxLength={300}
                      placeholder="Ví dụ: Cập nhật sức chịu gió theo tài liệu hãng mới"
                      value={reason}
                      onChange={(event) => setReason(event.target.value)}
                    />
                  </Field>
                </>
              ) : (
                <div>
                  <p className="mb-2 flex justify-between gap-3 text-body-sm">
                    <span>Tiến độ hoàn tất hồ sơ</span>
                    <strong className="font-semibold">{percent}%</strong>
                  </p>
                  <progress
                    className="profile-progress"
                    aria-label="Số ô bắt buộc đã nhập"
                    value={filled}
                    max={requiredKeys.length}
                  />
                  <p className="mt-2 text-body-sm">
                    {filled}/{requiredKeys.length} trường bắt buộc đã nhập
                  </p>
                  <p className="mt-3 text-body-sm">
                    Trạng thái:{' '}
                    {ready
                      ? 'Sẵn sàng tạo hồ sơ'
                      : filled < requiredKeys.length
                        ? 'Còn thiếu thông tin'
                        : 'Còn chỗ cần sửa'}
                  </p>
                  <p className="mt-1 text-body-sm text-on-surface-variant">Sẽ lưu thành phiên bản 1.</p>
                </div>
              )}
              <div className="space-y-3">
                <Button type="submit" icon="save" className="w-full">
                  {profile ? 'Lưu thành phiên bản mới' : 'Lưu UAV Profile'}
                </Button>
                <Button
                  variant="secondary"
                  className="w-full"
                  onClick={() => navigate(profile ? fleetPaths.profile(profile.id) : fleetPaths.profiles)}
                >
                  Hủy
                </Button>
              </div>
            </div>
          </Panel>
        </aside>
      </form>
      {confirming && profile && (
        <ActionDialog
          title={`Xác nhận tạo phiên bản v${next}`}
          description={`Phiên bản v${profile.version} sẽ được giữ nguyên để truy vết.`}
          confirm="Xác nhận lưu"
          onClose={() => setConfirming(false)}
          onConfirm={() => confirmVersion(profile)}
        >
          <h3 className="font-semibold">Thay đổi</h3>
          <ul className="divide-y divide-outline-variant rounded-lg border border-outline-variant">
            {changes.map(([label, from, to]) => (
              <li key={label} className="px-4 py-3 text-body-md">
                <span className="block text-body-sm text-on-surface-variant">{label}</span>
                {from} → <strong className="font-semibold">{to}</strong>
              </li>
            ))}
          </ul>
          <FactRows items={[['Lý do sửa', reason.trim()]]} />
          <FlightImpact flights={flights} showEmpty />
        </ActionDialog>
      )}
    </>
  )
}
