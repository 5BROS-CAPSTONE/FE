import { useState } from 'react'
import { Field } from '@/components/ui/FormFields'
import { inputClass } from '@/components/ui/inputClass'
import { Facts } from '@/features/requests/components/TicketParts'
import type { FieldTicket, MissionTicket } from '@/features/requests/types'
import ActionDialog from './ActionDialog'

interface RecallDialogProps {
  ticket: FieldTicket | MissionTicket
  onConfirm: (reason: string) => string | null | Promise<string | null>
  onClose: () => void
}

export default function RecallDialog({ ticket, onConfirm, onClose }: RecallDialogProps) {
  const [reason, setReason] = useState('')
  const cancelPending = 'cancelRequest' in ticket && ticket.cancelRequest?.status === 'PENDING'
  return (
    <ActionDialog
      title="Thu hồi về tôi"
      description="Trạng thái, kế hoạch, log bay và Operator giữ nguyên. Người cũ chỉ còn xem và trao đổi."
      confirm="Thu hồi"
      onConfirm={() => onConfirm(reason)}
      onClose={onClose}
    >
      <Facts
        items={[
          ['Người xử lý hiện tại', ticket.handler],
          ['Thu hồi về', ticket.manager],
        ]}
      />
      {cancelPending ? (
        <p className="text-body-sm">Yêu cầu hủy vẫn chờ xử lý và cần được quyết định trước.</p>
      ) : (
        ticket.status === 'RE_OPEN' && <p className="text-body-sm">Sau thu hồi, cần bấm Bắt đầu xử lý lại.</p>
      )}
      <Field label="Lý do thu hồi" htmlFor="recall-reason" required>
        <textarea
          id="recall-reason"
          className={inputClass()}
          maxLength={1000}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
        />
      </Field>
    </ActionDialog>
  )
}
