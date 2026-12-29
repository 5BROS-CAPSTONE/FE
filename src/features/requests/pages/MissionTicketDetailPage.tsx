import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Badge } from '@/components/ui/Badge'
import Button from '@/components/ui/Button'
import { Field } from '@/components/ui/FormFields'
import { inputClass } from '@/components/ui/inputClass'
import Notice from '@/components/ui/Notice'
import PageHeading from '@/components/ui/PageHeading'
import Panel from '@/components/ui/Panel'
import DocumentPicker from '../components/DocumentPicker'
import MissionTermsFacts from '../components/MissionTermsFacts'
import ResultText from '../components/ResultText'
import SentVersions from '../components/SentVersions'
import SharedFlights from '../components/SharedFlights'
import TicketFiles from '../components/TicketFiles'
import { ConfirmDialog, Conversation, Facts, ReasonDialog, TicketBadge } from '../components/TicketParts'
import { TicketStatusCard, TicketSteps } from '../components/TicketProgress'
import TicketSidePanel from '../components/TicketSidePanel'
import { formatMoment } from '../dates'
import { changeStatusLabels } from '../labels'
import { mergeFiles } from '../documentRules'
import { missionActions } from '../missionTicketRules'
import { missionStep } from '../nextStep'
import { requestPaths } from '../paths'
import { missionVersions } from '../sentVersions'
import { useRequests } from '../requestsContext'
import {
  cancelMission,
  closeMission,
  commentMission,
  reopenMission,
  requestCancel,
  supplementMission,
} from '../ticketCommands'
import { ownFields, ownMissionTickets } from '../ticketRules'
import type { MissionTicket } from '../types'
import { useSending } from '../useSending'
import TicketNotFound from './TicketNotFound'

type Dialog = 'cancel' | 'requestCancel' | 'close' | 'reopen' | null

export default function MissionTicketDetailPage() {
  const { code } = useParams()
  const { data, customerId } = useRequests()
  const ticket = ownMissionTickets(data, customerId).find((item) => item.code === code)
  if (!ticket) return <TicketNotFound backTo={requestPaths.missionTickets} />
  return <MissionTicketDetail key={ticket.code} ticket={ticket} />
}

