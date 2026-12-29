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
import SentVersions from '../components/SentVersions'
import TicketFiles from '../components/TicketFiles'
import { TicketStatusCard, TicketSteps } from '../components/TicketProgress'
import TicketSidePanel from '../components/TicketSidePanel'
import { formatMoment } from '../dates'
import { mergeFiles } from '../documentRules'
import { canCommentFieldTicket, proposedArea } from '../fieldTicketRules'
import { fieldActionLabels } from '../labels'
import { fieldStep } from '../nextStep'
import { requestPaths } from '../paths'
import { fieldVersions } from '../sentVersions'
import { useRequests } from '../requestsContext'
import { closeField, commentField, confirmField, reopenField, supplementField } from '../ticketCommands'
import { closedStatuses, ownFields, ownFieldTickets } from '../ticketRules'
import TicketNotFound from './TicketNotFound'

type Dialog = 'supplement' | 'rejectChange' | 'confirm' | 'close' | 'reopen' | null

export default function FieldTicketDetailPage() {
  const { code } = useParams()
  const { data, customerId, act, remote } = useRequests()
  const navigate = useNavigate()
  const [dialog, setDialog] = useState<Dialog>(null)
  const [files, setFiles] = useState<string[]>([])
  const [picked, setPicked] = useState<File[]>([])
  const ticket = ownFieldTickets(data, customerId).find((item) => item.code === code)
  if (!ticket) return <TicketNotFound backTo={requestPaths.fieldTickets} />
  if (ticket.status === 'DRAFT') return <Navigate to={requestPaths.editFieldTicket(ticket.code)} replace />

  const createOnClose = ticket.action === 'ADD_FIELD' && !ticket.fieldId && ticket.createOnClose
  const proposal = ticket.pendingProposal ?? ticket.proposal
  const field = ownFields(data, customerId).find((item) => item.id === ticket.fieldId)
  const originalArea = proposedArea(ticket.proposal)
  const area = proposedArea(proposal)
  const proposedAreaText = area === null ? '' : `${formatArea(area)} ha`
  const stopping = ticket.action === 'DEACTIVATE_FIELD'
  const shapes: MapShape[] = [
    ...(field ? [{ id: field.id, label: field.name, polygon: field.polygon, pin: field.pin }] : []),
    ...(ticket.pendingProposal && ticket.proposal.polygon.length
      ? [{ id: 'original', label: 'Bạn đã gửi', polygon: ticket.proposal.polygon, tone: 'inactive' as const }]
      : []),
    ...(proposal.polygon.length
      ? [
          {
            id: 'proposal',
            label: ticket.pendingProposal ? 'Manager đề xuất' : 'Ranh giới trên phiếu',
            polygon: proposal.polygon,
            tone: 'proposal' as const,
          },
        ]
      : []),
  ]
  const step = fieldStep(ticket)
  const close = () => {
    setDialog(null)
    setFiles([])
    setPicked([])
  }
  return (
    <>
      <PageHeading
        crumbs={[{ label: 'Phiếu cánh đồng', to: '/phieu-canh-dong' }, { label: ticket.code }]}
        title={ticket.title}
        badge={<TicketBadge status={ticket.status} step={step} />}
        steps={<TicketSteps status={ticket.status} accepted={ticket.accepted} />}
      />
      <div className="ticket-layout">
        <div className="min-w-0 space-y-5">
          <TicketStatusCard status={ticket.status} step={step} rejectReason={ticket.decisionReason}>
            {ticket.status === 'NEEDS_INFO' && ticket.needPhase === 'pre' ? (
              <Button
                icon="send"
                onClick={() =>
                  remote && !ticket.accepted && ticket.action !== 'DEACTIVATE_FIELD'
                    ? navigate(requestPaths.editFieldTicket(ticket.code))
                    : setDialog('supplement')
                }
              >
                Gửi bổ sung
              </Button>
            ) : ticket.status === 'NEEDS_INFO' ? (
              <div className="flex flex-wrap gap-3">
                <Button
                  disabled={remote && !ticket.pendingProposal}
                  icon="check_circle"
                  onClick={() => setDialog('confirm')}
                >
                  Xác nhận thay đổi
                </Button>
                {remote && (
                  <Button variant="outline" onClick={() => setDialog('rejectChange')}>
                    Yêu cầu chỉnh lại
                  </Button>
                )}
              </div>
            ) : ticket.status === 'RESOLVED' ? (
              <div className="flex flex-wrap gap-3">
                <Button icon="check_circle" onClick={() => setDialog('close')}>
                  {createOnClose ? 'Đồng ý tạo cánh đồng và đóng phiếu' : 'Đồng ý và đóng phiếu'}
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
          {ticket.status === 'CANCELLED' && (
            <Notice tone="error" className="" title="Lý do hủy">
              {ticket.decisionReason || 'Không có ghi chú.'}
            </Notice>
          )}
          {ticket.pendingProposal && (
            <Panel title="Nội dung ban đầu của bạn">
              <div className="p-5">
                <Facts
                  items={[
                    ['Tên', ticket.proposal.name],
                    ['Địa chỉ', ticket.proposal.address],
                    ['Diện tích', originalArea === null ? '—' : formatArea(originalArea) + ' ha'],
                    ['Lý do', ticket.proposal.reason],
                  ]}
                />
              </div>
            </Panel>
          )}
          {ticket.result && (
            <Panel title="Kết quả xử lý">
              {createOnClose && ticket.status === 'RESOLVED' && (
                <p className="px-5 pt-5">
                  Hãy kiểm tra tên, địa chỉ và diện tích bên dưới. Cánh đồng chỉ được tạo khi bạn đồng ý và đóng phiếu.
                </p>
              )}
              <p className="whitespace-pre-line p-5 text-body-md">{ticket.result}</p>
            </Panel>
          )}
          <Panel
            title={
              stopping ? 'Cánh đồng đề nghị ngưng' : field ? 'Thay đổi bạn đề xuất' : 'Thông tin cánh đồng trên phiếu'
            }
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
                        <th scope="col">{ticket.pendingProposal ? 'Manager đề xuất' : 'Bạn đề xuất'}</th>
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
              {!stopping && <Facts items={[['Giấy tờ đất', <TicketFiles key="files" ticket={ticket} />]]} />}
              {!stopping && proposal.note && <Facts items={[['Ghi chú của bạn', proposal.note]]} />}
            </div>
          </Panel>
          <SentVersions title="Các lần bạn gửi" versions={fieldVersions(ticket)} />
          <Panel title="Trao đổi với đội vận hành">
            <div className="p-5">
              <Conversation
                messages={ticket.messages.filter((message) => !message.internal)}
                readOnlyNote="Phiếu đã kết thúc nên chỉ xem lại trao đổi."
                onSend={
                  canCommentFieldTicket(ticket)
                    ? (text) => act(commentField(ticket.code, text), 'Đã gửi trao đổi.')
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
          onConfirm={(text) => act(supplementField(ticket.code, text, files, picked), 'Đã gửi bổ sung.')}
        >
          {!stopping && (
            <DocumentPicker
              id="supplement-files"
              label="Giấy tờ gửi thêm"
              note="Không bắt buộc."
              names={files}
              sent={ticket.attachments}
              onChange={setFiles}
              onFiles={(added) => setPicked((current) => mergeFiles(current, added))}
            />
          )}
        </ReasonDialog>
      )}
      {dialog === 'rejectChange' && (
        <ReasonDialog
          title="Yêu cầu chỉnh lại"
          description={ticket.needs}
          label="Nội dung và lý do cần chỉnh"
          confirm="Gửi yêu cầu"
          onClose={close}
          onConfirm={(text) => act(confirmField(ticket.code, text), 'Đã yêu cầu chỉnh lại.')}
        />
      )}
      {dialog === 'confirm' && (
        <ConfirmDialog
          title="Xác nhận thay đổi?"
          description="Manager sẽ tiếp tục xử lý theo nội dung vừa thống nhất."
          confirm="Xác nhận thay đổi"
          onClose={close}
          onConfirm={() => act(confirmField(ticket.code, undefined, picked, files), 'Đã xác nhận thay đổi.')}
        >
          {remote && !stopping && (
            <DocumentPicker
              id="change-files"
              label="Giấy tờ đất bổ sung"
              note="Cần giấy tờ khi thay đổi ranh giới hoặc diện tích nếu phiếu chưa có giấy tờ."
              names={files}
              sent={ticket.attachments}
              onChange={setFiles}
              onFiles={(added) => setPicked((current) => mergeFiles(current, added))}
            />
          )}
        </ConfirmDialog>
      )}
      {dialog === 'close' && (
        <ConfirmDialog
          title="Đồng ý kết quả và đóng phiếu?"
          description={
            createOnClose
              ? `Khi bạn đồng ý, hệ thống sẽ thêm cánh đồng “${proposal.name}” vào danh sách của bạn và đóng phiếu.`
              : 'Phiếu đã đóng không mở lại được. Nếu kết quả chưa đúng, hãy chọn Yêu cầu xử lý lại.'
          }
          confirm={createOnClose ? 'Đồng ý tạo cánh đồng và đóng phiếu' : 'Đồng ý và đóng phiếu'}
          onClose={close}
          onConfirm={() => act(closeField(ticket.code), 'Đã đóng phiếu.')}
        />
      )}
      {dialog === 'reopen' && (
        <ReasonDialog
          title="Yêu cầu xử lý lại"
          description="Phiếu quay lại người vừa gửi kết quả cho bạn."
          label="Lý do yêu cầu xử lý lại"
          confirm="Gửi yêu cầu"
          onClose={close}
          onConfirm={(text) => act(reopenField(ticket.code, text), 'Đã gửi yêu cầu xử lý lại.')}
        />
      )}
    </>
  )
}
