import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Field, Select } from '@/components/ui/FormFields'
import Panel from '@/components/ui/Panel'
import FieldTicketForm from '@/features/requests/components/FieldTicketForm'
import { emptyProposal } from '@/features/requests/fieldTicketRules'
import TicketNotFound from '@/features/requests/pages/TicketNotFound'
import { useRequests } from '@/features/requests/requestsContext'
import { ownFields } from '@/features/requests/ticketRules'
import type { FieldTicketInput } from '@/features/requests/types'
import { customerContact, staffFieldTickets } from '../common'
import { managerFieldActions, saveTicketForCustomer } from '../fieldRules'
import { staffPaths } from '../paths'

const blank: FieldTicketInput = { title: '', action: null, fieldId: null, proposal: emptyProposal() }

/** Manager lập phiếu thay khách: chọn khách trước, phần còn lại giống form của khách. */
export default function ManagerFieldTicketFormPage() {
  const { code } = useParams()
  const { data, userName, remote, run } = useRequests()
  const navigate = useNavigate()
  const ticket = staffFieldTickets(data).find((item) => item.code === code)
  const [customerId, setCustomerId] = useState(ticket?.customerId ?? '')
  if (remote)
    return <TicketNotFound backTo={staffPaths.fieldTickets} text="Lập phiếu thay khách chưa nối với máy chủ" />
  if (code && (!ticket || !managerFieldActions(ticket, userName).edit))
    return <TicketNotFound backTo={staffPaths.fieldTickets} text="Không có bản nháp này" />
  return (
    <FieldTicketForm
      key={`${code ?? ''}-${customerId}`}
      ticket={ticket}
      initial={
        ticket
          ? { title: ticket.title, action: ticket.action, fieldId: ticket.fieldId, proposal: ticket.proposal }
          : blank
      }
      fields={ownFields(data, customerId).filter((field) => field.active)}
      title={ticket ? 'Sửa bản nháp' : 'Tạo phiếu thay khách'}
      subtitle="Dùng khi khách yêu cầu qua điện thoại hoặc gặp trực tiếp. Phiếu thuộc về khách và khách theo dõi được."
      sendNote="Gửi xong, phiếu vào hàng đợi như phiếu khách tự gửi. Bản nháp thì khách chưa thấy."
      onCancel={() => navigate(staffPaths.fieldTickets)}
      onSave={(input, submit) => {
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
            <Field
              label="Lập phiếu thay cho"
              htmlFor="ticket-owner"
              required
              hint={
                ticket ? 'Không đổi khách của phiếu đã lưu.' : 'Đổi khách thì phần đã nhập bên dưới làm lại từ đầu.'
              }
            >
              <Select
                id="ticket-owner"
                value={customerId}
                placeholder="Chọn khách hàng"
                disabled={!!ticket}
                options={data.customers.map(({ id }) => ({ value: id, label: `${customerContact(data, id)} · ${id}` }))}
                onChange={setCustomerId}
              />
            </Field>
          </div>
        </Panel>
      }
    />
  )
}
