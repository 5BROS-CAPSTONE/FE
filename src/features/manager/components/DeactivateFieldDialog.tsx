import { useState } from 'react'
import DataTable from '@/components/ui/DataTable'
import Notice from '@/components/ui/Notice'
import { formatDay } from '@/features/requests/dates'
import { ticketStatusLabels } from '@/features/requests/labels'
import { useRequests } from '@/features/requests/requestsContext'
import { problemOf } from '@/features/requests/ticketRules'
import type { FieldRecord } from '@/features/requests/types'
import { customerName } from '../common'
import { basisTickets, deactivateField, flyingOver, plannedOver } from '../fieldRules'
import ActionDialog from './ActionDialog'
import BasisPicker from './BasisPicker'

interface DeactivateFieldDialogProps {
  field: FieldRecord
  /** Có mã phiếu nghĩa là đang thực hiện theo phiếu đó. */
  ticketCode?: string
  onClose: () => void
}

export default function DeactivateFieldDialog({ field, ticketCode, onClose }: DeactivateFieldDialogProps) {
  const { data, userName, run } = useRequests()
  const [basis, setBasis] = useState({ ticketCode: ticketCode ?? '', reason: '' })
  const flying = flyingOver(data, field.id)
  const planned = plannedOver(data, field.id)
  return (
    <ActionDialog
      title={`Ngưng ${field.name}?`}
      description={`${customerName(data, field.customerId)} · ${field.areaHa.toFixed(1)} ha. Ngưng rồi không bật lại được.`}
      confirm="Ngưng cánh đồng"
      danger
      disabled={!!flying || !(basis.ticketCode || basis.reason.trim())}
      onClose={onClose}
      onConfirm={() =>
        problemOf(run((draft, actor) => deactivateField(draft, actor, field.id, basis), `Đã ngưng ${field.name}.`))
      }
    >
      {flying && (
        <Notice tone="error" className="">
          Nhiệm vụ {flying.code} đang bay trên cánh đồng này. Chờ chuyến bay kết thúc rồi ngưng.
        </Notice>
      )}
      {planned.length > 0 && (
        <div>
          <p className="mb-2 text-body-sm">
            {planned.length} nhiệm vụ chưa bay trên cánh đồng này sẽ cần xem lại kế hoạch:
          </p>
          <div className="rounded-lg border border-outline-variant">
            <DataTable
              label="Nhiệm vụ bị ảnh hưởng"
              rows={planned}
              keyOf={(ticket) => ticket.code}
              columns={[
                { label: 'Mã', cell: (ticket) => ticket.code },
                { label: 'Trạng thái', cell: (ticket) => ticketStatusLabels[ticket.status] },
                { label: 'Ngày bay', cell: (ticket) => formatDay(ticket.terms.date) },
              ]}
            />
          </div>
        </div>
      )}
      <BasisPicker
        tickets={basisTickets(data, field.customerId, userName).filter(
          (ticket) => ticket.action === 'DEACTIVATE_FIELD' && ticket.fieldId === field.id,
        )}
        value={basis}
        locked={!!ticketCode}
        onChange={setBasis}
      />
    </ActionDialog>
  )
}
