import { useState, type ReactNode } from 'react'
import Button from '@/components/ui/Button'
import { Field, NumberInput } from '@/components/ui/FormFields'
import Icon from '@/components/ui/Icon'
import { inputClass } from '@/components/ui/inputClass'
import Notice from '@/components/ui/Notice'
import Segmented from '@/components/ui/Segmented'
import { toInputTime, type CheckInput } from '../flightRules'
import type { PreflightCheck } from '@/features/requests/types'
import { useSending } from '@/features/requests/useSending'
import { readingMinutes, type FlightDrone } from '../preflight'

const measured = 'Tự đo tại ruộng'
const sample = { wind: '3.2', rain: 'no', temperature: '31.5', source: 'Số liệu mẫu' } as const

interface PreflightFormProps {
  drone: FlightDrone
  /** Số đo trước còn hiệu lực: điền sẵn để sửa và phải nêu lý do. */
  current: PreflightCheck | null
  draft?: CheckInput
  onDraft: (input: CheckInput) => void
  onSave: (input: CheckInput) => string | null | Promise<string | null>
  onCancel?: () => void
}

export default function PreflightForm({ drone, current, draft, onDraft, onSave, onCancel }: PreflightFormProps) {
  const [input, setInput] = useState<CheckInput>(() => {
    if (draft) return draft
    const now = toInputTime(new Date())
    return {
      batteries: drone.batteries.map(() => ''),
      batteryAt: now,
      wind: '',
      rain: null,
      temperature: '',
      rainfall: '',
      weatherAt: now,
      source: measured,
      droneConfirmed: false,
      ready: false,
      correction: '',
      ...current?.entered,
    }
  })
  const [error, setError] = useState('')
  const { sending, send } = useSending()
  const change = (patch: Partial<CheckInput>) => {
    const next = { ...input, ...patch }
    setInput(next)
    onDraft(next)
    setError('')
  }
  const batteriesDone = input.batteries.every((value) => value.trim()) && !!input.batteryAt
  const weatherDone = !!input.wind.trim() && !!input.rain && !!input.weatherAt
  const droneDone = input.droneConfirmed && input.ready
  const finished = [batteriesDone, weatherDone, droneDone].filter(Boolean).length
  const edited = input.source === measured ? measured : 'Số liệu mẫu, đã sửa'
  return (
    <form
      noValidate
      className="preflight"
      onSubmit={(event) => {
        event.preventDefault()
        send(
          () => onSave(input),
          (problem) => setError(problem ?? ''),
        )
      }}
    >
      <p className="text-body-md">Số đo dùng được trong {readingMinutes} phút, quá hạn thì phải đo lại.</p>
      <fieldset className="preflight-part" data-done={batteriesDone || undefined}>
        <PartTitle number={1} done={batteriesDone}>
          Pin đang gắn trên {drone.name}
        </PartTitle>
        <div className="grid gap-4 sm:grid-cols-2">
          {drone.batteries.map((name, index) => (
            <Field key={name} label={`Mức pin ${name}`} htmlFor={`battery-${index}`} required>
              <NumberInput
                id={`battery-${index}`}
                value={input.batteries[index]}
                unit="%"
                step="1"
                onChange={(value) =>
                  change({ batteries: input.batteries.map((item, position) => (position === index ? value : item)) })
                }
              />
              <Meter value={input.batteries[index]} max={100} />
            </Field>
          ))}
          <Field label="Đo pin lúc" htmlFor="battery-at" required>
            <input
              id="battery-at"
              type="datetime-local"
              className={inputClass()}
              value={input.batteryAt}
              onChange={(event) => change({ batteryAt: event.target.value })}
            />
          </Field>
        </div>
      </fieldset>
      <fieldset className="preflight-part" data-done={weatherDone || undefined}>
        <PartTitle number={2} done={weatherDone}>
          Thời tiết tại ruộng
        </PartTitle>
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <Button
            type="button"
            variant="outline"
            icon="cloud_download"
            onClick={() => change({ ...sample, weatherAt: toInputTime(new Date()) })}
          >
            Điền thời tiết mẫu
          </Button>
          <span className="text-body-sm text-on-surface-variant">Nguồn: {input.source}</span>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Tốc độ gió" htmlFor="wind" required hint={`Drone chịu gió dưới ${drone.maxWindMs} m/s.`}>
            <NumberInput
              id="wind"
              value={input.wind}
              unit="m/s"
              onChange={(wind) => change({ wind, source: edited })}
            />
            <Meter value={input.wind} max={drone.maxWindMs * 1.5} limit={drone.maxWindMs} />
          </Field>
          <Field label="Mưa" htmlFor="rain" required>
            <Segmented
              name="rain"
              label="Mưa"
              value={input.rain}
              options={[
                { value: 'no', label: 'Không mưa' },
                { value: 'yes', label: 'Có mưa' },
              ]}
              onChange={(rain) => change({ rain, source: edited })}
            />
          </Field>
          {input.rain === 'yes' && (
            <Field label="Lượng mưa" htmlFor="rainfall" hint="Để trống nếu chưa đo.">
              <NumberInput
                id="rainfall"
                value={input.rainfall}
                unit="mm"
                onChange={(rainfall) => change({ rainfall, source: edited })}
              />
            </Field>
          )}
          <Field label="Nhiệt độ" htmlFor="temperature" hint="Để trống nếu chưa đo.">
            <NumberInput
              id="temperature"
              value={input.temperature}
              unit="°C"
              onChange={(temperature) => change({ temperature, source: edited })}
            />
          </Field>
          <Field label="Đo thời tiết lúc" htmlFor="weather-at" required>
            <input
              id="weather-at"
              type="datetime-local"
              className={inputClass()}
              value={input.weatherAt}
              onChange={(event) => change({ weatherAt: event.target.value })}
            />
          </Field>
        </div>
      </fieldset>
      <fieldset className="preflight-part" data-done={droneDone || undefined}>
        <PartTitle number={3} done={droneDone}>
          Tình trạng drone
        </PartTitle>
        <div className="pick-list">
          <label>
            <input
              type="checkbox"
              checked={input.droneConfirmed}
              onChange={(event) => change({ droneConfirmed: event.target.checked })}
            />
            Đúng drone {drone.name} được giao
          </label>
          <label>
            <input
              type="checkbox"
              checked={input.ready}
              onChange={(event) => change({ ready: event.target.checked })}
            />
            Cánh quạt và khu vực cất hạ cánh an toàn, pin đã ngắt sạc
          </label>
        </div>
      </fieldset>
      {current && (
        <Field label="Lý do đo lại" htmlFor="correction" required>
          <textarea
            id="correction"
            className={inputClass()}
            maxLength={500}
            value={input.correction}
            onChange={(event) => change({ correction: event.target.value })}
          />
        </Field>
      )}
      {error && (
        <Notice tone="error" alert className="">
          {error}
        </Notice>
      )}
      <div className="flight-actions">
        <Button type="submit" icon="fact_check" disabled={sending}>
          {sending ? 'Đang gửi…' : 'Lưu và đánh giá'}
        </Button>
        {onCancel && (
          <Button type="button" variant="outline" onClick={onCancel}>
            Giữ số đo cũ
          </Button>
        )}
        <small>Đã xong {finished}/3 phần</small>
      </div>
    </form>
  )
}

function PartTitle({ number, done, children }: { number: number; done: boolean; children: ReactNode }) {
  return (
    <legend>
      <span aria-hidden="true">{done ? <Icon name="check" size={16} /> : number}</span>
      {children}
    </legend>
  )
}

/** Thanh chạy theo số đang nhập. `limit` là giới hạn của drone, chạm tới thì thanh chuyển đỏ. */
function Meter({ value, max, limit }: { value: string; max: number; limit?: number }) {
  const number = Number(value.replace(',', '.')) || 0
  const share = Math.min(100, Math.max(0, (number / max) * 100))
  return (
    <div className="preflight-meter" aria-hidden="true">
      <i style={{ width: `${share}%` }} data-over={(limit !== undefined && number >= limit) || undefined} />
      {limit !== undefined && <b style={{ left: `${(limit / max) * 100}%` }} />}
    </div>
  )
}
