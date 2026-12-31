import { useState, type ReactNode } from 'react'
import Button from '@/components/ui/Button'
import ChoiceCards from '@/components/ui/ChoiceCards'
import { Field, Select } from '@/components/ui/FormFields'
import { inputClass } from '@/components/ui/inputClass'
import Notice from '@/components/ui/Notice'
import PageHeading from '@/components/ui/PageHeading'
import Panel from '@/components/ui/Panel'
import { useConsent } from '@/hooks/useConsent'
import AreaEditor from './AreaEditor'
import DocumentPicker from './DocumentPicker'
import FieldMap from './FieldMap'
import {
  emptyProposal,
  fieldTicketErrors,
  needsLandDocument,
  proposalFromField,
  reasonMax,
  titleMax,
  type FieldTicketErrors,
} from '../fieldTicketRules'
import { mergeFiles } from '../documentRules'
import { fieldActionLabels } from '../labels'
import { useRequests } from '../requestsContext'
import { fieldConsent } from '../ticketConsent'
import type { FieldAction, FieldProposal, FieldRecord, FieldTicket, FieldTicketInput } from '../types'
import { useSending } from '../useSending'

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

interface FieldTicketFormProps {
  ticket?: FieldTicket
  initial: FieldTicketInput
  /** Cánh đồng đang sử dụng của khách sở hữu phiếu. */
  fields: FieldRecord[]
  /** Trả câu lỗi, hoặc null khi đã lưu và chuyển trang. */
  onSave: (input: FieldTicketInput, submit: boolean, files: File[]) => string | null | Promise<string | null>
  onCancel: () => void
  title: string
  subtitle: string
  sendNote: string
  /** Phần chọn khách, chỉ có khi nhân viên lập phiếu thay. */
  changeRequest?: boolean
  /** Khách tự lập phiếu thì phải đồng ý trước khi thông tin được gửi đi. */
  needsConsent?: boolean
  owner?: ReactNode
}

