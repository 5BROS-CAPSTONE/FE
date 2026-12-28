import { finishMaintenance } from '@/features/fleet/fleetCommands'
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import Button from '@/components/ui/Button'
import { Field } from '@/components/ui/FormFields'
import { inputClass } from '@/components/ui/inputClass'
import Notice from '@/components/ui/Notice'
import PageHeading from '@/components/ui/PageHeading'
import Panel from '@/components/ui/Panel'
import Segmented from '@/components/ui/Segmented'
import { DroneBadge } from '@/features/fleet/components/FleetBadges'
import { batteryCount, freeSlots, type MaintenanceOutcome } from '@/features/fleet/fleetRules'
import { fleetPaths } from '@/features/fleet/paths'
import { useFleetWork } from '@/features/fleet/useFleetWork'
import { FactRows } from '@/features/requests/components/TicketParts'
import { formatDay, vnDate } from '@/features/requests/dates'
import TicketNotFound from '@/features/requests/pages/TicketNotFound'
import type { Drone, MaintenanceTicket } from '@/types'

export default function MaintenanceResultPage() {
  const { id = '', ticket: ticketId } = useParams()
  const { fleet, getDrone } = useFleetWork()
  const drone = getDrone(id)
  const ticket = fleet.maintenance.find((item) => item.id === ticketId && item.droneId === id)
  if (!drone || !ticket || ticket.result)
    return (
      <TicketNotFound
        backTo={drone ? fleetPaths.drone(drone.id, 'bao-tri') : fleetPaths.drones}
        title={ticket?.result ? 'Phiếu đã đóng' : 'Không tìm thấy phiếu bảo trì'}
        text={ticket?.result ? 'Phiếu đã đóng nên không ghi lại kết quả được' : 'Không có phiếu bảo trì này'}
      />
    )
  return <ResultForm key={ticket.id} drone={drone} ticket={ticket} />
}

// API nhận số lượng kiểu Integer (32 bit có dấu).
const maxQuantity = 2_147_483_647
const emptyPart = { name: '', code: '', quantity: '1', note: '' }

function ResultForm({ drone, ticket }: { drone: Drone; ticket: MaintenanceTicket }) {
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
  const partErrors = form.parts.map(({ name, quantity }) => ({
    name: name.trim() ? undefined : 'Vui lòng nhập tên linh kiện',
    quantity:
      Number(quantity) > maxQuantity
        ? 'Số lượng không được vượt quá 2.147.483.647'
        : Number(quantity) > 0
          ? undefined
          : 'Số lượng phải là số nguyên lớn hơn 0',
  }))
  const set = (patch: Partial<MaintenanceOutcome>) => setForm((current) => ({ ...current, ...patch }))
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
    <>
      <PageHeading
        crumbs={[
          { label: 'Danh sách drone', to: '/drones' },
          { label: drone.name, to: `/drones/${drone.id}` },
          { label: 'Ghi kết quả bảo trì' },
        ]}
        title={`Ghi kết quả bảo trì ${drone.name}`}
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
          if (partErrors.some((part) => part.name || part.quantity)) {
            setError('')
            event.currentTarget.querySelector<HTMLInputElement>('[aria-invalid="true"]')?.focus()
            return
          }
          const problem = await act(
            finishMaintenance(ticket.id, form),
            form.result === 'DONE' && !missing ? `${drone.name} đã sẵn sàng bay.` : 'Đã đóng phiếu bảo trì.',
            undefined,
            () => navigate(fleetPaths.drone(drone.id, form.result === 'DONE' && missing ? 'pin' : 'bao-tri')),
          )
          setError(problem ?? '')
          if (problem) window.scrollTo({ top: 0, behavior: 'smooth' })
        }}
      >
        <div className="min-w-0 space-y-5">
          <Panel title="Kết quả">
            <div className="space-y-4 p-5">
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
                <Field label="Lý do chưa hoàn thành" htmlFor="maintenance-reason" required>
                  <textarea
                    id="maintenance-reason"
                    className={inputClass()}
                    maxLength={500}
                    value={form.reason}
                    onChange={(event) => set({ reason: event.target.value })}
                  />
                </Field>
              )}
              <Field label="Ngày kết thúc" htmlFor="maintenance-end" required>
                <input
                  id="maintenance-end"
                  type="date"
                  className={inputClass()}
                  min={ticket.startDate}
                  max={vnDate(new Date())}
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
            </div>
          </Panel>
          <Panel title="Linh kiện thay" aside="Không thay gì thì bỏ qua">
            <div className="space-y-5 p-5">
              {form.parts.map((_, index) => (
                <fieldset key={index} className="space-y-3 rounded-lg border border-outline-variant p-4">
                  <legend className="px-1 text-sm font-semibold">Linh kiện {index + 1}</legend>
                  <div className="grid gap-4 sm:grid-cols-2">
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
            </div>
          </Panel>
        </div>
        <Panel title="Phiếu bảo trì">
          <div className="space-y-5 p-5">
            <FactRows
              items={[
                ['Nội dung bảo trì', ticket.content],
                ['Ngày bắt đầu', formatDay(ticket.startDate)],
                ['Người mở', ticket.openedBy],
                ['Trạng thái hiện tại', <DroneBadge drone={drone} detailed />],
                ['Bộ pin', batteryCount(fleet, drone)],
              ]}
            />
            <Notice className="" tone={form.result === 'DONE' && !missing ? 'success' : 'info'}>
              {outcome}
            </Notice>
            <div className="space-y-3">
              <Button type="submit" icon="save" className="w-full">
                Lưu và đóng phiếu
              </Button>
              <Button
                variant="secondary"
                className="w-full"
                onClick={() => navigate(fleetPaths.drone(drone.id, 'bao-tri'))}
              >
                Hủy
              </Button>
            </div>
            <p className="text-body-sm text-on-surface-variant">Phiếu đã đóng thì không sửa được nữa.</p>
          </div>
        </Panel>
      </form>
    </>
  )
}
