import { useState } from 'react'
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import FieldTicketForm from '../components/FieldTicketForm'
import { emptyProposal, proposalFromField } from '../fieldTicketRules'
import { fieldActionLabels } from '../labels'
import { requestPaths } from '../paths'
import { useRequests } from '../requestsContext'
import { saveFieldTicket } from '../ticketCommands'
import { ownFields, ownFieldTickets } from '../ticketRules'
import type { FieldAction, FieldRecord, FieldTicketInput } from '../types'
import TicketNotFound from './TicketNotFound'

function initialInput(action: string | null, field: FieldRecord | undefined): FieldTicketInput {
  const chosen = (Object.keys(fieldActionLabels) as FieldAction[]).find((value) => value === action) ?? null
  if (chosen === 'EDIT_FIELD' && field)
    return {
      title: `Sửa ${field.name}`,
      action: chosen,
      fieldId: field.id,
      proposal: proposalFromField(field),
      attachments: [],
    }
  if (chosen === 'DEACTIVATE_FIELD' && field)
    return {
      title: `Ngưng ${field.name}`,
      action: chosen,
      fieldId: field.id,
      proposal: emptyProposal(),
      attachments: [],
    }
  return { title: '', action: chosen, fieldId: null, proposal: emptyProposal(), attachments: [] }
}

export default function FieldTicketFormPage() {
  const { code } = useParams()
  const [params] = useSearchParams()
  const { data, customerId, act } = useRequests()
  const [requestId] = useState(() => crypto.randomUUID())
  const navigate = useNavigate()
  const kept = (useLocation().state as { note?: string } | null)?.note
  const ticket = ownFieldTickets(data, customerId).find((item) => item.code === code)
  const supplement = ticket?.status === 'NEEDS_INFO' && ticket.needPhase === 'pre'
  if (code && ticket?.status !== 'DRAFT' && !supplement) return <TicketNotFound backTo={requestPaths.fieldTickets} />
  const fields = ownFields(data, customerId).filter((field) => field.active)
  const initial: FieldTicketInput = ticket
    ? {
        title: ticket.title,
        action: ticket.action,
        fieldId: ticket.fieldId,
        proposal: kept ? { ...ticket.proposal, note: kept } : ticket.proposal,
        attachments: ticket.attachments ?? [],
      }
    : initialInput(
        params.get('hanhDong'),
        fields.find((field) => field.id === params.get('canhDong')),
      )
  return (
    <FieldTicketForm
      key={code ?? params.toString()}
      ticket={ticket}
      initial={initial}
      fields={fields}
      needsConsent
      title={supplement ? 'Bổ sung phiếu cánh đồng' : ticket ? 'Sửa bản nháp' : 'Tạo phiếu cánh đồng'}
      subtitle={supplement ? ticket.needs : 'Mỗi phiếu chỉ một hành động trên một cánh đồng.'}
      sendNote="Đội vận hành sẽ xác minh trước khi cập nhật cánh đồng của bạn."
      onCancel={() => navigate(requestPaths.fieldTickets)}
      onSave={(input, submit, files) =>
        act(
          saveFieldTicket(
            ticket?.code ?? null,
            input,
            submit,
            { files, requestId },
            undefined,
            supplement ? input.proposal.note.trim() : undefined,
          ),
          supplement ? 'Đã gửi bổ sung.' : submit ? 'Đã gửi phiếu cho Mission Manager.' : 'Đã lưu nháp.',
          (code) => {
            if (submit) navigate(requestPaths.fieldTicket(code))
            // Ghi chú chỉ gửi đi cùng phiếu, nên mang theo khi mở lại bản nháp vừa lưu.
            else navigate(requestPaths.editFieldTicket(code), { replace: true, state: { note: input.proposal.note } })
          },
        )
      }
    />
  )
}
