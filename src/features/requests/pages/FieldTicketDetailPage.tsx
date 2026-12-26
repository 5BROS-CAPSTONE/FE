import { useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import Button from '@/components/ui/Button'
import Notice from '@/components/ui/Notice'
import PageHeading from '@/components/ui/PageHeading'
import Panel from '@/components/ui/Panel'
import { formatArea } from '@/features/operations/geometry'
import DocumentPicker from '../components/DocumentPicker'
import FieldMap, { type MapShape } from '../components/FieldMap'
import { ConfirmDialog, Conversation, Facts, ReasonDialog, TicketBadge } from '../components/TicketParts'
import { TicketStatusCard } from '../components/TicketProgress'
import TicketSidePanel from '../components/TicketSidePanel'
import { formatMoment } from '../dates'
import {
  canCommentFieldTicket,
  closeFieldTicket,
  commentFieldTicket,
  confirmFieldChange,
  proposedArea,
  reopenFieldTicket,
  supplementFieldTicket,
} from '../fieldTicketRules'
import { fieldActionLabels } from '../labels'
import { fieldStep } from '../nextStep'
import { requestPaths } from '../paths'
import { useRequests } from '../requestsContext'
import { closedStatuses, ownFields, ownFieldTickets, problemOf } from '../ticketRules'
import TicketNotFound from './TicketNotFound'

type Dialog = 'supplement' | 'confirm' | 'close' | 'reopen' | null

export default function FieldTicketDetailPage() {
  const { code } = useParams()
  const { data, customerId, run } = useRequests()
  const navigate = useNavigate()
  const [dialog, setDialog] = useState<Dialog>(null)
  const [files, setFiles] = useState<string[]>([])
  const ticket = ownFieldTickets(data, customerId).find((item) => item.code === code)
  if (!ticket) return <TicketNotFound backTo={requestPaths.fieldTickets} />
  if (ticket.status === 'DRAFT') return <Navigate to={requestPaths.editFieldTicket(ticket.code)} replace />

  const { proposal } = ticket
  const field = ownFields(data, customerId).find((item) => item.id === ticket.fieldId)
  const area = proposedArea(proposal)
  const proposedAreaText = area === null ? '' : `${formatArea(area)} ha`
  const stopping = ticket.action === 'DEACTIVATE_FIELD'
  const shapes: MapShape[] = [
    ...(field ? [{ id: field.id, label: field.name, polygon: field.polygon, pin: field.pin }] : []),
    ...(proposal.polygon.length
      ? [{ id: 'proposal', label: 'Đề xuất của bạn', polygon: proposal.polygon, tone: 'proposal' as const }]
      : []),
  ]
  const step = fieldStep(ticket)
  const close = () => {
    setDialog(null)
    setFiles([])
  }
  return (
    <>
      <PageHeading
        crumbs={[{ label: 'Phiếu cánh đồng', to: '/phieu-canh-dong' }, { label: ticket.code }]}
        title={ticket.title}
        badge={<TicketBadge status={ticket.status} step={step} />}
      />
      <div className="ticket-layout">
        <div className="min-w-0 space-y-5">
          <TicketStatusCard status={ticket.status} accepted={ticket.accepted} step={step}>
            {ticket.status === 'NEEDS_INFO' && ticket.needPhase === 'pre' ? (
              <Button icon="send" onClick={() => setDialog('supplement')}>
                Gửi bổ sung
              </Button>
            ) : ticket.status === 'NEEDS_INFO' ? (
              <Button icon="check_circle" onClick={() => setDialog('confirm')}>
                Xác nhận thay đổi
              </Button>
            ) : ticket.status === 'RESOLVED' ? (
              <div className="flex flex-wrap gap-3">
                <Button icon="check_circle" onClick={() => setDialog('close')}>
                  Đồng ý và đóng phiếu
                </Button>
                <Button variant="outline" icon="undo" onClick={() => setDialog('reopen')}>
                  Yêu cầu xử lý lại
                </Button>
              </div>
            ) : closedStatuses.includes(ticket.status) ? (
              <Button variant="outline" icon="add" onClick={() => navigate(requestPaths.newFieldTicket())}>
                Tạo phiếu mới
              </Button>
            ) : null}
          </TicketStatusCard>
          {ticket.status === 'RE_OPEN' && (
            <Notice tone="warning" className="" title="Lý do yêu cầu xử lý lại">
              {ticket.reopenReason}
            </Notice>
          )}
          {(ticket.status === 'REJECTED' || ticket.status === 'CANCELLED') && (
            <Notice tone="error" className="" title={ticket.status === 'REJECTED' ? 'Lý do từ chối' : 'Lý do hủy'}>
              {ticket.decisionReason || 'Không có ghi chú.'}
            </Notice>
          )}
          {ticket.result && (
            <Panel title="Kết quả xử lý">
              <p className="p-5 text-body-md">{ticket.result}</p>
            </Panel>
          )}
          <Panel
            title={stopping ? 'Cánh đồng đề nghị ngưng' : field ? 'Thay đổi bạn đề xuất' : 'Cánh đồng bạn đề xuất'}
          >
            <div className="space-y-5 p-5">
              {shapes.length > 0 && <FieldMap title="Vị trí cánh đồng trên phiếu" shapes={shapes} />}
              {field && !stopping ? (
                <div className="overflow-x-auto">
                  <table className="compare-table">
                    <thead>
                      <tr>
                        <th scope="col">Thông tin</th>
                        <th scope="col">Hiện tại</th>
                        <th scope="col">Bạn đề xuất</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[
                        ['Tên', field.name, proposal.name],
                        ['Diện tích', `${formatArea(field.areaHa)} ha`, proposedAreaText],
                        ['Địa chỉ', field.address, proposal.address],
                      ].map(([label, current, next]) => (
                        <tr key={label} data-changed={current !== next}>
                          <th scope="row">{label}</th>
                          <td>{current || '—'}</td>
                          <td>{next || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <Facts
                  items={
                    field
                      ? [
                          ['Tên', field.name],
                          ['Diện tích', `${formatArea(field.areaHa)} ha`],
                          ['Địa chỉ', field.address],
                        ]
                      : [
                          ['Tên', proposal.name],
                          ['Diện tích', proposedAreaText],
                          ['Địa chỉ', proposal.address],
                        ]
                  }
                />
              )}
              {stopping && <Facts items={[['Lý do ngưng', proposal.reason]]} />}
              {!stopping && <Facts items={[['Giấy tờ đất', ticket.attachments?.join('\n') || 'Không có']]} />}
              {!stopping && proposal.note && <Facts items={[['Ghi chú của bạn', proposal.note]]} />}
            </div>
          </Panel>
          <Panel title="Trao đổi với đội vận hành">
            <div className="p-5">
              <Conversation
                messages={ticket.messages.filter((message) => !message.internal)}
                readOnlyNote="Phiếu đã kết thúc nên chỉ xem lại trao đổi."
                onSend={
                  canCommentFieldTicket(ticket)
                    ? (text) =>
                        problemOf(
                          run((data, actor) => commentFieldTicket(data, actor, ticket.code, text), 'Đã gửi trao đổi.'),
                        )
                    : undefined
                }
              />
            </div>
          </Panel>
        </div>
        <TicketSidePanel
          facts={[
            ['Mã phiếu', ticket.code],
            ['Yêu cầu', ticket.action && fieldActionLabels[ticket.action]],
            ['Ngày gửi', ticket.submittedAt && formatMoment(ticket.submittedAt)],
            ['Manager phụ trách', ticket.manager ?? 'Chưa có'],
          ]}
          history={ticket.history.filter((entry) => !entry.internal)}
        />
      </div>
      {dialog === 'supplement' && (
        <ReasonDialog
          title="Gửi bổ sung thông tin"
          description={ticket.needs}
          label="Nội dung bổ sung"
          confirm="Gửi bổ sung"
          onClose={close}
          onConfirm={(text) =>
            problemOf(
              run((data, actor) => supplementFieldTicket(data, actor, ticket.code, text, files), 'Đã gửi bổ sung.'),
            )
          }
        >
          {!stopping && (
            <DocumentPicker
              id="supplement-files"
              label="Giấy tờ gửi thêm"
              note="Không bắt buộc."
              names={files}
              sent={ticket.attachments}
              onChange={setFiles}
            />
          )}
        </ReasonDialog>
      )}
      {dialog === 'confirm' && (
        <ConfirmDialog
          title="Xác nhận thay đổi?"
          description="Manager sẽ tiếp tục xử lý theo nội dung vừa thống nhất."
          confirm="Xác nhận thay đổi"
          onClose={close}
          onConfirm={() =>
            problemOf(run((data, actor) => confirmFieldChange(data, actor, ticket.code), 'Đã xác nhận thay đổi.'))
          }
        />
      )}
      {dialog === 'close' && (
        <ConfirmDialog
          title="Đồng ý kết quả và đóng phiếu?"
          description="Phiếu đã đóng không mở lại được. Nếu kết quả chưa đúng, hãy chọn Yêu cầu xử lý lại."
          confirm="Đồng ý và đóng phiếu"
          onClose={close}
          onConfirm={() =>
            problemOf(run((data, actor) => closeFieldTicket(data, actor, ticket.code), 'Đã đóng phiếu.'))
          }
        />
      )}
      {dialog === 'reopen' && (
        <ReasonDialog
          title="Yêu cầu xử lý lại"
          description="Phiếu quay lại Manager đã tiếp nhận."
          label="Lý do yêu cầu xử lý lại"
          confirm="Gửi yêu cầu"
          onClose={close}
          onConfirm={(text) =>
            problemOf(
              run((data, actor) => reopenFieldTicket(data, actor, ticket.code, text), 'Đã gửi yêu cầu xử lý lại.'),
            )
          }
        />
      )}
    </>
  )
}
