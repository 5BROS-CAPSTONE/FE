import { useState, type ReactNode } from 'react'
import Button from '@/components/ui/Button'
import { Field, NumberInput } from '@/components/ui/FormFields'
import { inputClass } from '@/components/ui/inputClass'
import Notice from '@/components/ui/Notice'
import FlightImpact from '@/features/fleet/components/FlightImpact'
import { currentSoh } from '@/features/fleet/fleetRules'
import { plannedFlights } from '@/features/fleet/flightImpact'
import { useFleetWork } from '@/features/fleet/useFleetWork'
import { vnDate } from '@/features/requests/dates'
import type { Battery } from '@/types'
import { useSaveSoh } from '../useSaveSoh'

interface SohReadingFormProps {
  battery?: Battery
  onSaved: (message: string) => void
  /** Báo số đang nhập để hình bên cạnh chạy theo; null khi chưa hợp lệ. */
  onDraft?: (value: number | null) => void
  /** Ô chọn pin, khi form không nằm sẵn trong một pin. */
  picker?: ReactNode
  secondary?: ReactNode
}

/** Nhập một bản đo SoH, dùng chung cho màn Pin và trang Cập nhật SoH. */
export default function SohReadingForm({ battery, onSaved, onDraft, picker, secondary }: SohReadingFormProps) {
  const { requests } = useFleetWork()
  const save = useSaveSoh(onSaved)
  const [value, setValue] = useState('')
  const [date, setDate] = useState(() => vnDate(new Date()))
  const [error, setError] = useState('')
  const numberOf = (text: string) => (text.trim() ? Number(text.replace(',', '.')) : NaN)
  const amount = numberOf(value)
  const change = (text: string) => {
    setValue(text)
    const next = numberOf(text)
    onDraft?.(next >= 0 && next <= 100 ? next : null)
  }
  const changes = !!battery?.droneId && !Number.isNaN(amount) && amount !== currentSoh(battery).value
  return (
    <form
      className="soh-form"
      noValidate
      onSubmit={async (event) => {
        event.preventDefault()
        if (!battery) return setError('Vui lòng chọn pin')
        const problem = await save(
          [{ line: 1, serial: battery.code, value: amount, date }],
          'MANUAL',
          `Đã lưu SoH ${amount}% cho ${battery.code}.`,
        )
        setError(problem ?? '')
        if (!problem) change('')
      }}
    >
      {error && (
        <Notice tone="error" alert className="">
          {error}
        </Notice>
      )}
      {picker}
      <div className="soh-fields">
        <Field label="SoH (%)" htmlFor="soh-value" required>
          <NumberInput id="soh-value" unit="%" placeholder="0 đến 100" value={value} onChange={change} />
        </Field>
        <Field label="Ngày đo" htmlFor="soh-date" required>
          <input
            id="soh-date"
            type="date"
            className={inputClass()}
            max={vnDate(new Date())}
            value={date}
            onChange={(event) => setDate(event.target.value)}
          />
        </Field>
      </div>
      {changes && battery.droneId && date >= currentSoh(battery).date && (
        <FlightImpact target={'/drones/' + battery.droneId} flights={plannedFlights(requests, [battery.droneId])} />
      )}
      <div className="flex flex-wrap justify-end gap-3">
        {secondary}
        <Button type="submit" icon="save">
          Lưu bản đo
        </Button>
      </div>
    </form>
  )
}