/** Form phiếu cánh đồng, dùng cho khách tự lập và cho Manager lập thay. */
export default function FieldTicketForm({
  ticket,
  initial,
  fields,
  onSave,
  onCancel,
  title,
  subtitle,
  sendNote,
  changeRequest = false,
  needsConsent = false,
  owner,
}: FieldTicketFormProps) {
  const { remote } = useRequests()
  const [input, setInput] = useState(initial)
  const [files, setFiles] = useState<File[]>([])
  const [errors, setErrors] = useState<FieldTicketErrors>({})
  const [problem, setProblem] = useState('')
  const { sending, send } = useSending()
  const { ask, popup } = useConsent()
  const { action, proposal } = input
  const field = fields.find((item) => item.id === input.fieldId)
  // Máy chủ giữ nguyên hành động và cánh đồng của phiếu từ lần lưu đầu tiên.
  const responseMode = changeRequest || ticket?.status === 'NEEDS_INFO'
  const locked = remote && !!ticket?.action
  const sent = remote && ticket?.status === 'NEEDS_INFO' ? (ticket.attachments ?? []) : []

  /** Chỉ gỡ báo lỗi của ô vừa sửa, các ô còn thiếu vẫn giữ báo đỏ. */
  const clear = (keys: (keyof FieldTicketErrors)[]) => {
    setErrors((current) => Object.fromEntries(Object.entries(current).filter(([key]) => !keys.some((k) => k === key))))
    setProblem('')
  }
  const change = (patch: Partial<FieldTicketInput>) => {
    setInput((current) => ({ ...current, ...patch }))
    clear(
      'action' in patch || 'fieldId' in patch
        ? ['title', 'action', 'field', 'name', 'address', 'area', 'reason', 'attachments']
        : ['title'],
    )
  }
  const propose = (patch: Partial<FieldProposal>) => {
    setInput((current) => ({ ...current, proposal: { ...current.proposal, ...patch } }))
    clear([
      ...('name' in patch ? (['name'] as const) : []),
      ...('address' in patch ? (['address'] as const) : []),
      ...('reason' in patch ? (['reason'] as const) : []),
      ...('areaMode' in patch || 'polygon' in patch || 'areaHa' in patch ? (['area', 'attachments'] as const) : []),
    ])
  }
  // Tên phiếu do hệ thống điền sẵn thì đổi theo; khách đã tự gõ thì giữ nguyên.
  const autoTitle = (next: FieldAction, target?: FieldRecord) => {
    const generated = ['', ...fields.flatMap((item) => [`Sửa ${item.name}`, `Ngưng ${item.name}`])]
    if (!generated.includes(input.title)) return input.title
    return target ? `${next === 'EDIT_FIELD' ? 'Sửa' : 'Ngưng'} ${target.name}` : ''
  }

  const save = (submit: boolean) => {
    const found = fieldTicketErrors(input, submit, field)
    if (remote && submit && action === 'ADD_FIELD' && !proposal.address.trim())
      found.address = 'Vui lòng nhập Địa chỉ cánh đồng'
    if (changeRequest) {
      delete found.attachments
      if (!submit) return
    }
    if (responseMode && action !== 'DEACTIVATE_FIELD' && !proposal.note.trim()) {
      setProblem('Nhập nội dung phản hồi trước khi gửi.')
      document.getElementById('ticket-note')?.focus()
      return
    }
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
    ask(needsConsent ? fieldConsent(input, submit) : null, () =>
      send(
        () => onSave(input, submit, files),
        (failure) => setProblem(failure ?? ''),
      ),
    )
  }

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
        title={title}
        subtitle={subtitle}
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
          {owner}
          <Panel title="1. Bạn muốn làm gì?">
            <div className="space-y-5 p-5">
              <Field
                label="Tên phiếu"
                htmlFor="ticket-title"
                required
                error={errors.title}
                hint={ticket ? undefined : 'Mã phiếu được cấp khi lưu nháp lần đầu và không đổi.'}
              >
                <input
                  id="ticket-title"
                  readOnly={changeRequest}
                  className={inputClass(errors.title)}
                  maxLength={titleMax}
                  placeholder="Ví dụ: Thêm ruộng lúa bờ kênh"
                  value={input.title}
                  onChange={(event) => change({ title: event.target.value })}
                />
              </Field>
              <Field label="Hành động" htmlFor="ticket-action" required error={errors.action}>
                <ChoiceCards
                  name="ticket-action"
                  label="Hành động"
                  options={locked ? actionOptions.filter((option) => option.value === ticket?.action) : actionOptions}
                  value={action}
                  onChange={(next) => {
                    if (locked || next === action) return
                    // Đổi hành động thì cánh đồng và đề xuất cũ không còn đúng nữa.
                    change({ action: next, fieldId: null, proposal: emptyProposal(), title: autoTitle(next) })
                  }}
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
                    disabled={locked}
                    options={(locked && field ? [field] : fields).map((item) => ({
                      value: item.id,
                      label: `${item.name} · ${item.areaHa.toFixed(1)} ha`,
                    }))}
                    onChange={(id) => {
                      if (locked || id === input.fieldId) return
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
                      <Field
                        label="Địa chỉ"
                        htmlFor="ticket-address"
                        required={remote && action === 'ADD_FIELD'}
                        error={errors.address}
                      >
                        <input
                          id="ticket-address"
                          className={inputClass(errors.address)}
                          maxLength={500}
                          value={proposal.address}
                          onChange={(event) => propose({ address: event.target.value })}
                        />
                      </Field>
                    </div>
                    <AreaEditor
                      proposal={proposal}
                      shapes={shapes}
                      error={errors.area}
                      onChange={propose}
                      onError={(area) => setErrors({ area })}
                    />
                    {!changeRequest && input.attachments && (
                      <DocumentPicker
                        id="ticket-documents"
                        label="Giấy tờ đất"
                        note={
                          sent.length
                            ? 'Đã gửi: ' + sent.join(', ')
                            : action === 'EDIT_FIELD'
                              ? 'Bắt buộc khi đổi ranh giới hoặc diện tích.'
                              : 'Để xác minh cánh đồng.'
                        }
                        required={needsLandDocument(input, field)}
                        error={errors.attachments}
                        sent={sent}
                        names={input.attachments.filter((name) => !sent.includes(name))}
                        onChange={(attachments) => {
                          setInput((current) => ({ ...current, attachments: [...sent, ...attachments] }))
                          clear(['attachments'])
                        }}
                        onFiles={(added) => setFiles((current) => mergeFiles(current, added))}
                      />
                    )}
                    <Field
                      label={changeRequest ? 'Lý do đề xuất' : responseMode ? 'Nội dung bổ sung' : 'Ghi chú'}
                      htmlFor="ticket-note"
                      hint={
                        remote && !responseMode
                          ? 'Gửi cho Manager cùng lúc gửi phiếu, không lưu trong bản nháp.'
                          : undefined
                      }
                    >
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
              <p className="mb-4 text-sm text-on-surface-variant">{sendNote}</p>
              <Button type="submit" icon="send" className="w-full" disabled={sending}>
                {sending
                  ? 'Đang gửi…'
                  : changeRequest
                    ? 'Gửi khách xác nhận'
                    : responseMode
                      ? 'Gửi bổ sung'
                      : 'Gửi phiếu'}
              </Button>
              {!responseMode && (
                <Button variant="outline" icon="save" className="w-full" disabled={sending} onClick={() => save(false)}>
                  Lưu nháp
                </Button>
              )}
              <Button variant="secondary" className="w-full" onClick={onCancel}>
                Hủy
              </Button>
            </div>
          </Panel>
        </aside>
      </form>
      {popup}
    </>
  )
}
