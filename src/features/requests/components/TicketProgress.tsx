import type { ReactNode } from 'react'
import Icon from '@/components/ui/Icon'
import { formatMoment } from '../dates'
import { ticketStatusLabels } from '../labels'
import type { NextStep } from '../nextStep'
import type { HistoryEntry, TicketStatus } from '../types'

const stages = ['Gửi phiếu', 'Xem xét', 'Xử lý', 'Có kết quả', 'Hoàn tất']

/** Mốc đang diễn ra; bằng số mốc nghĩa là đã xong hết. */
function stageOf(status: TicketStatus, accepted: boolean) {
  if (status === 'DRAFT') return 0
  if (status === 'CLOSED') return stages.length
  if (status === 'RESOLVED') return 3
  if (status === 'IN_PROGRESS' || status === 'RE_OPEN' || accepted) return 2
  return 1
}

/** Phiếu đang ở đâu trên cả chặng. Phiếu bị từ chối hoặc hủy thì không còn chặng để theo. */
function TicketSteps({ status, accepted }: { status: TicketStatus; accepted: boolean }) {
  if (status === 'REJECTED' || status === 'CANCELLED') return null
  const current = stageOf(status, accepted)
  return (
    <ol className="ticket-steps" aria-label="Tiến độ phiếu">
      {stages.map((stage, index) => {
        const state = index < current ? 'done' : index === current ? 'current' : 'next'
        return (
          <li key={stage} data-state={state} aria-current={state === 'current' ? 'step' : undefined}>
            <span aria-hidden="true">{state === 'done' && <Icon name="check" size={16} />}</span>
            {stage}
            {state === 'done' && <span className="sr-only"> (đã xong)</span>}
          </li>
        )
      })}
    </ol>
  )
}

interface TicketStatusCardProps {
  status: TicketStatus
  accepted: boolean
  step: NextStep
  /** Lý do Manager từ chối, chỉ hiện khi phiếu bị từ chối. */
  rejectReason?: string
  children?: ReactNode
}

/** Thẻ đầu trang chi tiết: phiếu đang ở đâu và giờ phải làm gì, kèm luôn nút hoặc ô nhập để làm. */
export function TicketStatusCard({ status, accepted, step, rejectReason, children }: TicketStatusCardProps) {
  return (
    <section className="next-step" data-action={step.needsYou} aria-label="Bước tiếp theo">
      <TicketSteps status={status} accepted={accepted} />
      <div className="next-step-body">
        <h2>{step.title}</h2>
        {step.detail && <p className="mt-1 whitespace-pre-line break-words text-body-md">{step.detail}</p>}
        {status === 'REJECTED' && rejectReason && (
          <p className="mt-2 whitespace-pre-line break-words text-body-md">
            <strong>Lý do từ chối:</strong> {rejectReason}
          </p>
        )}
        {children && <div className="mt-4">{children}</div>}
      </div>
    </section>
  )
}

/** `showStatus`: ghi thêm trạng thái của phiếu sau mỗi sự kiện. */
export function TicketTimeline({ entries, showStatus }: { entries: HistoryEntry[]; showStatus?: boolean }) {
  return (
    <ol className="ticket-timeline" aria-label="Lịch sử phiếu">
      {entries.toReversed().map((entry, index) => (
        <li key={index}>
          {entry.label}
          <small>
            {entry.actor} · {formatMoment(entry.at)}
            {showStatus && ` · ${ticketStatusLabels[entry.status]}`}
          </small>
        </li>
      ))}
    </ol>
  )
}
