import { useFieldImpact } from '../useFieldImpact'
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import Button from '@/components/ui/Button'
import Notice from '@/components/ui/Notice'
import PageHeading from '@/components/ui/PageHeading'
import Panel from '@/components/ui/Panel'
import { ConfirmDialog, Conversation, ReasonDialog, TicketBadge } from '@/features/requests/components/TicketParts'
import SentVersions from '@/features/requests/components/SentVersions'
import { TicketStatusCard, TicketSteps } from '@/features/requests/components/TicketProgress'
import TicketSidePanel from '@/features/requests/components/TicketSidePanel'
import { formatMoment } from '@/features/requests/dates'
import { fieldActionLabels } from '@/features/requests/labels'
import TicketNotFound from '@/features/requests/pages/TicketNotFound'
import { useRequests } from '@/features/requests/requestsContext'
import { fieldVersions } from '@/features/requests/sentVersions'
import type { FieldTicket } from '@/features/requests/types'
import { useSending } from '@/features/requests/useSending'
import { customerContact, staffFieldTickets } from '../common'
import DeactivateFieldDialog from '../components/DeactivateFieldDialog'
import FieldProposalPanel from '../components/FieldProposalPanel'
import HandOverDialog from '../components/HandOverDialog'
import HandedOverNotice from '../components/HandedOverNotice'
import RecallDialog from '../components/RecallDialog'
import ResolveDialog from '../components/ResolveDialog'
import { managerFieldActions } from '../fieldRules'
import { recipients } from '../handOver'
import {
  acceptField,
  askField,
  askFieldConfirm,
  cancelField,
  commentField,
  handOver,
  performField,
  recall,
  rejectField,
  resolveField,
  restartField,
  reviewField,
} from '../managerCommands'
import { managerFieldStep } from '../managerSteps'
import { staffPaths } from '../paths'

type Dialog =
  | 'review'
  | 'accept'
  | 'reject'
  | 'askInfo'
  | 'askConfirm'
  | 'deactivate'
  | 'resolve'
  | 'handOver'
  | 'recall'
  | 'cancel'
  | 'perform'

export default function ManagerFieldTicketPage() {
  const { code } = useParams()
  const { data } = useRequests()
  const ticket = staffFieldTickets(data).find((item) => item.code === code)
  if (!ticket) return <TicketNotFound backTo={staffPaths.fieldTickets} text="Không có phiếu cánh đồng này" />
  return <FieldTicketDetail key={ticket.code} ticket={ticket} />
}

