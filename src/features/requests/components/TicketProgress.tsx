import type { ReactNode } from 'react'
import Icon from '@/components/ui/Icon'
import Segmented from '@/components/ui/Segmented'
import { useStoredFlag } from '@/hooks/useStoredFlag'
import { formatMoment } from '../dates'
import { ticketStatusLabels } from '../labels'
import type { NextStep } from '../nextStep'
import { stageOf, ticketStages } from '../ticketStages'
import type { HistoryEntry, TicketStatus } from '../types'
import TicketFlowDiagram from './TicketFlowDiagram'

/** Phiếu đang ở đâu trên cả chặng. Phiếu bị từ chối hoặc hủy thì không còn chặng để theo. */
export function TicketSteps({ status, accepted }: { status: TicketStatus; accepted: boolean }) {
  const [diagram, setDiagram] = useStoredFlag('sdh-ticket-diagram')
  if (status === 'REJECTED' || status === 'CANCELLED') return null
  const current = stageOf(status, accepted)
  const loop = status === 'RE_OPEN' ? 'redo' : status === 'NEEDS_INFO' && !accepted ? 'supplement' : null
  return (
    <div className="ticket-flow" data-view={diagram ? 'diagram' : 'bar'}>
      <ol className={diagram ? 'sr-only' : 'ticket-steps'} aria-label="Tiến độ phiếu">
        {ticketStages.map(({ title }, index) => {
          const state = index < current ? 'done' : index === current ? 'current' : 'next'
          return (
            <li key={title} data-state={state} aria-current={state === 'current' ? 'step' : undefined}>
              <span aria-hidden="true">{state === 'done' && <Icon name="check" size={16} />}</span>
              {title}
              {state === 'done' && <span className="sr-only"> (đã xong)</span>}
            </li>
          )
        })}
      </ol>
      {diagram && <TicketFlowDiagram stages={ticketStages} current={current} loop={loop} />}
      <div className="ticket-flow-switch">
        <Segmented
          name="ticket-view"
          label="Cách xem tiến độ"
          options={[
            { value: 'bar', label: 'Thanh' },
            { value: 'diagram', label: 'Sơ đồ 3D' },
          ]}
          value={diagram ? 'diagram' : 'bar'}
          onChange={(view) => setDiagram(view === 'diagram')}
        />
      </div>
    </div>
  )
}

interface TicketStatusCardProps {
  status: TicketStatus
  step: NextStep
  /** Lý do Manager từ chối, chỉ hiện khi phiếu bị từ chối. */
  rejectReason?: string
  children?: ReactNode
}

/** Thẻ đầu trang chi tiết: giờ phải làm gì, kèm luôn nút hoặc ô nhập để làm. */
export function TicketStatusCard({ status, step, rejectReason, children }: TicketStatusCardProps) {
  return (
    <section className="next-step" data-action={step.needsYou} aria-label="Bước tiếp theo">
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
