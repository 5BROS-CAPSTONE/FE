import { useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import Button from '@/components/ui/Button'
import ChoiceCards from '@/components/ui/ChoiceCards'
import { Field, NumberInput, Select } from '@/components/ui/FormFields'
import { inputClass } from '@/components/ui/inputClass'
import Notice from '@/components/ui/Notice'
import PageHeading from '@/components/ui/PageHeading'
import Panel from '@/components/ui/Panel'
import Segmented from '@/components/ui/Segmented'
import DocumentPicker from '../components/DocumentPicker'
import MissionTermsFacts from '../components/MissionTermsFacts'
import { Facts } from '../components/TicketParts'
import { vnDate } from '../dates'
import { mergeFiles } from '../documentRules'
import { missionTypeLabels, shiftLabels } from '../labels'
import { cleanTerms, emptyTerms, missionErrors, type MissionErrors } from '../missionTicketRules'
import { amountKeys, extraLabels, missionTypeName } from '../missionTypes'
import { requestPaths } from '../paths'
import { useRequests } from '../requestsContext'
import { termRows } from '../termRows'
import { saveMission } from '../ticketCommands'
import { ownFields, ownMissionTickets } from '../ticketRules'
import type { FieldRecord, MissionInput, MissionTerms, MissionTicket, MissionType, Shift } from '../types'
import { useSending } from '../useSending'
import TicketNotFound from './TicketNotFound'

const typeOptions = [
  { value: 'SPRAY', label: missionTypeLabels.SPRAY, hint: 'Phun thuốc phòng trừ sâu bệnh', icon: 'water_drop' },
  { value: 'FERTILIZE', label: missionTypeLabels.FERTILIZE, hint: 'Rải phân đều trên cánh đồng', icon: 'compost' },
  { value: 'SURVEY', label: missionTypeLabels.SURVEY, hint: 'Bay chụp ảnh, xem hiện trạng', icon: 'photo_camera' },
] satisfies { value: MissionType; label: string; hint: string; icon: string }[]

const inputIds: Partial<Record<keyof MissionErrors, string>> = { type: 'mission-type', fieldId: 'mission-field' }

/** Đưa con trỏ tới ô sai đầu tiên để khách không phải tự dò. */
function focusError(key: string) {
  const id = inputIds[key as keyof MissionErrors] ?? `mission-${key}`
  const target = document.getElementById(id) ?? document.querySelector<HTMLElement>(`input[name="${id}"]`)
  target?.focus()
}

export default function MissionTicketFormPage() {
  const { code } = useParams()
  const [params] = useSearchParams()
  const { data, customerId } = useRequests()
  const ticket = ownMissionTickets(data, customerId).find((item) => item.code === code)
  if (code && ticket?.status !== 'DRAFT') return <TicketNotFound backTo={requestPaths.missionTickets} />
  const fields = ownFields(data, customerId).filter((field) => field.active)
  // Mở từ một cánh đồng thì chọn sẵn; chỉ có một cánh đồng thì khỏi phải chọn.
  const preset = fields.find((field) => field.id === params.get('canhDong')) ?? (fields.length === 1 ? fields[0] : null)
  return (
    <MissionTicketForm
      key={code ?? params.toString()}
      ticket={ticket}
      fields={fields}
      presetField={preset?.id ?? null}
    />
  )
}

interface MissionTicketFormProps {
  ticket?: MissionTicket
  fields: FieldRecord[]
  presetField: string | null
}

function MissionTicketForm({ ticket, fields, presetField }: MissionTicketFormProps) {
  const { act, data } = useRequests()
  const navigate = useNavigate()
  const [files, setFiles] = useState<File[]>([])
  const [requestId] = useState(() => crypto.randomUUID())
  const [input, setInput] = useState<MissionInput>({
    title: ticket?.title ?? '',
    terms: ticket?.terms ?? { ...emptyTerms(), fieldId: presetField },
    attachments: ticket?.attachments ?? [],
  })
  const [errors, setErrors] = useState<MissionErrors>({})
  const [problem, setProblem] = useState('')
  const [reviewing, setReviewing] = useState(false)
  const { sending, send } = useSending()
  const { terms } = input
  const left = Object.keys(missionErrors(input, true)).length

  const titleFor = (next: MissionTerms) =>
    [missionTypeName(next), fields.find((field) => field.id === next.fieldId)?.name].filter(Boolean).join(' ')
  /** Chỉ gỡ báo lỗi của ô vừa sửa, các ô còn thiếu vẫn giữ báo đỏ. */
  const clear = (keys: string[]) => {
    setErrors((current) => Object.fromEntries(Object.entries(current).filter(([key]) => !keys.includes(key))))
    setProblem('')
  }
  const set = (patch: Partial<MissionTerms>) => {
    setInput((current) => {
      const next = { ...current.terms, ...patch }
      // Tên phiếu tự đặt theo loại và cánh đồng; khách đã tự gõ thì giữ nguyên.
      const auto = !current.title.trim() || current.title === titleFor(current.terms)
      return { ...current, title: auto ? titleFor(next) : current.title, terms: next }
    })
    clear([...Object.keys(patch), ...('type' in patch || 'fieldId' in patch ? ['title'] : [])])
  }
  const check = (submit: boolean) => {
    const found = missionErrors(input, submit)
    setErrors(found)
    const count = Object.keys(found).length
    if (count) {
      setProblem(submit ? `Còn ${count} ô cần điền hoặc sửa, đã đánh dấu đỏ bên dưới.` : Object.values(found)[0])
      focusError(Object.keys(found)[0])
    }
    return !count
  }
  const saveDraft = () => {
    if (!check(false)) return
    send(
      () =>
        act(saveMission(ticket?.code ?? null, input, false, { files, requestId }), 'Đã lưu nháp.', (code) =>
          navigate(requestPaths.editMissionTicket(code), { replace: true }),
        ),
      (failure) => setProblem(failure ?? ''),
    )
  }
  const submit = () => {
    send(
      () =>
        act(
          saveMission(ticket?.code ?? null, input, true, { files, requestId }),
          'Đã gửi phiếu cho Mission Manager.',
          (code) => navigate(requestPaths.missionTicket(code)),
        ),
      (failure) => {
        if (!failure) return
        setReviewing(false)
        setProblem(failure)
      },
    )
  }

  const crumbs = [{ label: 'Phiếu nhiệm vụ', to: '/quan-ly-phieu' }, { label: ticket ? ticket.code : 'Đặt nhiệm vụ' }]
  if (reviewing)
    return (
      <>
        <PageHeading
          crumbs={crumbs}
          back={() => setReviewing(false)}
          title="Rà soát trước khi gửi"
          subtitle="Kiểm tra lại nội dung. Sau khi gửi, bạn không sửa trực tiếp trên phiếu được nữa."
        />
        <Panel title={input.title.trim()}>
          <div className="space-y-5 p-5">
            <MissionTermsFacts terms={cleanTerms(terms)} fields={fields} />
            <Facts items={[['Tài liệu đính kèm', input.attachments?.join('\n') || 'Không có']]} />
          </div>
        </Panel>
        <div className="mt-5 flex flex-wrap justify-end gap-3">
          <Button variant="outline" icon="arrow_back" onClick={() => setReviewing(false)}>
            Quay lại chỉnh sửa
          </Button>
          <Button icon="send" disabled={sending} onClick={submit}>
            {sending ? 'Đang gửi…' : 'Xác nhận gửi'}
          </Button>
        </div>
      </>
    )

  const text = (key: 'crop' | 'purpose' | 'output', label: string) => (
    <Field label={label} htmlFor={`mission-${key}`} required error={errors[key]}>
      <input
        id={`mission-${key}`}
        className={inputClass(errors[key])}
        maxLength={300}
        value={terms[key]}
        onChange={(event) => set({ [key]: event.target.value })}
      />
    </Field>
  )
  const amount = (key: 'sprayVolumeL' | 'fertilizerMassKg', label: string, unit: string) => (
    <Field label={label} htmlFor={`mission-${key}`} required error={errors[key]}>
      <NumberInput
        id={`mission-${key}`}
        value={terms[key]}
        unit={unit}
        error={errors[key]}
        onChange={(value) => set({ [key]: value })}
      />
    </Field>
  )
  return (
    <>
      <PageHeading
        crumbs={crumbs}
        title={ticket ? 'Sửa bản nháp' : 'Đặt nhiệm vụ mới'}
        subtitle="Mỗi phiếu cho một nhiệm vụ trên một cánh đồng."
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
          if (check(true)) setReviewing(true)
        }}
      >
        <div className="min-w-0 space-y-5">
          <Panel title="1. Bạn cần làm gì, ở đâu?">
            <div className="space-y-5 p-5">
              <Field label="Loại nhiệm vụ" htmlFor="mission-type" required error={errors.type}>
                {data.missionTypes ? (
                  <ChoiceCards
                    name="mission-type"
                    label="Loại nhiệm vụ"
                    options={data.missionTypes.map((type) => ({
                      value: type.id,
                      label: type.name,
                      hint: type.description,
                      icon: typeOptions.find((option) => option.value === type.kind)?.icon ?? 'flight',
                    }))}
                    value={terms.typeId ?? null}
                    onChange={(id) => {
                      const chosen = data.missionTypes?.find((type) => type.id === id)
                      if (chosen)
                        set({
                          type: chosen.kind,
                          typeId: chosen.id,
                          typeName: chosen.name,
                          extraKeys: chosen.extraKeys,
                        })
                    }}
                  />
                ) : (
                  <ChoiceCards
                    name="mission-type"
                    label="Loại nhiệm vụ"
                    options={typeOptions}
                    value={terms.type}
                    onChange={(type) => set({ type })}
                  />
                )}
              </Field>
              <div>
                <Field
                  label="Cánh đồng"
                  htmlFor="mission-field"
                  required
                  error={errors.fieldId}
                  hint={
                    fields.length
                      ? undefined
                      : 'Bạn chưa có cánh đồng đang sử dụng. Hãy gửi phiếu thêm cánh đồng trước.'
                  }
                >
                  <Select
                    id="mission-field"
                    value={terms.fieldId ?? ''}
                    error={errors.fieldId}
                    placeholder="Chọn cánh đồng"
                    options={fields.map((field) => ({
                      value: field.id,
                      label: `${field.name} · ${field.areaHa.toFixed(1)} ha`,
                    }))}
                    onChange={(id) => set({ fieldId: id || null })}
                  />
                </Field>
              </div>
            </div>
          </Panel>
          <Panel title="2. Khi nào?">
            <div className="p-5">
              <div className="grid gap-4 md:grid-cols-2">
                <Field label="Ngày mong muốn" htmlFor="mission-date" required error={errors.date}>
                  <input
                    id="mission-date"
                    type="date"
                    className={inputClass(errors.date)}
                    min={vnDate(new Date())}
                    value={terms.date}
                    onChange={(event) => set({ date: event.target.value })}
                  />
                </Field>
                <Field label="Khung giờ" htmlFor="mission-shift" required error={errors.shift}>
                  <Segmented
                    name="mission-shift"
                    label="Khung giờ"
                    options={(Object.keys(shiftLabels) as Shift[]).map((value) => ({
                      value,
                      label: shiftLabels[value],
                    }))}
                    value={terms.shift}
                    onChange={(shift) => set({ shift })}
                  />
                </Field>
              </div>
            </div>
          </Panel>
          <Panel title="3. Chi tiết">
            <div className="space-y-5 p-5">
              {terms.type ? (
                <div className="grid gap-4 md:grid-cols-2">
                  {terms.type !== 'SURVEY' && text('crop', 'Cây trồng')}
                  {text('purpose', 'Mục đích')}
                  {terms.type === 'SPRAY' && amount('sprayVolumeL', 'Lượng dung dịch', 'lít')}
                  {terms.type === 'FERTILIZE' && amount('fertilizerMassKg', 'Khối lượng phân', 'kg')}
                  {terms.type === 'SURVEY' && text('output', 'Kết quả mong muốn')}
                  {terms.extraKeys?.map((key) => (
                    <Field key={key} label={extraLabels[key]} htmlFor={`mission-${key}`} required error={errors[key]}>
                      <input
                        id={`mission-${key}`}
                        className={inputClass(errors[key])}
                        inputMode={amountKeys.includes(key) ? 'decimal' : undefined}
                        maxLength={300}
                        value={terms.extras?.[key] ?? ''}
                        onChange={(event) => {
                          set({ extras: { ...terms.extras, [key]: event.target.value } })
                          clear([key])
                        }}
                      />
                    </Field>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-on-surface-variant">Chọn loại nhiệm vụ ở trên để điền phần này.</p>
              )}
              <Field
                label="Nội dung yêu cầu"
                htmlFor="mission-summary"
                required
                error={errors.summary}
                hint="Ghi rõ khu vực cần làm và điều tổ bay cần lưu ý."
              >
                <textarea
                  id="mission-summary"
                  className={inputClass(errors.summary)}
                  maxLength={2000}
                  value={terms.summary}
                  onChange={(event) => set({ summary: event.target.value })}
                />
              </Field>
              <DocumentPicker
                id="mission-documents"
                label="Tài liệu đính kèm"
                note="Không bắt buộc."
                names={input.attachments ?? []}
                onChange={(attachments) => setInput((current) => ({ ...current, attachments }))}
                onFiles={(added) => setFiles((current) => mergeFiles(current, added))}
              />
              <Field
                label="Tên phiếu"
                htmlFor="mission-title"
                required
                error={errors.title}
                hint="Tự đặt theo loại nhiệm vụ và cánh đồng, bạn sửa được."
              >
                <input
                  id="mission-title"
                  className={inputClass(errors.title)}
                  maxLength={160}
                  value={input.title}
                  onChange={(event) => {
                    setInput((current) => ({ ...current, title: event.target.value }))
                    clear(['title'])
                  }}
                />
              </Field>
            </div>
          </Panel>
        </div>
        <aside className="lg:sticky lg:top-24">
          <Panel title="Phiếu của bạn">
            <dl className="hidden space-y-3 px-5 pt-5 text-sm lg:block">
              {termRows(terms, fields)
                .slice(0, 4)
                .map(([label, value]) => (
                  <div key={label} className="flex justify-between gap-3">
                    <dt className="shrink-0 text-on-surface-variant">{label}</dt>
                    <dd className="min-w-0 text-right font-medium">{value || '—'}</dd>
                  </div>
                ))}
            </dl>
            <div className="space-y-3 p-5">
              <p role="status" className="text-body-sm text-on-surface-variant">
                {left ? `Còn ${left} ô cần điền.` : 'Đã đủ thông tin để gửi.'}
              </p>
              <Button type="submit" icon="fact_check" className="w-full">
                Rà soát và gửi
              </Button>
              <Button variant="outline" icon="save" className="w-full" disabled={sending} onClick={saveDraft}>
                Lưu nháp
              </Button>
              <Button variant="secondary" className="w-full" onClick={() => navigate(requestPaths.missionTickets)}>
                Hủy
              </Button>
            </div>
          </Panel>
        </aside>
      </form>
    </>
  )
}
