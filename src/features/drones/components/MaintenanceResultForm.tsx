import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Button from '@/components/ui/Button'
import { Field } from '@/components/ui/FormFields'
import { inputClass } from '@/components/ui/inputClass'
import Notice from '@/components/ui/Notice'
import Segmented from '@/components/ui/Segmented'
import { finishMaintenance } from '@/features/fleet/fleetCommands'
import { batteryCount, freeSlots, type MaintenanceOutcome } from '@/features/fleet/fleetRules'
import { fleetPaths } from '@/features/fleet/paths'
import { useFleetWork } from '@/features/fleet/useFleetWork'
import { vnDate } from '@/features/requests/dates'
import type { Drone, MaintenanceTicket } from '@/types'

// API nhận số lượng kiểu Integer (32 bit có dấu).
const maxQuantity = 2_147_483_647
const emptyPart = { name: '', code: '', quantity: '1', note: '' }

interface ResultFormProps {
  drone: Drone
  ticket: MaintenanceTicket
  /** Đã nhập gì đó, để lịch khóa lại cho khỏi bấm nhầm mất. */
  onDirty: () => void
  /** Hủy hoặc lưu xong thì về xem phiếu. */
  onClose: () => void
}

/** Ghi kết quả và đóng phiếu bảo trì. */
export default function MaintenanceResultForm({ drone, ticket, onDirty, onClose }: ResultFormProps) {
  const navigate = useNavigate()
  const { fleet, act } = useFleetWork()
  const [form, setForm] = useState<MaintenanceOutcome>(() => ({
    result: null,
    endDate: vnDate(new Date()),
    reason: '',
    note: '',
    parts: [],
  }))
  const [error, setError] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const reasonError =
    form.result === 'NOT_DONE' && !form.reason.trim() ? 'Vui lòng nhập lý do chưa hoàn thành' : undefined
  const today = vnDate(new Date())
  const dateError = !form.endDate
    ? 'Vui lòng chọn ngày kết thúc'
    : form.endDate < ticket.startDate
      ? 'Ngày kết thúc không được trước ngày bắt đầu'
      : form.endDate > today
        ? 'Ngày kết thúc không được ở tương lai'
        : undefined
  const partErrors = form.parts.map(({ name, quantity }) => ({
    name: name.trim() ? undefined : 'Vui lòng nhập tên linh kiện',
    quantity:
      Number(quantity) > maxQuantity
        ? 'Số lượng không được vượt quá 2.147.483.647'
        : Number(quantity) > 0
          ? undefined
          : 'Số lượng phải là số nguyên lớn hơn 0',
  }))
  const set = (patch: Partial<MaintenanceOutcome>) => {
    onDirty()
    setForm((current) => ({ ...current, ...patch }))
  }
  const setPart = (index: number, patch: Partial<typeof emptyPart>) =>
    set({ parts: form.parts.map((part, at) => (at === index ? { ...part, ...patch } : part)) })
  const missing = freeSlots(fleet, drone).length > 0
  const outcome = !form.result
    ? 'Chọn kết quả để biết drone sẽ về trạng thái nào.'
    : form.result === 'NOT_DONE'
      ? 'Drone vẫn Không khả dụng. Xử lý xong thì mở phiếu bảo trì mới hoặc mở lại drone.'
      : missing
        ? `Drone vẫn Không khả dụng vì mới có ${batteryCount(fleet, drone)} pin. Gắn đủ pin rồi mở lại.`
        : `Đủ ${batteryCount(fleet, drone)} pin nên drone về Sẵn sàng ngay.`
  const partInput = (index: number, key: keyof typeof emptyPart, label: string) => {
    const required = key === 'name' || key === 'quantity'
    const problem = required && submitted ? partErrors[index][key] : undefined
    const id = `part-${key}-${index}`
    return (
      <Field label={label} htmlFor={id} required={required} error={problem}>
        <input
          id={id}
          className={inputClass(problem)}
          inputMode={key === 'quantity' ? 'numeric' : undefined}
          maxLength={100}
          value={form.parts[index][key]}
          onChange={(event) => {
            const value = event.target.value
            if (key === 'quantity' && /\D/.test(value)) return
            setPart(index, { [key]: value })
          }}
        />
      </Field>
    )
  }
  return (
    <form
      noValidate
      onSubmit={async (event) => {
        event.preventDefault()
        setSubmitted(true)
        setError('')
        if (reasonError || dateError || partErrors.some((part) => part.name || part.quantity)) {
          event.currentTarget.querySelector<HTMLInputElement>('[aria-invalid="true"]')?.focus()
          return
        }
        setError(
          (await act(
            finishMaintenance(ticket.id, form),
            form.result === 'DONE' && !missing ? `${drone.name} đã sẵn sàng bay.` : 'Đã đóng phiếu bảo trì.',
            undefined,
            // Xong việc mà còn thiếu pin thì việc tiếp theo là gắn pin.
            () => (form.result === 'DONE' && missing ? navigate(fleetPaths.drone(drone.id, 'pin')) : onClose()),
          )) ?? '',
        )
      }}
    >
      <section className="profile-row">
        <h3>Ghi kết quả</h3>
        <div>
          <p className="mb-2 text-sm font-medium">
            Kết quả <span className="text-error">*</span>
          </p>
          <Segmented
            name="maintenance-result"
            label="Kết quả bảo trì"
            value={form.result}
            onChange={(result) => set({ result })}
            options={[
              { value: 'DONE', label: 'Hoàn thành', icon: 'check_circle' },
              { value: 'NOT_DONE', label: 'Chưa hoàn thành', icon: 'pending' },
            ]}
          />
        </div>
        {form.result === 'NOT_DONE' && (
          <Field
            label="Lý do chưa hoàn thành"
            htmlFor="maintenance-reason"
            required
            error={submitted ? reasonError : undefined}
          >
            <textarea
              id="maintenance-reason"
              aria-invalid={submitted && !!reasonError}
              className={inputClass(submitted ? reasonError : undefined)}
              maxLength={500}
              value={form.reason}
              onChange={(event) => set({ reason: event.target.value })}
            />
          </Field>
        )}
        <Field label="Ngày kết thúc" htmlFor="maintenance-end" required error={submitted ? dateError : undefined}>
          <input
            id="maintenance-end"
            type="date"
            aria-invalid={submitted && !!dateError}
            className={inputClass(submitted ? dateError : undefined)}
            min={ticket.startDate}
            max={today}
            value={form.endDate}
            onChange={(event) => set({ endDate: event.target.value })}
          />
        </Field>
        <Field label="Ghi chú" htmlFor="maintenance-note" hint="Không bắt buộc">
          <textarea
            id="maintenance-note"
            className={inputClass()}
            maxLength={500}
            value={form.note}
            onChange={(event) => set({ note: event.target.value })}
          />
        </Field>
      </section>
      <section className="profile-row">
        <h3>Linh kiện thay</h3>
        {form.parts.map((_, index) => (
          <fieldset key={index} className="space-y-3 rounded-lg border border-outline-variant p-4">
            <legend className="px-1 text-sm font-semibold">Linh kiện {index + 1}</legend>
            <div className="grid grid-cols-2 gap-3">
              {partInput(index, 'name', 'Tên linh kiện')}
              {partInput(index, 'quantity', 'Số lượng')}
              {partInput(index, 'code', 'Mã')}
              {partInput(index, 'note', 'Ghi chú')}
            </div>
            <div className="text-right">
              <Button
                variant="danger-outline"
                aria-label={`Xóa linh kiện ${index + 1}`}
                onClick={() => set({ parts: form.parts.filter((_part, at) => at !== index) })}
              >
                Xóa
              </Button>
            </div>
          </fieldset>
        ))}
        <Button variant="outline" icon="add" onClick={() => set({ parts: [...form.parts, emptyPart] })}>
          Thêm linh kiện
        </Button>
      </section>
      <div className="profile-row">
        {error && (
          <Notice tone="error" className="" alert>
            {error}
          </Notice>
        )}
        <Notice className="" tone={form.result === 'DONE' && !missing ? 'success' : 'info'}>
          {outcome} Phiếu đã đóng thì không sửa được nữa.
        </Notice>
        <div className="repair-actions">
          <Button variant="secondary" onClick={onClose}>
            Hủy
          </Button>
          <Button type="submit" icon="save">
            Lưu và đóng phiếu
          </Button>
        </div>
      </div>
    </form>
  )
}
