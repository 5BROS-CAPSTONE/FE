import { useState, type ChangeEvent } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import Button from '@/components/ui/Button'
import ChoiceCards from '@/components/ui/ChoiceCards'
import { Field, NumberInput, Select } from '@/components/ui/FormFields'
import { inputClass } from '@/components/ui/inputClass'
import Notice from '@/components/ui/Notice'
import PageHeading from '@/components/ui/PageHeading'
import Panel from '@/components/ui/Panel'
import Segmented from '@/components/ui/Segmented'
import { formatArea } from '@/features/operations/geometry'
import FieldMap from '../components/FieldMap'
import {
  emptyProposal,
  fieldTicketErrors,
  proposalFromField,
  proposedArea,
  reasonMax,
  saveFieldDraft,
  submitFieldTicket,
  titleMax,
  type FieldTicketErrors,
} from '../fieldTicketRules'
import { kmlMaxBytes, parseKml } from '../kml'
import { fieldActionLabels } from '../labels'
import { requestPaths } from '../paths'
import { useRequests } from '../requestsContext'
import { ownFields, ownFieldTickets } from '../ticketRules'
import type { AreaMode, FieldAction, FieldProposal, FieldRecord, FieldTicket, FieldTicketInput } from '../types'
import TicketNotFound from './TicketNotFound'

const actionOptions = [
  {
    value: 'ADD_FIELD',
    label: fieldActionLabels.ADD_FIELD,
    hint: 'Đưa một ruộng mới vào hệ thống',
    icon: 'add_circle',
  },
  { value: 'EDIT_FIELD', label: fieldActionLabels.EDIT_FIELD, hint: 'Đổi tên, địa chỉ hoặc ranh giới', icon: 'edit' },
  {
    value: 'DEACTIVATE_FIELD',
    label: fieldActionLabels.DEACTIVATE_FIELD,
    hint: 'Không dùng ruộng này nữa',
    icon: 'pause_circle',
  },
] satisfies { value: FieldAction; label: string; hint: string; icon: string }[]

const areaOptions = [
  { value: 'KML', label: 'Tải file KML', icon: 'upload_file' },
  { value: 'DRAW', label: 'Vẽ trên bản đồ', icon: 'draw' },
  { value: 'AREA', label: 'Nhập diện tích', icon: 'square_foot' },
] satisfies { value: AreaMode; label: string; icon: string }[]

function initialInput(action: string | null, field: FieldRecord | undefined): FieldTicketInput {
  const chosen = actionOptions.find((option) => option.value === action)?.value ?? null
  if (chosen === 'EDIT_FIELD' && field)
    return { title: `Sửa ${field.name}`, action: chosen, fieldId: field.id, proposal: proposalFromField(field) }
  if (chosen === 'DEACTIVATE_FIELD' && field)
    return { title: `Ngưng ${field.name}`, action: chosen, fieldId: field.id, proposal: emptyProposal() }
  return { title: '', action: chosen, fieldId: null, proposal: emptyProposal() }
}

export default function FieldTicketFormPage() {
  const { code } = useParams()
  const [params] = useSearchParams()
  const { data, customerId } = useRequests()
  const ticket = ownFieldTickets(data, customerId).find((item) => item.code === code)
  if (code && ticket?.status !== 'DRAFT') return <TicketNotFound backTo={requestPaths.fieldTickets} />
  const fields = ownFields(data, customerId).filter((field) => field.active)
  const initial: FieldTicketInput = ticket
    ? { title: ticket.title, action: ticket.action, fieldId: ticket.fieldId, proposal: ticket.proposal }
    : initialInput(
        params.get('hanhDong'),
        fields.find((field) => field.id === params.get('canhDong')),
      )
  return <FieldTicketForm key={code ?? params.toString()} ticket={ticket} initial={initial} fields={fields} />
}

