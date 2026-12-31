import type { ReactNode } from 'react'
import Panel from '@/components/ui/Panel'
import type { HistoryEntry } from '../types'
import { FactRows } from './TicketParts'
import { TicketTimeline } from './TicketProgress'

interface TicketSidePanelProps {
  facts: [string, ReactNode][]
  history: HistoryEntry[]
  showStatus?: boolean
  /** Thao tác ít dùng, để cuối cho khỏi lẫn với việc chính. */
  action?: ReactNode
}

/** Cột bên của trang chi tiết: thông tin phụ và lịch sử gộp một thẻ, đứng yên khi cuộn trang. */
export default function TicketSidePanel({ facts, history, showStatus, action }: TicketSidePanelProps) {
  return (
    <Panel title="Thông tin phiếu" className="ticket-side">
      <div className="p-5">
        <FactRows items={facts} />
      </div>
      <div className="ticket-side-history border-t border-outline-variant p-5">
        <h3 className="mb-3 text-sm font-semibold">Lịch sử</h3>
        <TicketTimeline entries={history} showStatus={showStatus} />
      </div>
      {action && <div className="border-t border-outline-variant p-5">{action}</div>}
    </Panel>
  )
}