function MissionTicketDetail({ ticket }: { ticket: MissionTicket }) {
  const { data, customerId, act } = useRequests()
  const navigate = useNavigate()
  const [dialog, setDialog] = useState<Dialog>(null)
  const [supplement, setSupplement] = useState('')
  const [supplementError, setSupplementError] = useState('')
  const [files, setFiles] = useState<string[]>([])
  const [picked, setPicked] = useState<File[]>([])
  const { sending, send } = useSending()
  const fields = ownFields(data, customerId)
  const actions = missionActions(ticket)
  const step = missionStep(ticket)
  const close = () => setDialog(null)
  const { cancelRequest } = ticket
  // Đề xuất đang chờ đã nằm ở thẻ đầu trang, không nhắc lại lần nữa.
  const pastChanges = ticket.changes.filter((change) => change.status !== 'PENDING')

  return (
    <>
      <PageHeading
        crumbs={[{ label: 'Phiếu nhiệm vụ', to: '/quan-ly-phieu' }, { label: ticket.code }]}
        title={ticket.title}
        badge={<TicketBadge status={ticket.status} step={step} />}
        steps={<TicketSteps status={ticket.status} accepted={ticket.accepted} />}
      />
      <div className="ticket-layout">
        <div className="min-w-0 space-y-5">
          <TicketStatusCard status={ticket.status} step={step} rejectReason={ticket.cancelReason}>
            {actions.supplement ? (
              <form
                onSubmit={(event) => {
                  event.preventDefault()
                  send(
                    () => act(supplementMission(ticket.code, supplement, files, picked), 'Đã gửi bổ sung thông tin.'),
                    (problem) => {
                      setSupplementError(problem ?? '')
                      if (!problem) setFiles([])
                    },
                  )
                }}
              >
                <Field label="Nội dung bổ sung" htmlFor="mission-supplement" required error={supplementError}>
                  <textarea
                    id="mission-supplement"
                    className={inputClass(supplementError)}
                    maxLength={2000}
                    value={supplement}
                    onChange={(event) => setSupplement(event.target.value)}
                  />
                </Field>
                <div className="mt-4">
                  <DocumentPicker
                    id="mission-supplement-files"
                    label="Tài liệu gửi thêm"
                    note="Không bắt buộc."
                    names={files}
                    sent={ticket.attachments}
                    onChange={setFiles}
                    onFiles={(added) => setPicked((current) => mergeFiles(current, added))}
                  />
                </div>
                <div className="mt-3 flex flex-wrap gap-3">
                  <Button type="submit" icon="send" disabled={sending}>
                    {sending ? 'Đang gửi…' : 'Gửi bổ sung'}
                  </Button>
                  {actions.revise && (
                    <Button
                      variant="outline"
                      icon="edit"
                      onClick={() =>
                        navigate(requestPaths.editMissionTicket(ticket.code), { state: { note: supplement } })
                      }
                    >
                      Sửa thông tin phiếu
                    </Button>
                  )}
                </div>
              </form>
            ) : actions.respondChange ? (
              <Button icon="compare_arrows" onClick={() => navigate(requestPaths.missionChange(ticket.code))}>
                Xem và phản hồi
              </Button>
            ) : actions.decideResult ? (
              <div className="flex flex-wrap gap-3">
                <Button icon="check_circle" onClick={() => setDialog('close')}>
                  Đồng ý và đóng phiếu
                </Button>
                <Button variant="outline" icon="undo" onClick={() => setDialog('reopen')}>
                  Yêu cầu xử lý lại
                </Button>
              </div>
            ) : actions.edit ? (
              <Button icon="edit" onClick={() => navigate(requestPaths.editMissionTicket(ticket.code))}>
                Viết tiếp và gửi
              </Button>
            ) : null}
          </TicketStatusCard>
          {cancelRequest?.status === 'PENDING' && (
            <Notice className="" title="Lý do bạn xin hủy">
              {cancelRequest.reason}
            </Notice>
          )}
          {cancelRequest?.status === 'APPROVED' && (
            <Notice tone="success" className="" title="Yêu cầu hủy đã được duyệt">
              {cancelRequest.response || cancelRequest.reason}
            </Notice>
          )}
          {cancelRequest?.status === 'REJECTED' && (
            <Notice tone="error" className="" title="Yêu cầu hủy không được duyệt">
              {cancelRequest.response}
            </Notice>
          )}
          {ticket.status === 'CANCELLED' && ticket.cancelReason && (
            <Notice className="" title="Lý do hủy">
              {ticket.cancelReason}
            </Notice>
          )}
          {ticket.results.length > 0 && (
            <Panel title="Kết quả xử lý">
              <ul className="divide-y divide-outline-variant">
                {ticket.results.toReversed().map((result, index) => (
                  <li key={index} className="p-5">
                    <ResultText result={result} />
                    <p className="mt-1 text-body-sm text-on-surface-variant">
                      {ticket.results.length > 1 && `Lần ${ticket.results.length - index} · `}
                      {result.actor} · {formatMoment(result.at)}
                    </p>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
          <SharedFlights ticket={ticket} />
          <Panel title="Nội dung yêu cầu" aside={ticket.version > 1 ? `Phiên bản ${ticket.version}` : undefined}>
            <div className="space-y-5 p-5">
              <MissionTermsFacts terms={ticket.terms} fields={fields} />
              <Facts items={[['Tài liệu đính kèm', <TicketFiles key="files" ticket={ticket} />]]} />
            </div>
          </Panel>
          <SentVersions title="Các lần bạn gửi" versions={missionVersions(ticket, fields)} />
          {pastChanges.length > 0 && (
            <Panel title="Các lần thay đổi">
              <ul className="divide-y divide-outline-variant">
                {pastChanges.toReversed().map((change, index) => (
                  <li key={index} className="p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Link
                        to={`${requestPaths.missionChange(ticket.code)}?phienBan=${change.version}`}
                        className="text-body-md font-semibold text-primary underline underline-offset-4"
                      >
                        Phiên bản {change.version}
                      </Link>
                      <Badge tone={changeStatusLabels[change.status].tone}>
                        {changeStatusLabels[change.status].label}
                      </Badge>
                    </div>
                    <p className="mt-1 text-body-sm">{change.reason}</p>
                    {change.reply && <p className="mt-1 text-body-sm">Bạn phản hồi: {change.reply}</p>}
                    <p className="mt-1 text-body-sm text-on-surface-variant">
                      {change.proposedBy} · {formatMoment(change.proposedAt)}
                    </p>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
          {ticket.status !== 'DRAFT' && (
            <Panel title="Trao đổi với đội vận hành">
              <div className="p-5">
                <Conversation
                  messages={ticket.messages.filter((message) => !message.internal)}
                  readOnlyNote="Bạn nhắn được khi phiếu đang chờ bạn bổ sung, xác nhận thay đổi hoặc xác nhận kết quả."
                  onSend={
                    actions.comment ? (text) => act(commentMission(ticket.code, text), 'Đã gửi trao đổi.') : undefined
                  }
                />
              </div>
            </Panel>
          )}
        </div>
        <TicketSidePanel
          facts={[
            ['Mã phiếu', ticket.code],
            ['Ngày gửi', ticket.submittedAt ? formatMoment(ticket.submittedAt) : 'Chưa gửi'],
            ['Manager phụ trách', ticket.manager ?? 'Chưa có'],
          ]}
          history={ticket.history.filter((entry) => !entry.internal)}
          action={
            actions.cancel ? (
              <Button variant="danger-outline" className="w-full" onClick={() => setDialog('cancel')}>
                Hủy phiếu
              </Button>
            ) : actions.requestCancel ? (
              <Button variant="danger-outline" className="w-full" onClick={() => setDialog('requestCancel')}>
                Yêu cầu hủy
              </Button>
            ) : undefined
          }
        />
      </div>

      {dialog === 'cancel' && (
        <ReasonDialog
          title={`Hủy phiếu ${ticket.code}?`}
          description="Phiếu chưa được tiếp nhận nên sẽ hủy ngay và không mở lại được."
          label="Lý do hủy"
          confirm="Hủy phiếu"
          danger
          onClose={close}
          onConfirm={(text) => act(cancelMission(ticket.code, text), 'Đã hủy phiếu.')}
        />
      )}
      {dialog === 'requestCancel' && (
        <ReasonDialog
          title={`Yêu cầu hủy phiếu ${ticket.code}`}
          description="Phiếu đã được tiếp nhận nên cần Manager duyệt. Trong lúc chờ, phiếu giữ nguyên trạng thái."
          label="Lý do hủy"
          confirm="Gửi yêu cầu hủy"
          danger
          onClose={close}
          onConfirm={(text) => act(requestCancel(ticket.code, text), 'Đã gửi yêu cầu hủy.')}
        />
      )}
      {dialog === 'close' && (
        <ConfirmDialog
          title="Đồng ý kết quả và đóng phiếu?"
          description="Phiếu đã đóng không mở lại được. Nếu kết quả chưa đúng, hãy chọn Yêu cầu xử lý lại."
          confirm="Đồng ý và đóng phiếu"
          onClose={close}
          onConfirm={() => act(closeMission(ticket.code), 'Đã đóng phiếu.')}
        />
      )}
      {dialog === 'reopen' && (
        <ReasonDialog
          title="Yêu cầu xử lý lại"
          description="Phiếu quay lại Manager phụ trách để xử lý tiếp."
          label="Lý do yêu cầu xử lý lại"
          confirm="Gửi yêu cầu"
          onClose={close}
          onConfirm={(text) => act(reopenMission(ticket.code, text), 'Đã gửi yêu cầu xử lý lại.')}
        />
      )}
    </>
  )
}