function FieldTicketForm({
  ticket,
  initial,
  fields,
}: {
  ticket?: FieldTicket
  initial: FieldTicketInput
  fields: FieldRecord[]
}) {
  const { run } = useRequests()
  const navigate = useNavigate()
  const [input, setInput] = useState(initial)
  const [errors, setErrors] = useState<FieldTicketErrors>({})
  const [problem, setProblem] = useState('')
  const { action, proposal } = input
  const field = fields.find((item) => item.id === input.fieldId)

  /** Chỉ gỡ báo lỗi của ô vừa sửa, các ô còn thiếu vẫn giữ báo đỏ. */
  const clear = (keys: (keyof FieldTicketErrors)[]) => {
    setErrors((current) => Object.fromEntries(Object.entries(current).filter(([key]) => !keys.some((k) => k === key))))
    setProblem('')
  }
  const change = (patch: Partial<FieldTicketInput>) => {
    setInput((current) => ({ ...current, ...patch }))
    clear('action' in patch || 'fieldId' in patch ? ['title', 'action', 'field', 'name', 'area', 'reason'] : ['title'])
  }
  const propose = (patch: Partial<FieldProposal>) => {
    setInput((current) => ({ ...current, proposal: { ...current.proposal, ...patch } }))
    clear([
      ...('name' in patch ? (['name'] as const) : []),
      ...('reason' in patch ? (['reason'] as const) : []),
      ...('areaMode' in patch || 'polygon' in patch || 'areaHa' in patch ? (['area'] as const) : []),
    ])
  }
  // Tên phiếu do hệ thống điền sẵn thì đổi theo; khách đã tự gõ thì giữ nguyên.
  const autoTitle = (next: FieldAction, target?: FieldRecord) => {
    const generated = ['', ...fields.flatMap((item) => [`Sửa ${item.name}`, `Ngưng ${item.name}`])]
    if (!generated.includes(input.title)) return input.title
    return target ? `${next === 'EDIT_FIELD' ? 'Sửa' : 'Ngưng'} ${target.name}` : ''
  }

  const save = (submit: boolean) => {
    const found = fieldTicketErrors(input, submit)
    setErrors(found)
    if (Object.keys(found).length) {
      setProblem(
        submit
          ? `Còn ${Object.keys(found).length} ô cần điền hoặc sửa, đã đánh dấu đỏ bên dưới.`
          : Object.values(found)[0],
      )
      window.scrollTo({ top: 0, behavior: 'smooth' })
      return
    }
    const result = run(
      (data, actor) => (submit ? submitFieldTicket : saveFieldDraft)(data, actor, ticket?.code ?? null, input),
      submit ? 'Đã gửi phiếu cho Mission Manager.' : 'Đã lưu nháp.',
    )
    if (!result.ok) setProblem(result.error)
    else if (submit) navigate(requestPaths.fieldTicket(result.value))
    else navigate(requestPaths.editFieldTicket(result.value), { replace: true })
  }

  const readKml = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return
    try {
      if (!file.name.toLowerCase().endsWith('.kml')) throw new Error('Chỉ nhận file có đuôi .kml.')
      if (file.size > kmlMaxBytes) throw new Error('File KML tối đa 5 MB.')
      const polygon = parseKml(await file.text())
      setInput((current) => ({ ...current, proposal: { ...current.proposal, polygon, kmlName: file.name } }))
      clear(['area'])
    } catch (failure) {
      setErrors({ area: failure instanceof Error ? failure.message : 'Không đọc được file KML.' })
    }
  }

  const area = proposedArea(proposal)
  const drawing = proposal.areaMode === 'DRAW'
  const others = fields.filter((item) => item.id !== field?.id)
  const shapes = [
    ...others.map((item) => ({
      id: item.id,
      label: item.name,
      polygon: item.polygon,
      pin: item.pin,
      tone: 'inactive' as const,
    })),
    ...(field ? [{ id: field.id, label: field.name, polygon: field.polygon, pin: field.pin }] : []),
  ]
  return (
    <>
      <PageHeading
        crumbs={[{ label: 'Phiếu cánh đồng', to: '/phieu-canh-dong' }, { label: ticket ? ticket.code : 'Tạo phiếu' }]}
        title={ticket ? 'Sửa bản nháp' : 'Tạo phiếu cánh đồng'}
        subtitle="Mỗi phiếu chỉ một hành động trên một cánh đồng. Cần nhiều thao tác thì gửi nhiều phiếu."
      />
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
          save(true)
        }}
      >
        <div className="min-w-0 space-y-5">
          <Panel title="1. Bạn muốn làm gì?">
            <div className="space-y-5 p-5">
              <Field label="Hành động" htmlFor="ticket-action" required error={errors.action}>
                <ChoiceCards
                  name="ticket-action"
                  label="Hành động"
                  options={actionOptions}
                  value={action}
                  onChange={(next) =>
                    // Đổi hành động thì cánh đồng và đề xuất cũ không còn đúng nữa.
                    change({ action: next, fieldId: null, proposal: emptyProposal(), title: autoTitle(next) })
                  }
                />
              </Field>
              {action && action !== 'ADD_FIELD' && (
                <Field
                  label="Cánh đồng"
                  htmlFor="ticket-field"
                  required
                  error={errors.field}
                  hint={
                    fields.length ? 'Chỉ hiện cánh đồng đang sử dụng của bạn.' : 'Bạn chưa có cánh đồng đang sử dụng.'
                  }
                >
                  <Select
                    id="ticket-field"
                    value={input.fieldId ?? ''}
                    error={errors.field}
                    placeholder="Chọn cánh đồng"
                    options={fields.map((item) => ({
                      value: item.id,
                      label: `${item.name} · ${item.areaHa.toFixed(1)} ha`,
                    }))}
                    onChange={(id) => {
                      const target = fields.find((item) => item.id === id)
                      change({
                        fieldId: target?.id ?? null,
                        title: autoTitle(action, target),
                        proposal: target && action === 'EDIT_FIELD' ? proposalFromField(target) : emptyProposal(),
                      })
                    }}
                  />
                </Field>
              )}
              <Field
                label="Tên phiếu"
                htmlFor="ticket-title"
                required
                error={errors.title}
                hint={ticket ? undefined : 'Mã phiếu được cấp khi lưu nháp lần đầu và không đổi.'}
              >
                <input
                  id="ticket-title"
                  className={inputClass(errors.title)}
                  maxLength={titleMax}
                  placeholder="Ví dụ: Thêm ruộng lúa bờ kênh"
                  value={input.title}
                  onChange={(event) => change({ title: event.target.value })}
                />
              </Field>
            </div>
          </Panel>
          {action && (action === 'ADD_FIELD' || field) && (
            <Panel title={action === 'DEACTIVATE_FIELD' ? '2. Vì sao ngưng?' : '2. Thông tin cánh đồng'}>
              <div className="space-y-5 p-5">
                {action === 'DEACTIVATE_FIELD' ? (
                  <>
                    <FieldMap title="Vị trí cánh đồng sẽ ngưng" shapes={shapes.slice(-1)} />
                    <Field
                      label="Lý do ngưng"
                      htmlFor="ticket-stop-reason"
                      required
                      error={errors.reason}
                      hint={`${proposal.reason.length}/${reasonMax} ký tự`}
                    >
                      <textarea
                        id="ticket-stop-reason"
                        className={inputClass(errors.reason)}
                        maxLength={reasonMax}
                        value={proposal.reason}
                        onChange={(event) => propose({ reason: event.target.value })}
                      />
                    </Field>
                  </>
                ) : (
                  <>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <Field label="Tên cánh đồng" htmlFor="ticket-field-name" required error={errors.name}>
                        <input
                          id="ticket-field-name"
                          className={inputClass(errors.name)}
                          maxLength={160}
                          value={proposal.name}
                          onChange={(event) => propose({ name: event.target.value })}
                        />
                      </Field>
                      <Field label="Địa chỉ" htmlFor="ticket-address">
                        <input
                          id="ticket-address"
                          className={inputClass()}
                          maxLength={500}
                          value={proposal.address}
                          onChange={(event) => propose({ address: event.target.value })}
                        />
                      </Field>
                    </div>
                    <Field label="Khu vực" htmlFor="ticket-area-mode" required error={errors.area}>
                      <Segmented
                        name="ticket-area-mode"
                        label="Khu vực"
                        options={areaOptions}
                        value={proposal.areaMode}
                        onChange={(areaMode) =>
                          propose(
                            areaMode === 'AREA'
                              ? { areaMode, polygon: [], kmlName: '' }
                              : { areaMode, areaHa: '', ...(areaMode === 'KML' ? { polygon: [], kmlName: '' } : {}) },
                          )
                        }
                      />
                    </Field>
                    {proposal.areaMode === 'KML' && (
                      <Field
                        label="File KML"
                        htmlFor="ticket-kml"
                        hint="Lấy vùng ranh giới đầu tiên trong file, tối đa 5 MB."
                      >
                        <input id="ticket-kml" type="file" accept=".kml" className={inputClass()} onChange={readKml} />
                      </Field>
                    )}
                    {proposal.areaMode === 'AREA' ? (
                      <Field label="Diện tích" htmlFor="ticket-area" hint="Dùng khi bạn chưa có ranh giới chính xác.">
                        <NumberInput
                          id="ticket-area"
                          value={proposal.areaHa}
                          unit="ha"
                          onChange={(areaHa) => propose({ areaHa })}
                        />
                      </Field>
                    ) : (
                      <>
                        <FieldMap
                          title={drawing ? 'Bấm lên bản đồ để đặt các đỉnh ranh giới' : 'Ranh giới lấy từ file KML'}
                          shapes={
                            !drawing && proposal.polygon.length
                              ? [
                                  ...shapes,
                                  { id: 'kml', label: 'Ranh giới từ KML', polygon: proposal.polygon, tone: 'proposal' },
                                ]
                              : shapes
                          }
                          draft={drawing ? proposal.polygon : []}
                          onAddPoint={
                            drawing ? (point) => propose({ polygon: [...proposal.polygon, point] }) : undefined
                          }
                        />
                        <div className="flex flex-wrap items-center gap-3">
                          {drawing && (
                            <>
                              <Button
                                variant="outline"
                                icon="undo"
                                disabled={!proposal.polygon.length}
                                onClick={() => propose({ polygon: proposal.polygon.slice(0, -1) })}
                              >
                                Bỏ đỉnh cuối
                              </Button>
                              <Button
                                variant="outline"
                                icon="draw"
                                disabled={!proposal.polygon.length}
                                onClick={() => propose({ polygon: [] })}
                              >
                                Vẽ lại
                              </Button>
                            </>
                          )}
                          <p role="status" className="text-body-sm text-on-surface-variant">
                            {proposal.polygon.length} đỉnh ·{' '}
                            {area === null ? 'cần ít nhất 3 đỉnh' : `khoảng ${formatArea(area)} ha`}
                            {proposal.kmlName && !drawing && ` · ${proposal.kmlName}`}
                          </p>
                        </div>
                      </>
                    )}
                    <Field label="Ghi chú" htmlFor="ticket-note">
                      <textarea
                        id="ticket-note"
                        className={inputClass()}
                        maxLength={1000}
                        value={proposal.note}
                        onChange={(event) => propose({ note: event.target.value })}
                      />
                    </Field>
                  </>
                )}
              </div>
            </Panel>
          )}
        </div>
        <aside className="lg:sticky lg:top-24">
          <Panel title="Gửi phiếu">
            <div className="space-y-3 p-5">
              <p className="mb-4 text-sm text-on-surface-variant">
                Đội vận hành sẽ xác minh trước khi cập nhật cánh đồng của bạn.
              </p>
              <Button type="submit" icon="send" className="w-full">
                Gửi phiếu
              </Button>
              <Button variant="outline" icon="save" className="w-full" onClick={() => save(false)}>
                Lưu nháp
              </Button>
              <Button variant="secondary" className="w-full" onClick={() => navigate(requestPaths.fieldTickets)}>
                Hủy
              </Button>
            </div>
          </Panel>
        </aside>
      </form>
    </>
  )
}
