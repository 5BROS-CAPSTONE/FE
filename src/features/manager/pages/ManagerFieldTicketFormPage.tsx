import { saveFieldTicket } from '@/features/requests/ticketCommands'
import { askFieldConfirm } from '../managerCommands'
import CustomerPicker from '../components/CustomerPicker'
import { useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import Panel from '@/components/ui/Panel'
import FieldTicketForm from '@/features/requests/components/FieldTicketForm'
import { emptyProposal } from '@/features/requests/fieldTicketRules'
import TicketNotFound from '@/features/requests/pages/TicketNotFound'
import { useRequests } from '@/features/requests/requestsContext'
import { ownFields } from '@/features/requests/ticketRules'
import type { FieldTicketInput } from '@/features/requests/types'
import { staffFieldTickets } from '../common'
import { managerFieldActions, saveTicketForCustomer } from '../fieldRules'
import { staffPaths } from '../paths'

const blank: FieldTicketInput = { title: '', action: null, fieldId: null, proposal: emptyProposal() }

/** Manager lập phiếu thay khách: chọn khách trước, phần còn lại giống form của khách. */
export default function ManagerFieldTicketFormPage() {
  const { code } = useParams()
  const { data, userName, remote, run, act } = useRequests()
  const navigate = useNavigate()
  const ticket = staffFieldTickets(data).find((item) => item.code === code)
  const [customerId, setCustomerId] = useState(ticket?.customerId ?? '')
  const [requestId, setRequestId] = useState(() => crypto.randomUUID())
  const [params] = useSearchParams()
  const proposing = remote && params.has('deXuat')
  if (code && (!ticket || !managerFieldActions(ticket, userName)[proposing ? 'askConfirm' : 'edit']))
    return <TicketNotFound backTo={staffPaths.fieldTickets} text="Không có bản nháp này" />
  return (
    <FieldTicketForm
      key={`${code ?? ''}-${customerId}`}
      ticket={ticket}
      changeRequest={proposing}
      initial={
        ticket
          ? {
              title: ticket.title,
              action: ticket.action,
              fieldId: ticket.fieldId,
              proposal: ticket.proposal,
              attachments: ticket.attachments ?? [],
            }
          : blank
      }
      fields={ownFields(data, customerId).filter((field) => field.active)}
      title={proposing ? 'Đề xuất thay đổi cánh đồng' : ticket ? 'Sửa bản nháp' : 'Tạo phiếu thay khách'}
      subtitle={
        proposing
          ? 'Sửa thông tin cần thay đổi, vẽ lại ranh giới hoặc nhập diện tích, rồi ghi lý do để khách kiểm tra.'
          : 'Dùng khi khách yêu cầu qua điện thoại hoặc gặp trực tiếp. Phiếu thuộc về khách và khách theo dõi được.'
      }
      sendNote={
        proposing
          ? 'Chỉ thực hiện sau khi khách xác nhận.'
          : 'Gửi xong, phiếu vào hàng đợi như phiếu khách tự gửi. Bản nháp thì khách chưa thấy.'
      }
      onCancel={() => navigate(staffPaths.fieldTickets)}
      onSave={(input, submit, files) => {
        if (
          !customerId ||
          (remote && !ticket && !data.customers.some((customer) => customer.id === customerId && customer.selectable))
        )
          return 'Hãy chọn khách hàng'
        if (proposing && ticket)
          return act(askFieldConfirm(ticket.code, input.proposal.note, input), 'Đã gửi khách xác nhận.', () =>
            navigate(staffPaths.fieldTicket(ticket.code)),
          )
        if (remote)
          return act(
            saveFieldTicket(ticket?.code ?? null, input, submit, { files, requestId }, customerId),
            submit ? 'Đã gửi phiếu thay khách.' : 'Đã lưu nháp.',
            (code) =>
              navigate(submit ? staffPaths.fieldTicket(code) : staffPaths.editFieldTicket(code), { replace: !submit }),
          )

        const result = run(
          (draft, actor) => saveTicketForCustomer(draft, actor, customerId, ticket?.code ?? null, input, submit),
          submit ? 'Đã gửi phiếu thay khách.' : 'Đã lưu nháp.',
        )
        if (!result.ok) return result.error
        navigate(submit ? staffPaths.fieldTicket(result.value) : staffPaths.editFieldTicket(result.value), {
          replace: !submit,
        })
        return null
      }}
      owner={
        <Panel title="Khách hàng">
          <div className="p-5">
            <CustomerPicker
              id="ticket-owner"
              value={customerId}
              disabled={!!ticket}
              onChange={(id) => {
                setCustomerId(id)
                setRequestId(crypto.randomUUID())
              }}
            />
          </div>
        </Panel>
      }
    />
  )
}
