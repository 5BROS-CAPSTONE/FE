import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import FieldTicketForm from '../components/FieldTicketForm'
import { emptyProposal, proposalFromField, saveFieldDraft, submitFieldTicket } from '../fieldTicketRules'
import { fieldActionLabels } from '../labels'
import { requestPaths } from '../paths'
import { useRequests } from '../requestsContext'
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
  const { data, customerId, run } = useRequests()
  const navigate = useNavigate()
  const ticket = ownFieldTickets(data, customerId).find((item) => item.code === code)
  if (code && ticket?.status !== 'DRAFT') return <TicketNotFound backTo={requestPaths.fieldTickets} />
  const fields = ownFields(data, customerId).filter((field) => field.active)
  const initial: FieldTicketInput = ticket
    ? {
        title: ticket.title,
        action: ticket.action,
        fieldId: ticket.fieldId,
        proposal: ticket.proposal,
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
      title={ticket ? 'Sửa bản nháp' : 'Tạo phiếu cánh đồng'}
      subtitle="Mỗi phiếu chỉ một hành động trên một cánh đồng. Cần nhiều thao tác thì gửi nhiều phiếu."
      sendNote="Đội vận hành sẽ xác minh trước khi cập nhật cánh đồng của bạn."
      onCancel={() => navigate(requestPaths.fieldTickets)}
      onSave={(input, submit) => {
        const result = run(
          (data, actor) => (submit ? submitFieldTicket : saveFieldDraft)(data, actor, ticket?.code ?? null, input),
          submit ? 'Đã gửi phiếu cho Mission Manager.' : 'Đã lưu nháp.',
        )
        if (!result.ok) return result.error
        if (submit) navigate(requestPaths.fieldTicket(result.value))
        else navigate(requestPaths.editFieldTicket(result.value), { replace: true })
        return null
      }}
    />
  )
}
