import { useState, type ReactNode } from 'react'
import { Badge } from '@/components/ui/Badge'
import Button from '@/components/ui/Button'
import { Field } from '@/components/ui/FormFields'
import Modal from '@/components/ui/Modal'
import { inputClass } from '@/components/ui/inputClass'
import { formatMoment } from '../dates'
import { ticketStatusLabels, ticketStatusTones } from '../labels'
import type { NextStep } from '../nextStep'
import type { Message, TicketStatus } from '../types'
import { useSending } from '../useSending'

/** Thao tác trả câu lỗi, hoặc null khi xong; chờ máy chủ thì trả Promise. */
type Result = string | null | Promise<string | null>

/** Phiếu đang chờ khách thì nói rõ chờ gì, còn lại hiện trạng thái. */
export function TicketBadge({ status, step }: { status: TicketStatus; step: NextStep }) {
  if (step.badge) return <Badge tone="warning">{step.badge}</Badge>
  return <Badge tone={ticketStatusTones[status]}>{ticketStatusLabels[status]}</Badge>
}

export function Facts({ items, columns = 2 }: { items: [string, ReactNode][]; columns?: 2 | 3 | 4 }) {
  const wide = { 2: '', 3: 'xl:grid-cols-3', 4: 'xl:grid-cols-4' }[columns]
  return (
    <dl className={`grid gap-x-8 gap-y-5 sm:grid-cols-2 ${wide}`}>
      {items.map(([label, value]) => (
        <div key={label} className="min-w-0">
          <dt className="text-body-sm text-on-surface-variant">{label}</dt>
          <dd className="mt-0.5 whitespace-pre-line break-words text-body-md font-medium text-on-surface">
            {value || '—'}
          </dd>
        </div>
      ))}
    </dl>
  )
}

/** Thông tin phụ ở cột bên: nhãn trái, giá trị phải. */
export function FactRows({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="space-y-3 text-sm">
      {items.map(([label, value]) => (
        <div key={label} className="flex justify-between gap-4">
          <dt className="shrink-0 text-on-surface-variant">{label}</dt>
          <dd className="min-w-0 break-words text-right font-medium">{value || '—'}</dd>
        </div>
      ))}
    </dl>
  )
}

interface ConversationProps {
  messages: Message[]
  /** Trả câu lỗi, hoặc null khi đã gửi. Không truyền thì chỉ xem. */
  onSend?: (text: string, internal: boolean) => Result
  /** Nhân viên được ghi chú nội bộ, khách không thấy. */
  allowInternal?: boolean
  readOnlyNote?: string
  placeholder?: string
}

export function Conversation({
  messages,
  onSend,
  allowInternal,
  readOnlyNote,
  placeholder = 'Nhắn cho đội vận hành',
}: ConversationProps) {
  const [text, setText] = useState('')
  const [internal, setInternal] = useState(false)
  const [error, setError] = useState('')
  const { sending, send } = useSending()
  return (
    <div className="space-y-4">
      {messages.length > 0 ? (
        <ul className="space-y-2">
          {messages.map((message, index) => (
            <li key={index} className="rounded-lg border border-outline-variant bg-surface-container-low px-3 py-2">
              <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-on-surface-variant">
                <strong className="break-words font-semibold text-on-surface">{message.actor}</strong>
                {message.label && (
                  <span className="rounded-full bg-primary/10 px-2 py-1 font-semibold text-primary">
                    {message.label}
                  </span>
                )}
                <span>
                  · {formatMoment(message.at)}
                  {message.internal && ' · Nội bộ, khách không thấy'}
                </span>
              </p>
              <p className="mt-1 whitespace-pre-line break-words text-sm">{message.text}</p>
            </li>
          ))}
        </ul>
      ) : (
        !onSend && <p className="text-sm text-on-surface-variant">Chưa có trao đổi nào.</p>
      )}
      {onSend ? (
        <form
          onSubmit={(event) => {
            event.preventDefault()
            send(
              () => onSend(text, internal),
              (problem) => {
                setError(problem ?? '')
                if (!problem) setText('')
              },
            )
          }}
        >
          <Field label="Nội dung trao đổi" htmlFor="ticket-comment" error={error}>
            <textarea
              id="ticket-comment"
              className={`${inputClass(error)} ticket-comment`}
              placeholder={internal ? 'Ghi chú cho nhân viên' : placeholder}
              maxLength={1000}
              value={text}
              onChange={(event) => setText(event.target.value)}
            />
          </Field>
          <div className="mt-3 flex flex-wrap items-center justify-end gap-3">
            {allowInternal && (
              <label className="mr-auto flex min-h-11 items-center gap-2 text-sm">
                <input type="checkbox" checked={internal} onChange={(event) => setInternal(event.target.checked)} />
                Ghi chú nội bộ, khách không thấy
              </label>
            )}
            <Button type="submit" variant="outline" icon="send" disabled={sending}>
              {sending ? 'Đang gửi…' : internal ? 'Lưu ghi chú' : 'Gửi trao đổi'}
            </Button>
          </div>
        </form>
      ) : (
        readOnlyNote && <p className="text-xs text-on-surface-variant">{readOnlyNote}</p>
      )}
    </div>
  )
}

interface ReasonDialogProps {
  disableEmptySubmit?: boolean
  title: string
  description?: string
  label: string
  confirm: string
  placeholder?: string
  danger?: boolean
  /** Trả câu lỗi để giữ hộp thoại, null khi xong. */
  onConfirm: (text: string) => Result
  onClose: () => void
  /** Ô nhập thêm, đứng dưới ô nội dung. */
  children?: ReactNode
}

/** Hộp thoại bắt buộc nhập nội dung trước khi làm thao tác. */
export function ReasonDialog({
  disableEmptySubmit = false,
  title,
  description,
  label,
  confirm,
  placeholder,
  danger,
  onConfirm,
  onClose,
  children,
}: ReasonDialogProps) {
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const { sending, send } = useSending()
  return (
    <Modal
      title={title}
      description={description}
      tone={danger ? 'error' : 'info'}
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Quay lại
          </Button>
          <Button
            variant={danger ? 'danger' : 'primary'}
            disabled={sending || (disableEmptySubmit && !text.trim())}
            onClick={() =>
              send(
                () => onConfirm(text),
                (problem) => (problem ? setError(problem) : onClose()),
              )
            }
          >
            {sending ? 'Đang gửi…' : confirm}
          </Button>
        </>
      }
    >
      <Field label={label} htmlFor="ticket-reason" required error={error}>
        <textarea
          id="ticket-reason"
          placeholder={placeholder}
          className={inputClass(error)}
          maxLength={1000}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
      </Field>
      {children && <div className="mt-4">{children}</div>}
    </Modal>
  )
}

export function ConfirmDialog({
  disabled = false,
  children,
  title,
  description,
  confirm,
  onConfirm,
  onClose,
}: {
  disabled?: boolean
  children?: ReactNode
  title: string
  description: string
  confirm: string
  onConfirm: () => Result
  onClose: () => void
}) {
  const [error, setError] = useState('')
  const { sending, send } = useSending()
  return (
    <Modal
      title={title}
      description={description}
      tone="info"
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Quay lại
          </Button>
          <Button
            disabled={disabled || sending}
            onClick={() => send(onConfirm, (problem) => (problem ? setError(problem) : onClose()))}
          >
            {sending ? 'Đang gửi…' : confirm}
          </Button>
        </>
      }
    >
      {children}
      {error && (
        <p role="alert" className="text-sm text-error">
          {error}
        </p>
      )}
    </Modal>
  )
}
