import { useState } from 'react'
import Button from '@/components/ui/Button'
import { Field, NumberInput, Select } from '@/components/ui/FormFields'
import { inputClass } from '@/components/ui/inputClass'
import Notice from '@/components/ui/Notice'
import Segmented from '@/components/ui/Segmented'
import { formatArea } from '@/features/operations/geometry'
import type { FlightLog, MissionType } from '@/features/requests/types'
import { useSending } from '@/features/requests/useSending'
import { toInputTime, type ResultInput } from '../flightRules'
import type { FlightDrone } from '../preflight'

const materials: Partial<Record<MissionType, { label: string; unit: string }>> = {
  SPRAY: { label: 'Dung dịch đã phun', unit: 'L' },
  IRRIGATE: { label: 'Nước đã tưới', unit: 'L' },
}

interface ResultFormProps {
  log: FlightLog
  type: MissionType | null
  areaHa: number
  drone: FlightDrone
  places: { value: string; label: string }[]
  draft?: ResultInput
  onDraft: (input: ResultInput) => void
  onSave: (input: ResultInput) => string | null | Promise<string | null>
}

export default function ResultForm({ log, type, areaHa, drone, places, draft, onDraft, onSave }: ResultFormProps) {
  const [input, setInput] = useState<ResultInput>(
    () =>
      draft ?? {
        outcome: null,
        landedAt: toInputTime(log.safeAt!),
        landing: places.some((place) => place.value === log.landing) ? log.landing : '',
        areaHa: '',
        material: '',
        summary: '',
        stopReason: '',
        areaNote: '',
        evidence: '',
        batteries: drone.batteries.map(() => ''),
        batteryAt: toInputTime(new Date()),
      },
  )
  const [error, setError] = useState('')
  const { sending, send } = useSending()
  const change = (patch: Partial<ResultInput>) => {
    const next = { ...input, ...patch }
    setInput(next)
    onDraft(next)
    setError('')
  }
  const areaShare = ((Number(input.areaHa.replace(',', '.')) || 0) / (areaHa || 1)) * 100
  const material = type && materials[type]
  const note = (key: 'summary' | 'stopReason' | 'areaNote' | 'evidence', label: string, required = false) => (
    <Field label={label} htmlFor={`result-${key}`} required={required}>
      <textarea
        id={`result-${key}`}
        className={inputClass()}
        maxLength={1000}
        value={input[key]}
        onChange={(event) => change({ [key]: event.target.value })}
      />
    </Field>
  )
  return (
    <form
      noValidate
      className="space-y-6"
      onSubmit={(event) => {
        event.preventDefault()
        send(
          () => onSave(input),
          (problem) => setError(problem ?? ''),
        )
      }}
    >
      <Field label="Kết quả chuyến bay" htmlFor="outcome" required>
        <Segmented
          name="outcome"
          label="Kết quả chuyến bay"
          value={input.outcome}
          options={[
            { value: 'complete', label: 'Hoàn thành', icon: 'check_circle' },
            { value: 'abort', label: 'Dừng giữa chừng', icon: 'front_hand' },
          ]}
          onChange={(outcome) => change({ outcome })}
        />
      </Field>
      {input.outcome === 'abort' && note('stopReason', 'Lý do dừng', true)}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Hạ cánh lúc" htmlFor="landed-at" required>
          <input
            id="landed-at"
            type="datetime-local"
            className={inputClass()}
            value={input.landedAt}
            onChange={(event) => change({ landedAt: event.target.value })}
          />
        </Field>
        <Field label="Nơi hạ cánh thực tế" htmlFor="landing" required>
          <Select
            id="landing"
            value={input.landing}
            placeholder="Chọn nơi hạ cánh"
            options={places}
            onChange={(landing) => change({ landing })}
          />
        </Field>
        <Field label="Diện tích đã làm" htmlFor="done-area" required hint={`Cánh đồng rộng ${formatArea(areaHa)} ha.`}>
          <NumberInput id="done-area" value={input.areaHa} unit="ha" onChange={(value) => change({ areaHa: value })} />
          <div className="preflight-meter" aria-hidden="true">
            <i style={{ width: `${Math.min(100, Math.max(0, areaShare))}%` }} />
          </div>
        </Field>
        {material && (
          <Field label={material.label} htmlFor="material" hint="Để trống nếu chưa đo.">
            <NumberInput
              id="material"
              value={input.material}
              unit={material.unit}
              onChange={(value) => change({ material: value })}
            />
          </Field>
        )}
      </div>
      {note('summary', type === 'SURVEY' ? 'Phần việc và kết quả khảo sát' : 'Phần việc đã làm', true)}
      <div className="grid gap-4 sm:grid-cols-2">
        {note('areaNote', 'Vùng thực tế đã làm')}
        {note('evidence', 'Bằng chứng')}
      </div>
      {drone.batteries.length > 0 && (
        <fieldset>
          <legend className="mb-1 text-sm font-semibold">Pin còn lại sau bay</legend>
          <p className="mb-3 text-body-sm text-on-surface-variant">Để trống nếu chưa đo.</p>
          <div className="grid gap-4 sm:grid-cols-2">
            {drone.batteries.map((name, index) => (
              <Field key={name} label={`Mức pin ${name}`} htmlFor={`after-${index}`}>
                <NumberInput
                  id={`after-${index}`}
                  value={input.batteries[index]}
                  unit="%"
                  step="1"
                  onChange={(value) =>
                    change({ batteries: input.batteries.map((item, position) => (position === index ? value : item)) })
                  }
                />
              </Field>
            ))}
            <Field label="Đo pin lúc" htmlFor="after-at">
              <input
                id="after-at"
                type="datetime-local"
                className={inputClass()}
                value={input.batteryAt}
                onChange={(event) => change({ batteryAt: event.target.value })}
              />
            </Field>
          </div>
        </fieldset>
      )}
      {error && (
        <Notice tone="error" alert className="">
          {error}
        </Notice>
      )}
      <Button type="submit" icon="save" disabled={sending}>
        {sending ? 'Đang gửi…' : 'Lưu kết quả'}
      </Button>
    </form>
  )
}
