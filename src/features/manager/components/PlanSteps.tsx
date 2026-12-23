import { Field, Select } from '@/components/ui/FormFields'
import Icon from '@/components/ui/Icon'
import Segmented from '@/components/ui/Segmented'
import type { MissionTicket, PlanDraft, RequestsData } from '@/features/requests/types'
import FieldMap, { type MapShape } from '@/features/requests/components/FieldMap'
import {
  fieldPoints,
  pointPosition,
  startModeLabels,
  stationChoices,
  type Alternative,
  type ResourceOption,
} from '../planning'
import { formatDay } from '@/features/requests/dates'
import { shiftLabels } from '@/features/requests/labels'
import Button from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'

const pointOptions = Object.entries(fieldPoints).map(([value, label]) => ({ value, label }))

interface StartStepProps {
  data: RequestsData
  ticket: MissionTicket
  draft: PlanDraft
  onChange: (patch: Partial<PlanDraft>) => void
}

export function StartStep({ data, ticket, draft, onChange }: StartStepProps) {
  const describe = (name: string, distance: number, problem: string) =>
    `${name} · cách ${distance.toLocaleString('vi-VN', { maximumFractionDigits: 1 })} km${problem ? ` · ${problem}` : ''}`
  const takeoffStations = stationChoices(data, ticket, 'TAKEOFF')
  const field = data.fields.find((item) => item.id === ticket.terms.fieldId)
  const takeoff = draft.mode === 'ON_SITE' ? draft.takeoff : ''
  const pin = (place: string, label: string): MapShape[] =>
    fieldPoints[place] ? [{ id: label, label, polygon: [], pin: pointPosition(data, ticket, place) }] : []
  const pins =
    takeoff && takeoff === draft.landing
      ? pin(takeoff, 'Cất và hạ cánh')
      : [...pin(takeoff, 'Cất cánh'), ...pin(draft.landing, 'Hạ cánh')]
  return (
    <div className="space-y-5">
      <Field label="Xuất phát từ" htmlFor="plan-mode">
        <Segmented
          name="plan-mode"
          label="Xuất phát từ"
          value={draft.mode}
          options={[
            { value: 'ON_SITE', label: startModeLabels.ON_SITE, icon: 'agriculture' },
            { value: 'FROM_STATION', label: startModeLabels.FROM_STATION, icon: 'home_pin' },
          ]}
          onChange={(mode) => onChange({ mode })}
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        {draft.mode === 'FROM_STATION' ? (
          <Field label="Trạm xuất phát" htmlFor="plan-station" required>
            <Select
              id="plan-station"
              value={draft.stationId}
              placeholder="Chọn trạm"
              options={takeoffStations.map((station) => ({
                value: station.id,
                label: describe(station.name, station.distance, station.problem),
              }))}
              onChange={(stationId) => onChange({ stationId })}
            />
          </Field>
        ) : (
          <Field label="Điểm cất cánh" htmlFor="plan-takeoff" required>
            <Select
              id="plan-takeoff"
              value={draft.takeoff}
              placeholder="Chọn điểm"
              options={pointOptions}
              onChange={(takeoff) => onChange({ takeoff })}
            />
          </Field>
        )}
        <Field label="Điểm hạ cánh" htmlFor="plan-landing" required>
          <Select
            id="plan-landing"
            value={draft.landing}
            placeholder="Chọn điểm"
            options={[
              ...(draft.mode === 'FROM_STATION'
                ? stationChoices(data, ticket, 'LANDING').map((station) => ({
                    value: `station:${station.id}`,
                    label: describe(station.name, station.distance, station.problem),
                  }))
                : []),
              ...pointOptions,
            ]}
            onChange={(landing) => onChange({ landing })}
          />
        </Field>
      </div>
      {!!field?.polygon.length && pins.length > 0 && (
        <div>
          <FieldMap
            title={`Điểm cất, hạ cánh tại ${field.name}`}
            shapes={[{ id: field.id, label: field.name, polygon: field.polygon }, ...pins]}
          />
          <p className="mt-2 text-body-sm text-on-surface-variant">
            Vị trí minh họa. Operator chốt điểm chính xác tại ruộng.
          </p>
        </div>
      )}
    </div>
  )
}

interface PickListProps {
  name: string
  label: string
  value: string
  options: ResourceOption[]
  onChange: (id: string) => void
}

/** Danh sách chọn một: mục không dùng được vẫn hiện kèm lý do, để biết vì sao không chọn được. */
export function PickList({ name, label, value, options, onChange }: PickListProps) {
  return (
    <div role="radiogroup" aria-label={label} className="pick-list">
      {options.map((option) => (
        <label key={option.id}>
          <input
            type="radio"
            className="sr-only"
            name={name}
            value={option.id}
            checked={option.id === value}
            disabled={!!option.problem}
            onChange={() => onChange(option.id)}
          />
          <Icon name={option.id === value ? 'radio_button_checked' : 'radio_button_unchecked'} size={20} />
          <span className="min-w-0 flex-1">
            <strong>{option.name}</strong>
            {option.detail && <small>{option.detail}</small>}
          </span>
          {option.problem && <Badge>{option.problem}</Badge>}
        </label>
      ))}
    </div>
  )
}

interface AlternativeListProps {
  options: Alternative[]
  onUse: (option: Alternative) => void
  onPropose: (option: Alternative) => void
}

export function AlternativeList({ options, onUse, onPropose }: AlternativeListProps) {
  if (!options.length)
    return (
      <p className="text-body-sm text-on-surface-variant">
        Trong 7 ngày tới chưa có khung giờ nào đủ cả drone và Operator. Hãy đổi điểm xuất phát, hoặc ghi nhận đang chờ.
      </p>
    )
  return (
    <ul className="divide-y divide-outline-variant rounded-lg border border-outline-variant">
      {options.map((option) => (
        <li
          key={`${option.date}-${option.start}`}
          className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
        >
          <span className="min-w-0">
            <strong className="block font-semibold">
              {formatDay(option.date)}, {option.start}–{option.end}
            </strong>
            <small className="text-body-sm text-on-surface-variant">
              {shiftLabels[option.shift]} · {option.drones} drone, {option.operators} Operator trống
            </small>
          </span>
          {option.needsCustomer ? (
            <Button variant="outline" onClick={() => onPropose(option)}>
              Đề xuất với khách
            </Button>
          ) : (
            <Button onClick={() => onUse(option)}>Dùng khung giờ này</Button>
          )}
        </li>
      ))}
    </ul>
  )
}