function FieldTicketDetail({ ticket }: { ticket: FieldTicket }) {
  const { data, userName, remote, act } = useRequests()
  const navigate = useNavigate()
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const actions = managerFieldActions(ticket, userName)
  const step = managerFieldStep(ticket, userName)
  const field = data.fields.find((item) => item.id === ticket.fieldId)
  const pendingAdd = ticket.action === 'ADD_FIELD' && !ticket.fieldId
  const stopping = ticket.action === 'DEACTIVATE_FIELD'
  const impact = useFieldImpact(remote && stopping && dialog === 'perform' ? (ticket.fieldId ?? undefined) : undefined)
  const close = () => setDialog(null)
  const { code } = ticket
  const [problem, setProblem] = useState('')
  const { sending, send } = useSending()
  /** Thao tác bấm thẳng, không qua hộp thoại nên câu lỗi hiện ngay dưới thẻ trạng thái. */
  const start = (command: ReturnType<typeof restartField>, success: string) =>
    send(
      () => act(command, success),
      (failure) => setProblem(failure ?? ''),
    )
  const perform = () => {
    if (remote && !pendingAdd && !ticket.done) setDialog('perform')
    else if (stopping) setDialog('deactivate')
    else if (field) navigate(staffPaths.editField(field.id, ticket.code))
    else navigate(staffPaths.newField(ticket.code))
  }
  return (
    <>
      <PageHeading
        crumbs={[{ label: 'Phiếu cánh đồng', to: '/phieu-canh-dong' }, { label: ticket.code }]}
        title={ticket.title}
        subtitle={`Khách hàng: ${customerContact(data, ticket.customerId)}`}
        badge={<TicketBadge status={ticket.status} step={step} />}
        steps={<TicketSteps status={ticket.status} accepted={ticket.accepted} />}
      />
      <div className="ticket-layout">
        <div className="min-w-0 space-y-5">
          <TicketStatusCard status={ticket.status} step={step}>
            {actions.edit ? (
              <Button icon="edit" onClick={() => navigate(staffPaths.editFieldTicket(ticket.code))}>
                Viết tiếp và gửi
              </Button>
            ) : actions.review ? (
              <Button icon="visibility" onClick={() => setDialog('review')}>
                Mở xem xét
              </Button>
            ) : actions.accept ? (
              <div className="flex flex-wrap gap-3">
                <Button icon="check_circle" onClick={() => setDialog('accept')}>
                  Tiếp nhận
                </Button>
                <Button variant="outline" icon="help" onClick={() => setDialog('askInfo')}>
                  Yêu cầu bổ sung
                </Button>
                <Button variant="danger-outline" onClick={() => setDialog('reject')}>
                  Từ chối
                </Button>
              </div>
            ) : actions.restart ? (
              <Button
                icon="restart_alt"
                disabled={sending}
                onClick={() => start(restartField(code), 'Đã bắt đầu xử lý lại.')}
              >
                Bắt đầu xử lý lại
              </Button>
            ) : actions.perform ? (
              <Button icon={stopping ? 'pause_circle' : 'edit'} onClick={perform}>
                {ticket.action ? fieldActionLabels[ticket.action] : 'Thực hiện'}
              </Button>
            ) : actions.resolve ? (
              <div className="flex flex-wrap gap-3">
                <Button icon="task_alt" onClick={() => setDialog('resolve')}>
                  {pendingAdd ? 'Gửi kết quả' : 'Gửi kết quả cho khách'}
                </Button>
                {actions.correct && (
                  <Button variant="outline" icon="edit" onClick={perform}>
                    {pendingAdd ? 'Chỉnh sửa đề xuất' : 'Sửa lại cánh đồng'}
                  </Button>
                )}
              </div>
            ) : null}
          </TicketStatusCard>
          {problem && (
            <Notice tone="error" alert className="">
              {problem}
            </Notice>
          )}
          <HandedOverNotice ticket={ticket} me={userName} onRecall={() => setDialog('recall')} />
          {ticket.status === 'NEEDS_INFO' && ticket.needs && (
            <Notice
              tone="warning"
              className=""
              title={ticket.needPhase === 'post' ? 'Nội dung cần khách xác nhận' : 'Đã yêu cầu khách bổ sung'}
            >
              {ticket.needs}
            </Notice>
          )}
          {ticket.reopenReason && ticket.status === 'IN_PROGRESS' && (
            <Notice tone="warning" className="" title="Khách yêu cầu xử lý lại">
              {ticket.reopenReason}
            </Notice>
          )}
          {ticket.decisionReason && (
            <Notice className="" title={ticket.status === 'REJECTED' ? 'Lý do từ chối' : 'Lý do hủy'}>
              {ticket.decisionReason}
            </Notice>
          )}
          <FieldProposalPanel ticket={ticket} field={field} />
          <SentVersions title="Các lần khách gửi" versions={fieldVersions(ticket)} />
          {ticket.result && (
            <Panel title="Kết quả đã gửi khách" aside={`Phiên bản ${ticket.resultVersion}`}>
              <p className="whitespace-pre-line break-words p-5 text-body-md">{ticket.result}</p>
            </Panel>
          )}
          <Panel title="Trao đổi">
            <div className="p-5">
              <Conversation
                messages={ticket.messages}
                allowInternal
                placeholder="Nhắn cho khách hàng"
                readOnlyNote="Phiếu này không gửi thêm trao đổi được."
                onSend={
                  actions.comment
                    ? (text, internal) =>
                        act(commentField(code, text, internal), internal ? 'Đã lưu ghi chú nội bộ.' : 'Đã gửi.')
                    : undefined
                }
              />
            </div>
          </Panel>
        </div>
        <TicketSidePanel
          facts={[
            ['Mã phiếu', ticket.code],
            ['Khách hàng', customerContact(data, ticket.customerId)],
            ['Hành động', ticket.action && fieldActionLabels[ticket.action]],
            ['Ngày gửi', ticket.submittedAt && formatMoment(ticket.submittedAt)],
            ...(ticket.createdBy ? ([['Người lập thay', ticket.createdBy]] as [string, string][]) : []),
            ['Manager tiếp nhận', ticket.accepted ? ticket.manager : 'Chưa có'],
            ['Người xử lý hiện tại', ticket.assignee === 'customer' ? 'Khách hàng' : (ticket.handler ?? 'Chưa có')],
          ]}
          history={ticket.history}
          showStatus
          action={
            actions.handOver && (
              <div className="space-y-2">
                {actions.askConfirm && (
                  <Button
                    variant="outline"
                    icon="how_to_reg"
                    className="w-full"
                    onClick={() =>
                      remote && ticket.action !== 'DEACTIVATE_FIELD'
                        ? navigate(staffPaths.editFieldTicket(code) + '?deXuat=1')
                        : setDialog('askConfirm')
                    }
                  >
                    Gửi khách xác nhận
                  </Button>
                )}
                <Button variant="outline" icon="person_add" className="w-full" onClick={() => setDialog('handOver')}>
                  Giao người xử lý phiếu
                </Button>
                {actions.cancel && (
                  <Button variant="danger-outline" className="w-full" onClick={() => setDialog('cancel')}>
                    Hủy phiếu
                  </Button>
                )}
              </div>
            )
          }
        />
      </div>
      {dialog === 'review' && (
        <ConfirmDialog
          title={`Xem xét phiếu ${ticket.code}?`}
          description="Bạn sẽ là người chịu trách nhiệm phụ trách phiếu này."
          confirm="Xem xét"
          onClose={close}
          onConfirm={() => act(reviewField(code), 'Đã nhận xem xét phiếu.')}
        />
      )}
      {dialog === 'accept' && (
        <ConfirmDialog
          title={`Tiếp nhận phiếu ${ticket.code}?`}
          description="Bạn chắc chắn tiếp nhận phiếu?"
          confirm="Tiếp nhận"
          onClose={close}
          onConfirm={() => act(acceptField(code), 'Đã tiếp nhận phiếu.')}
        />
      )}
      {dialog === 'reject' && (
        <ReasonDialog
          title={`Từ chối phiếu ${ticket.code}?`}
          description="Khách sẽ thấy lý do này. Phiếu bị từ chối không mở lại được."
          label="Lý do từ chối"
          placeholder="Lý do sẽ gửi cho khách"
          confirm="Từ chối phiếu"
          danger
          onClose={close}
          onConfirm={(text) => act(rejectField(code, text), 'Đã từ chối phiếu.')}
        />
      )}
      {dialog === 'askInfo' && (
        <ReasonDialog
          disableEmptySubmit
          title="Yêu cầu khách bổ sung"
          description="Phiếu chuyển sang khách và quay lại hàng đợi khi khách trả lời."
          label="Thông tin cần bổ sung"
          placeholder="Ví dụ: gửi lại ranh giới phía bờ kênh"
          confirm="Gửi yêu cầu"
          onClose={close}
          onConfirm={(text) => act(askField(code, text), 'Đã gửi yêu cầu.')}
        />
      )}
      {dialog === 'askConfirm' && (
        <ReasonDialog
          title="Gửi khách xác nhận thay đổi"
          description="Dùng khi cách xử lý khác với đề xuất ban đầu của khách."
          label="Nội dung cần khách xác nhận"
          confirm="Gửi khách"
          onClose={close}
          onConfirm={(text) => act(askFieldConfirm(code, text), 'Đã gửi khách xác nhận.')}
        />
      )}
      {dialog === 'handOver' && (
        <HandOverDialog
          people={recipients(userName, data.staff)}
          onClose={close}
          onConfirm={(recipient, note) => act(handOver(code, recipient, note), `Đã giao phiếu cho ${recipient}.`)}
        />
      )}
      {dialog === 'recall' && (
        <RecallDialog
          ticket={ticket}
          onClose={close}
          onConfirm={(reason) => act(recall(code, reason), 'Bạn đã thu hồi phiếu về xử lý.')}
        />
      )}
      {dialog === 'cancel' && (
        <ReasonDialog
          title={`Hủy phiếu ${ticket.code}?`}
          description="Khách sẽ thấy lý do này. Phiếu đã hủy không mở lại được."
          label="Lý do hủy"
          placeholder="Lý do sẽ gửi cho khách"
          confirm="Hủy phiếu"
          danger
          onClose={close}
          onConfirm={(text) => act(cancelField(code, text), 'Đã hủy phiếu.')}
        />
      )}
      {dialog === 'perform' && ticket.action && (
        <ConfirmDialog
          title={`${fieldActionLabels[ticket.action]} theo phiếu ${code}?`}
          description={
            stopping
              ? 'Cánh đồng sẽ ngưng sử dụng và không bật lại được.'
              : 'Hệ thống áp dụng đúng đề xuất của khách. Sau đó bạn vẫn sửa lại được trước khi gửi kết quả.'
          }
          disabled={impact.blocked}
          confirm="Thực hiện"
          onClose={close}
          onConfirm={() => act(performField(code), 'Đã cập nhật cánh đồng. Hãy gửi kết quả cho khách.')}
        >
          {impact.warning}
        </ConfirmDialog>
      )}
      {dialog === 'deactivate' && field && (
        <DeactivateFieldDialog field={field} ticketCode={ticket.code} onClose={close} />
      )}
      {dialog === 'resolve' && (
        <ResolveDialog
          description={
            pendingAdd
              ? 'Chọn Hoàn tất để khách duyệt việc tạo cánh đồng. Với kết quả khác, khách đồng ý sẽ chỉ đóng phiếu.'
              : `Kết quả phiên bản ${ticket.resultVersion + 1}. Khách xem rồi đóng phiếu, hoặc yêu cầu xử lý lại.`
          }
          initialText={pendingAdd ? `Đề xuất thêm cánh đồng ${ticket.proposal.name}.` : `${ticket.done}.`}
          onClose={close}
          onConfirm={(text, level, reason) => act(resolveField(code, text, level, reason), 'Đã gửi kết quả.')}
        />
      )}
    </>
  )
}
