import { useState } from 'react'
import { useParams } from 'react-router-dom'
import Button from '@/components/ui/Button'
import PageHeading from '@/components/ui/PageHeading'
import Panel from '@/components/ui/Panel'
import Tabs from '@/components/ui/Tabs'
import { customerName } from '@/features/manager/common'
import FieldProposalPanel from '@/features/manager/components/FieldProposalPanel'
import FieldMap from '@/features/requests/components/FieldMap'
import MissionTermsFacts from '@/features/requests/components/MissionTermsFacts'
import { Conversation, Facts, ReasonDialog, TicketBadge } from '@/features/requests/components/TicketParts'
import { TicketStatusCard } from '@/features/requests/components/TicketProgress'
import TicketSidePanel from '@/features/requests/components/TicketSidePanel'
import { formatMoment } from '@/features/requests/dates'
import { ticketStatusLabels } from '@/features/requests/labels'
import TicketNotFound from '@/features/requests/pages/TicketNotFound'
import { useRequests } from '@/features/requests/requestsContext'
import { closedStatuses, problemOf } from '@/features/requests/ticketRules'
import {
  awaitsOpinion,
  expertStep,
  expertTickets,
  holderText,
  noteAsExpert,
  returnToManager,
  ticketTypeLabel,
} from '../expertTickets'
import { expertPaths } from '../paths'

export default function ExpertTicketPage() {
  const { code } = useParams()
  const { data, userName, run } = useRequests()
  const [tab, setTab] = useState<'info' | 'messages'>('info')
  const [answering, setAnswering] = useState(false)
  const ticket = expertTickets(data, userName).find((item) => item.code === code)
  if (!ticket) return <TicketNotFound backTo={expertPaths.tickets} text="Phiếu này không được giao cho bạn" />
  const waiting = awaitsOpinion(ticket, userName)
  const step = expertStep(ticket, userName)
  const field = data.fields.find((item) => item.id === ('terms' in ticket ? ticket.terms.fieldId : ticket.fieldId))
  return (
    <>
      <PageHeading
        crumbs={[{ label: 'Phiếu được giao', to: '/nhiem-vu' }, { label: ticket.code }]}
        title={ticket.title}
        subtitle={`Khách hàng: ${customerName(data, ticket.customerId)}`}
        badge={<TicketBadge status={ticket.status} step={step} />}
      />
      <div className="ticket-layout">
        <div className="min-w-0 space-y-5">
          <TicketStatusCard status={ticket.status} accepted={ticket.accepted} step={step}>
            {waiting && (
              <Button icon="send" onClick={() => setAnswering(true)}>
                Gửi ý kiến và trả Manager
              </Button>
            )}
          </TicketStatusCard>
          <Panel title="Chi tiết phiếu">
            <div className="p-5">
              <Tabs
                label="Các phần của phiếu"
                value={tab}
                onChange={setTab}
                tabs={[
                  { value: 'info', label: 'Yêu cầu' },
                  { value: 'messages', label: 'Trao đổi', count: ticket.messages.length },
                ]}
              />
              <div role="tabpanel" aria-label="Nội dung phần đang chọn">
                {tab === 'info' ? (
                  'terms' in ticket ? (
                    <div className="space-y-5">
                      <MissionTermsFacts terms={ticket.terms} fields={data.fields} />
                      <Facts
                        items={[
                          ['Phiên bản yêu cầu', ticket.version],
                          ['Tài liệu đính kèm', ticket.attachments?.join('\n') || 'Không có'],
                        ]}
                      />
                      {field && (
                        <FieldMap
                          title={`Vị trí ${field.name}`}
                          shapes={[{ id: field.id, label: field.name, polygon: field.polygon, pin: field.pin }]}
                        />
                      )}
                    </div>
                  ) : (
                    <FieldProposalPanel ticket={ticket} field={field} />
                  )
                ) : (
                  <Conversation
                    messages={ticket.messages}
                    placeholder="Ghi chú cho Manager, khách không thấy"
                    readOnlyNote="Phiếu đã kết thúc nên chỉ xem lại trao đổi."
                    onSend={
                      !closedStatuses.includes(ticket.status)
                        ? (text) =>
                            problemOf(
                              run(
                                (draft, actor) => noteAsExpert(draft, actor, ticket.code, text),
                                'Đã lưu ghi chú nội bộ.',
                              ),
                            )
                        : undefined
                    }
                  />
                )}
              </div>
            </div>
          </Panel>
        </div>
        <TicketSidePanel
          facts={[
            ['Mã phiếu', ticket.code],
            ['Loại phiếu', ticketTypeLabel(ticket)],
            ['Trạng thái', ticketStatusLabels[ticket.status]],
            ['Khách hàng', customerName(data, ticket.customerId)],
            ['Ngày gửi', ticket.submittedAt && formatMoment(ticket.submittedAt)],
            [ticket.accepted ? 'Manager đã tiếp nhận' : 'Manager phụ trách', ticket.manager ?? 'Chưa có'],
            ['Người xử lý hiện tại', holderText(ticket, userName)],
            ['Cập nhật', formatMoment(ticket.updatedAt)],
          ]}
          history={ticket.history}
          showStatus
        />
      </div>
      {answering && (
        <ReasonDialog
          title="Gửi ý kiến và trả Manager"
          description="Chỉ nhân viên thấy ý kiến này, khách không thấy."
          label="Ý kiến chuyên môn nội bộ"
          placeholder="Ví dụ: Nên giới hạn tốc độ và thu hẹp vùng phun gần khu dân cư"
          confirm="Gửi và trả phiếu"
          onClose={() => setAnswering(false)}
          onConfirm={(text) =>
            problemOf(
              run((draft, actor) => returnToManager(draft, actor, ticket.code, text), 'Đã trả phiếu cho Manager.'),
            )
          }
        />
      )}
    </>
  )
}
