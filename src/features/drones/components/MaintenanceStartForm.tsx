import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Button from '@/components/ui/Button'
import { Field, Select } from '@/components/ui/FormFields'
import { inputClass } from '@/components/ui/inputClass'
import Notice from '@/components/ui/Notice'
import FlightImpact from '@/features/fleet/components/FlightImpact'
import { startMaintenance } from '@/features/fleet/fleetCommands'
import { maintenanceErrors, maintenanceProblem } from '@/features/fleet/fleetRules'
import { plannedFlights, releaseFlights } from '@/features/fleet/flightImpact'
import { fleetPaths } from '@/features/fleet/paths'
import { useFleetWork } from '@/features/fleet/useFleetWork'
import { vnDate } from '@/features/requests/dates'
import type { Drone } from '@/types'

interface StartFormProps {
  /** Chưa chọn thì người dùng chọn ngay trong phiếu. */
  drone?: Drone
  onDrone: (id: string) => void
  onClose: () => void
}

/** Mở phiếu bảo trì mới. */
export default function MaintenanceStartForm({ drone, onDrone, onClose }: StartFormProps) {
  const navigate = useNavigate()
  const { fleet, requests, flying, act } = useFleetWork()
  const today = vnDate(new Date())
  const [content, setContent] = useState('')
  const [startDate, setStartDate] = useState(today)
  const [error, setError] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const errors = maintenanceErrors(content, startDate, today)
  const free = fleet.drones.filter((item) => !maintenanceProblem(fleet, item, flying))
  return (
    <form
      className="profile-sheet"
      aria-label="Phiếu bảo trì mới"
      noValidate
      onSubmit={async (event) => {
        event.preventDefault()
        setSubmitted(true)
        setError('')
        if (!drone || errors.content || errors.startDate) return
        setError(
          (await act(
            startMaintenance(drone.id, { content, startDate }),
            `Đã mở phiếu bảo trì cho ${drone.name}.`,
            (draft, actor) => releaseFlights(draft, actor, drone.id, `${drone.name} đang bảo trì.`),
            (ticket) => navigate(fleetPaths.maintenance(ticket), { preventScrollReset: true }),
          )) ?? '',
        )
      }}
    >
      <header>
        <div>
          <h2>Mở phiếu bảo trì</h2>
          <p>Drone chuyển Không khả dụng cho tới khi bạn ghi kết quả.</p>
        </div>
      </header>
      <section className="profile-row">
        <Field
          label="Drone"
          htmlFor="maintenance-drone"
          hint="Không có drone đang bay, đang bảo trì hoặc đã ngưng"
          error={submitted && !drone ? 'Vui lòng chọn drone' : undefined}
          required
        >
          <Select
            id="maintenance-drone"
            value={drone?.id ?? ''}
            placeholder="Chọn drone"
            options={free.map(({ id, name, serial }) => ({ value: id, label: `${name} · ${serial}` }))}
            onChange={onDrone}
          />
        </Field>
        <Field
          label="Nội dung bảo trì"
          htmlFor="maintenance-content"
          error={submitted ? errors.content : undefined}
          required
        >
          <textarea
            id="maintenance-content"
            className={inputClass()}
            maxLength={500}
            placeholder="Ví dụ: Bảo dưỡng định kỳ 200 giờ bay, thay cánh quạt"
            value={content}
            onChange={(event) => setContent(event.target.value)}
          />
        </Field>
        <Field
          label="Ngày bắt đầu"
          htmlFor="maintenance-start"
          error={submitted ? errors.startDate : undefined}
          required
        >
          <input
            id="maintenance-start"
            type="date"
            className={inputClass()}
            max={today}
            value={startDate}
            onChange={(event) => setStartDate(event.target.value)}
          />
        </Field>
      </section>
      <div className="profile-row">
        {drone && (
          <FlightImpact
            target={'/drones/' + drone.id}
            flights={plannedFlights(requests, [drone.id])}
            release
            showEmpty
          />
        )}
        {error && (
          <Notice tone="error" className="" alert>
            {error}
          </Notice>
        )}
        <div className="repair-actions">
          <Button variant="secondary" onClick={onClose}>
            Hủy
          </Button>
          <Button type="submit" icon="build">
            Bắt đầu bảo trì
          </Button>
        </div>
      </div>
    </form>
  )
}
