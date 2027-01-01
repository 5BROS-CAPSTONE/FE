import { createProfile, updateProfile } from '@/features/fleet/fleetCommands'
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Badge } from '@/components/ui/Badge'
import Button from '@/components/ui/Button'
import { Field, FormActionBar, NumberInput } from '@/components/ui/FormFields'
import Icon from '@/components/ui/Icon'
import { inputClass } from '@/components/ui/inputClass'
import Notice from '@/components/ui/Notice'
import FlightImpact from '@/features/fleet/components/FlightImpact'
import { activeDrones } from '@/features/fleet/fleetRules'
import { plannedFlights, reviewFlights } from '@/features/fleet/flightImpact'
import { capabilities, capabilityLabels } from '@/features/fleet/labels'
import { fleetPaths } from '@/features/fleet/paths'
import { useFleetWork } from '@/features/fleet/useFleetWork'
import ActionDialog from '@/features/manager/components/ActionDialog'
import { vnDate } from '@/features/requests/dates'
import { FactRows } from '@/features/requests/components/TicketParts'
import TicketNotFound from '@/features/requests/pages/TicketNotFound'
import type { Capability, UavProfile } from '@/types'
import ProfileWorkspace from '../components/ProfileWorkspace'
import { TempRange, WeightBar } from '../components/SpecVisuals'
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
  batteryEnergyWh: 'Trống nếu hãng không công bố',
  batteriesPerDrone: 'Số viên lắp đồng thời khi bay',
  maxFlightTimeMin: 'Điều kiện không tải',
}

const lock = <Icon name="lock" size={16} className="text-secondary" />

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
  return (
    <ProfileWorkspace current={id} editing>
      <ProfileForm key={id ?? 'new'} profile={profile} />
    </ProfileWorkspace>
  )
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
  const draft = toSpecs(values)
  const valid = (...keys: NumericKey[]) => keys.every((key) => values[key].trim() && !errors[key])
  const weightReady = valid('emptyWeightKg', 'maxPayloadKg', 'mtowKg')
  const tempReady = valid('minTempC', 'maxTempC')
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

  const save = async () => {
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
        (await act(createProfile(toSpecs(values)), `Đã tạo UAV Profile ${values.model.trim()}.`, undefined, (id) =>
          navigate(fleetPaths.profile(id)),
        )) ?? '',
      )
    else if (changes.length) setConfirming(true)
    else setProblem('Chưa có thay đổi nào để lưu.')
  }
  const confirmVersion = (current: UavProfile) =>
    act(
      updateProfile(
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
        label={key === 'mtowKg' ? 'Cất cánh tối đa (MTOW)' : label}
        htmlFor={key}
        required={required}
        hint={
          locked ? (
            `Khóa vì còn ${using.length} drone đang dùng`
          ) : changed ? (
            <Badge tone="success">
              <Icon name="edit" size={14} />
              Đã thay đổi: {original[key] || 'trống'} → {values[key] || 'trống'} {unit}
            </Badge>
          ) : (
            hints[key]
          )
        }
        aside={locked && lock}
        className={changed ? 'ui-field--changed' : ''}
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
  const textField = (key: 'manufacturer' | 'model', label: string, placeholder: string) => (
    <Field label={label} htmlFor={key} required aside={profile && lock} error={errorOf(key)}>
      <input
        id={key}
        className={inputClass(errorOf(key))}
        maxLength={60}
        placeholder={placeholder}
        disabled={!!profile}
        value={values[key]}
        onChange={(event) => set(key)(event.target.value)}
      />
    </Field>
  )
  return (
    <>
      <form
        className="profile-sheet ui-form-layout"
        aria-label={profile ? `Chỉnh sửa ${profile.model}` : 'Tạo UAV Profile'}
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          save()
        }}
      >
        <header>
          <div>
            <h2>{profile ? `Chỉnh sửa ${profile.model}` : 'Tạo UAV Profile'}</h2>
            <p>
              {profile
                ? `Lưu xong sẽ thành phiên bản v${next}, bản v${profile.version} vẫn giữ để xem lại.`
                : 'Nhập theo tài liệu của hãng. Ô có dấu * là bắt buộc.'}
            </p>
          </div>
        </header>
        {problem && (
          <Notice tone="error" alert>
            {problem}
          </Notice>
        )}
        {flights.length > 0 && (
          <Notice tone="warning" title="Lưu thay đổi sẽ ảnh hưởng tới đánh giá DSS">
            {`${flights.length} đánh giá DSS chưa bay đang dùng drone thuộc dòng này sẽ hết hiệu lực và Mission Manager sẽ được thông báo.`}
          </Notice>
        )}
        <section className="profile-row">
          <h3>Định danh</h3>
          <div className="profile-fields">
            {textField('manufacturer', 'Hãng sản xuất', 'Ví dụ: DJI, XAG...')}
            {textField('model', 'Tên model', 'Ví dụ: Agras T40...')}
          </div>
        </section>
        {specGroups.map(({ title, keys }) => (
          <section key={title} className="profile-row">
            <h3>{title}</h3>
            <div>
              <div className="profile-fields">{keys.map(numberField)}</div>
              {keys.includes('mtowKg') && weightReady && <WeightBar {...draft} brief />}
              {keys.includes('minTempC') && tempReady && <TempRange {...draft} />}
            </div>
          </section>
        ))}
        <section className="profile-row">
          <h3>Năng lực *</h3>
          <div>
            <div className="choice-tiles" role="group" aria-label="Năng lực">
              {capabilities.map((item) => (
                <label key={item}>
                  <input type="checkbox" checked={values.capabilities.includes(item)} onChange={() => toggle(item)} />
                  <strong>{capabilityLabels[item]}</strong>
                </label>
              ))}
            </div>
            {submitted && errors.capabilities && (
              <p role="alert" className="mt-2 text-body-sm text-error">
                {errors.capabilities}
              </p>
            )}
          </div>
        </section>
        <section className="profile-row">
          <h3>Nguồn</h3>
          <div className="profile-fields">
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
            <Field label="Ngày truy cập nguồn" htmlFor="sourceDate" error={errorOf('sourceDate')}>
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
        </section>
        {profile && (
          <section className="profile-row">
            <h3>Lý do sửa</h3>
            <input
              id="profile-reason"
              aria-label="Lý do sửa"
              className={inputClass()}
              maxLength={300}
              placeholder="Không bắt buộc. Ví dụ: Cập nhật sức chịu gió theo tài liệu hãng mới"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          </section>
        )}
        <FormActionBar
          status={
            profile ? (
              changes.length ? (
                `Đã đổi ${changes.length} mục`
              ) : (
                'Chưa đổi mục nào'
              )
            ) : (
              <>
                <span>{`${filled}/${requiredKeys.length} trường bắt buộc đã nhập`}</span>
                <span className="draft-progress" aria-hidden="true">
                  <i style={{ width: `${(filled / requiredKeys.length) * 100}%` }} />
                </span>
              </>
            )
          }
        >
          <Button
            variant="secondary"
            onClick={() => navigate(profile ? fleetPaths.profile(profile.id) : fleetPaths.profiles)}
          >
            Hủy
          </Button>
          <Button type="submit" icon={profile ? 'publish' : 'check_circle'}>
            {profile ? 'Lưu thành phiên bản mới' : 'Lưu UAV Profile'}
          </Button>
        </FormActionBar>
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
          <FlightImpact target={'/uav-profiles/' + profile.id} flights={flights} showEmpty />
        </ActionDialog>
      )}
    </>
  )
}
