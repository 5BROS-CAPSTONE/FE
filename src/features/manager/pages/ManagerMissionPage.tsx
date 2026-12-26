import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import Button from '@/components/ui/Button'
import DataTable from '@/components/ui/DataTable'
import EmptyState from '@/components/ui/EmptyState'
import Notice from '@/components/ui/Notice'
import PageHeading from '@/components/ui/PageHeading'
import Panel from '@/components/ui/Panel'
import Tabs from '@/components/ui/Tabs'
import FieldMap from '@/features/requests/components/FieldMap'
import MissionTermsFacts from '@/features/requests/components/MissionTermsFacts'
import {
  ConfirmDialog,
  Conversation,
  Facts,
  ReasonDialog,
  TicketBadge,
} from '@/features/requests/components/TicketParts'
import ResultText from '@/features/requests/components/ResultText'
import { TicketStatusCard } from '@/features/requests/components/TicketProgress'
import TicketSidePanel from '@/features/requests/components/TicketSidePanel'
import { formatDay, formatMoment } from '@/features/requests/dates'
import { shiftLabels } from '@/features/requests/labels'
import TicketNotFound from '@/features/requests/pages/TicketNotFound'
import { useRequests } from '@/features/requests/requestsContext'
import { problemOf } from '@/features/requests/ticketRules'
import type { MissionTicket, RequestsData } from '@/features/requests/types'
import type { Actor } from '@/features/requests/ticketRules'
import { customerContact, staffMissionTickets } from '../common'
import HandOverDialog from '../components/HandOverDialog'
import HandedOverNotice from '../components/HandedOverNotice'
import ChangeList from '../components/ChangeList'
import { LogBadge } from '../components/LogRow'
import PostFlightReview from '../components/PostFlightReview'
import ProposeDialog from '../components/ProposeDialog'
import RecallDialog from '../components/RecallDialog'
import ResolveDialog from '../components/ResolveDialog'
import { handOver, recall, recipients } from '../handOver'
import { managerMissionStep } from '../managerSteps'
import { flownLogs } from '../reports'
import {
  acceptMission,
  askMission,
  canSendResult,
  cancelMission,
  commentMission,
  decideMissionCancel,
  hasFlown,
  isFlying,
  managerMissionActions,
  proposeMission,
  rejectMission,
  resolveMission,
  restartMission,
  reviewMission,
} from '../missionRules'
import { staffPaths } from '../paths'
import { missionArea, returnedLog, slotText } from '../planning'
import { useDroneResources } from '../useDroneResources'

type Dialog =
  | 'accept'
  | 'reject'
  | 'ask'
  | 'assign'
  | 'recall'
  | 'proposeTime'
  | 'proposeScope'
  | 'resolve'
  | 'cancel'
  | 'approveCancel'
  | 'declineCancel'
type Tab = 'info' | 'logs' | 'supplement' | 'changes' | 'results' | 'messages'

const cancelLabels = { PENDING: 'chờ duyệt', APPROVED: 'đã duyệt', REJECTED: 'không duyệt' } as const

export default function ManagerMissionPage() {
  const { code } = useParams()
  const { data } = useRequests()
  const ticket = staffMissionTickets(data).find((item) => item.code === code)
  if (!ticket) return <TicketNotFound backTo={staffPaths.missionTickets} text="Không có phiếu nhiệm vụ này" />
  return <MissionDetail key={ticket.code} ticket={ticket} />
}

function MissionDetail({ ticket }: { ticket: MissionTicket }) {
  const { data, userName, run } = useRequests()
  const navigate = useNavigate()
  const drones = useDroneResources()
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const [tab, setTab] = useState<Tab>('info')
  const actions = managerMissionActions(ticket, userName)
  const step = managerMissionStep(ticket, userName)
  const field = data.fields.find((item) => item.id === ticket.terms.fieldId)
  const close = () => setDialog(null)
  /** Chạy một thao tác trên phiếu này; trả câu lỗi hoặc null. */
  const act = (action: (data: RequestsData, actor: Actor, code: string) => void, success: string) =>
    problemOf(run((draft, actor) => action(draft, actor, ticket.code), success))
  // Câu trả lời của khách nằm trong trao đổi, ngay lúc phiếu ghi nhận khách đã bổ sung.
  const suppliedAt = ticket.history.findLast((entry) => entry.label === 'Khách gửi bổ sung thông tin')?.at
  const supplied = ticket.messages.find((message) => message.at === suppliedAt)
  const cancelRequest = ticket.cancelRequest
  const stepElsewhere = step.needsYou && step.to !== staffPaths.missionTicket(ticket.code)
  const secondary = [
    actions.ask && ticket.accepted && { label: 'Yêu cầu bổ sung', icon: 'help', dialog: 'ask' as const },
    actions.assign && { label: 'Giao người xử lý phiếu', icon: 'person_add', dialog: 'assign' as const },
  ].filter((item) => !!item)

  return (
    <>
      <PageHeading
        crumbs={[{ label: 'Phiếu nhiệm vụ', to: '/quan-ly-phieu' }, { label: ticket.code }]}
        title={ticket.title}
        subtitle={`Khách hàng: ${customerContact(data, ticket.customerId)}`}
        badge={<TicketBadge status={ticket.status} step={step} />}
      />
      <div className="ticket-layout">
        <div className="min-w-0 space-y-5">
          <TicketStatusCard status={ticket.status} accepted={ticket.accepted} step={step}>
            {actions.decideCancel ? (
              <>
                <p className="mb-3 text-body-sm">
                  {customerContact(data, ticket.customerId)} gửi lúc {formatMoment(ticket.cancelRequest!.at)}
                </p>
                <div className="flex flex-wrap gap-3">
                  <Button icon="check_circle" disabled={isFlying(ticket)} onClick={() => setDialog('approveCancel')}>
                    Duyệt hủy
                  </Button>
                  <Button variant="outline" onClick={() => setDialog('declineCancel')}>
                    Không duyệt
                  </Button>
                </div>
                {isFlying(ticket) && (
                  <p className="mt-3 text-body-sm">Đang có chuyến bay. Chờ hạ cánh rồi mới duyệt hủy được.</p>
                )}
              </>
            ) : actions.review ? (
              <Button icon="visibility" onClick={() => act(reviewMission, 'Đã nhận xem xét phiếu.')}>
                Mở xem xét
              </Button>
            ) : actions.accept ? (
              <div className="flex flex-wrap gap-3">
                <Button icon="check_circle" onClick={() => setDialog('accept')}>
                  Tiếp nhận
                </Button>
                <Button variant="outline" icon="help" onClick={() => setDialog('ask')}>
                  Yêu cầu bổ sung
                </Button>
                <Button variant="danger-outline" onClick={() => setDialog('reject')}>
                  Từ chối
                </Button>
              </div>
            ) : actions.restart ? (
              <Button icon="restart_alt" onClick={() => act(restartMission, 'Đã bắt đầu xử lý lại.')}>
                Bắt đầu xử lý lại
              </Button>
            ) : actions.resolve ? (
              <div className="flex flex-wrap gap-3">
                {stepElsewhere && (
                  <Button icon="arrow_forward" onClick={() => navigate(step.to)}>
                    {step.cta}
                  </Button>
                )}
                {canSendResult(ticket) && (
                  <Button
                    variant={stepElsewhere ? 'outline' : 'primary'}
                    icon="task_alt"
                    onClick={() => setDialog('resolve')}
                  >
                    Gửi kết quả cho khách
                  </Button>
                )}
              </div>
            ) : null}
          </TicketStatusCard>
          <HandedOverNotice ticket={ticket} me={userName} onRecall={() => setDialog('recall')} />
          {(ticket.status === 'REJECTED' || ticket.status === 'CANCELLED') && ticket.cancelReason && (
            <Notice className="" title={ticket.status === 'REJECTED' ? 'Lý do từ chối' : 'Lý do hủy'}>
              {ticket.cancelReason}
            </Notice>
          )}
          {cancelRequest && !actions.decideCancel && (
            <Notice
              tone={cancelRequest.status === 'PENDING' ? 'warning' : 'info'}
              className=""
              title={`Khách xin hủy phiếu (${cancelLabels[cancelRequest.status]})`}
            >
              {cancelRequest.reason}
              <small className="mt-1 block">
                {customerContact(data, ticket.customerId)} · {formatMoment(cancelRequest.at)}
              </small>
              {cancelRequest.response && <span className="mt-1 block">Phản hồi: {cancelRequest.response}</span>}
            </Notice>
          )}
          <Panel title="Chi tiết phiếu">
            <div className="p-5">
              <Tabs
                label="Các phần của phiếu"
                value={tab}
                onChange={setTab}
                tabs={[
                  { value: 'info', label: 'Thông tin' },
                  { value: 'logs', label: 'Log bay', count: ticket.logs.length },
                  ...(ticket.requested ? [{ value: 'supplement' as const, label: 'Bổ sung' }] : []),
                  { value: 'changes', label: 'Thay đổi', count: ticket.changes.length },
                  { value: 'results', label: 'Kết quả', count: ticket.results.length },
                  { value: 'messages', label: 'Trao đổi', count: ticket.messages.length },
                ]}
              />
              <div role="tabpanel" aria-label="Nội dung phần đang chọn">
                {tab === 'info' && (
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
                )}
                {tab === 'logs' && (
                  <div className="space-y-4">
                    {ticket.logs.length ? (
                      <div className="rounded-lg border border-outline-variant">
                        <DataTable
                          label="Log bay của phiếu"
                          rows={ticket.logs.toReversed()}
                          keyOf={(log) => String(log.number)}
                          columns={[
                            {
                              label: 'Log bay',
                              cell: (log) => (
                                <>
                                  <Link to={staffPaths.log(ticket.code, log.number)}>Chuyến {log.number}</Link>
                                  {log.returned && <small>Operator đã giao trả</small>}
                                </>
                              ),
                            },
                            { label: 'Ngày và khung giờ', cell: slotText },
                            {
                              label: 'Drone',
                              cell: (log) => drones.find((drone) => drone.id === log.droneId)?.name ?? log.droneId,
                            },
                            { label: 'Operator', cell: (log) => log.operator },
                            { label: 'Trạng thái', cell: (log) => <LogBadge ticket={ticket} log={log} /> },
                            {
                              label: 'Thao tác',
                              cell: (log) => <Link to={staffPaths.log(ticket.code, log.number)}>Mở log</Link>,
                            },
                          ]}
                        />
                      </div>
                    ) : (
                      <EmptyState icon="flight_takeoff" title="Chưa có chuyến bay nào" />
                    )}
                    {actions.plan && (
                      <Button
                        variant="outline"
                        icon="edit_calendar"
                        onClick={() => navigate(staffPaths.plan(ticket.code))}
                      >
                        {returnedLog(ticket)
                          ? 'Xử lý chuyến không cất cánh'
                          : ticket.planDraft
                            ? 'Tiếp tục lập kế hoạch'
                            : 'Lập kế hoạch bay'}
                      </Button>
                    )}
                  </div>
                )}
                {tab === 'supplement' && (
                  <div className="space-y-5">
                    <Facts items={[['Nội dung Manager yêu cầu', ticket.requested]]} />
                    <div>
                      <h3 className="mb-2 text-sm font-semibold">Khách đã gửi</h3>
                      {supplied ? (
                        <p className="whitespace-pre-line break-words text-body-md">
                          {supplied.text}
                          <small className="mt-1 block text-body-sm text-on-surface-variant">
                            {supplied.actor} · {formatMoment(supplied.at)}
                          </small>
                        </p>
                      ) : (
                        <p className="text-body-sm text-on-surface-variant">Khách chưa trả lời.</p>
                      )}
                    </div>
                  </div>
                )}
                {tab === 'changes' && (
                  <div className="space-y-5">
                    <Facts
                      columns={3}
                      items={[
                        ['Ngày đang có hiệu lực', formatDay(ticket.terms.date)],
                        ['Khung giờ', ticket.terms.shift && shiftLabels[ticket.terms.shift]],
                        ['Phiên bản yêu cầu', ticket.version],
                      ]}
                    />
                    {actions.propose && (
                      <div className="flex flex-wrap gap-3">
                        <Button variant="outline" icon="edit_calendar" onClick={() => setDialog('proposeTime')}>
                          Đổi ngày hoặc khung giờ
                        </Button>
                        <Button variant="outline" icon="edit_note" onClick={() => setDialog('proposeScope')}>
                          Đổi phạm vi hoặc nội dung
                        </Button>
                      </div>
                    )}
                    {ticket.changes.length ? (
                      <ChangeList ticket={ticket} fieldArea={field?.areaHa ?? 0} />
                    ) : (
                      <EmptyState icon="compare_arrows" title="Chưa có đề xuất thay đổi nào" />
                    )}
                  </div>
                )}
                {tab === 'results' && <PostFlightReview ticket={ticket} />}
                {tab === 'results' &&
                  (ticket.results.length ? (
                    <>
                      <h3 className="mb-2 text-sm font-semibold">Kết quả gửi khách</h3>
                      <ul className="divide-y divide-outline-variant">
                        {ticket.results.toReversed().map((result, index) => (
                          <li key={index} className="py-4 first:pt-0 last:pb-0">
                            <ResultText result={result} />
                            <p className="mt-1 text-body-sm text-on-surface-variant">
                              {index ? 'Trước đó' : 'Gần nhất'} · Lần {ticket.results.length - index} · {result.actor} ·{' '}
                              {formatMoment(result.at)}
                            </p>
                          </li>
                        ))}
                      </ul>
                    </>
                  ) : (
                    <EmptyState icon="task_alt" title="Chưa gửi kết quả nào cho khách" />
                  ))}
                {tab === 'messages' && (
                  <Conversation
                    messages={ticket.messages}
                    allowInternal
                    placeholder="Nhắn cho khách hàng"
                    readOnlyNote="Phiếu đã kết thúc nên chỉ xem lại trao đổi."
                    onSend={
                      actions.comment
                        ? (text, internal) =>
                            act(
                              (draft, actor, code) => commentMission(draft, actor, code, text, internal),
                              internal ? 'Đã lưu ghi chú nội bộ.' : 'Đã gửi.',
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
            ['Khách hàng', customerContact(data, ticket.customerId)],
            ['Ngày gửi', ticket.submittedAt && formatMoment(ticket.submittedAt)],
            ['Manager phụ trách', ticket.manager ?? 'Chưa có'],
            ['Người xử lý hiện tại', ticket.assignee === 'customer' ? 'Khách hàng' : (ticket.handler ?? 'Chưa có')],
            ['Cập nhật', formatMoment(ticket.updatedAt)],
          ]}
          history={ticket.history}
          showStatus
          action={
            (secondary.length > 0 || actions.cancel) && (
              <div className="space-y-2">
                {secondary.map((item) => (
                  <Button
                    key={item.dialog}
                    variant="outline"
                    icon={item.icon}
                    className="w-full"
                    onClick={() => setDialog(item.dialog)}
                  >
                    {item.label}
                  </Button>
                ))}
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

      {dialog === 'accept' && (
        <ConfirmDialog
          title={`Tiếp nhận phiếu ${ticket.code}?`}
          description="Bạn sẽ là Manager phụ trách và chuyển sang bước lập kế hoạch bay."
          confirm="Tiếp nhận"
          onClose={close}
          onConfirm={() => {
            const problem = act(acceptMission, 'Đã tiếp nhận phiếu.')
            if (!problem) navigate(staffPaths.plan(ticket.code))
            return problem
          }}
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
          onConfirm={(text) =>
            act((draft, actor, code) => rejectMission(draft, actor, code, text), 'Đã từ chối phiếu.')
          }
        />
      )}
      {dialog === 'ask' && (
        <ReasonDialog
          title="Yêu cầu khách bổ sung"
          description="Phiếu chuyển sang khách và quay lại bạn khi khách trả lời."
          label="Thông tin cần bổ sung"
          confirm="Gửi yêu cầu"
          onClose={close}
          onConfirm={(text) => act((draft, actor, code) => askMission(draft, actor, code, text), 'Đã gửi yêu cầu.')}
        />
      )}
      {dialog === 'assign' && (
        <HandOverDialog
          people={recipients(userName)}
          onClose={close}
          onConfirm={(recipient, note) =>
            act(
              (draft, actor, code) => handOver(draft, actor, code, recipient, note),
              `Đã giao phiếu cho ${recipient}.`,
            )
          }
        />
      )}
      {dialog === 'recall' && (
        <RecallDialog
          ticket={ticket}
          onClose={close}
          onConfirm={(reason) =>
            act((draft, actor, code) => recall(draft, actor, code, reason), 'Bạn đã thu hồi phiếu về xử lý.')
          }
        />
      )}
      {(dialog === 'proposeTime' || dialog === 'proposeScope') && (
        <ProposeDialog
          part={dialog === 'proposeTime' ? 'time' : 'scope'}
          ticket={ticket}
          area={missionArea(data, ticket)}
          onClose={close}
          onConfirm={(proposal) =>
            act((draft, actor, code) => proposeMission(draft, actor, code, proposal), 'Đã gửi đề xuất cho khách.')
          }
        />
      )}
      {dialog === 'resolve' && (
        <ResolveDialog
          description="Khách xem kết quả rồi đóng phiếu, hoặc yêu cầu xử lý lại."
          initialLevel={hasFlown(ticket) ? 'Hoàn tất' : flownLogs(ticket).length ? 'Hoàn tất một phần' : 'Dừng xử lý'}
          onClose={close}
          onConfirm={(text, level, reason) =>
            act((draft, actor, code) => resolveMission(draft, actor, code, text, level, reason), 'Đã gửi kết quả.')
          }
        />
      )}
      {dialog === 'cancel' && (
        <ReasonDialog
          title={`Hủy phiếu ${ticket.code}?`}
          description="Các chuyến chưa bay cũng bị hủy. Phiếu đã hủy không mở lại được."
          label="Lý do hủy"
          placeholder="Lý do sẽ gửi cho khách"
          confirm="Hủy phiếu"
          danger
          onClose={close}
          onConfirm={(text) => act((draft, actor, code) => cancelMission(draft, actor, code, text), 'Đã hủy phiếu.')}
        />
      )}
      {dialog === 'approveCancel' && (
        <ConfirmDialog
          title="Duyệt yêu cầu hủy?"
          description="Phiếu và các chuyến chưa bay sẽ bị hủy, không mở lại được."
          confirm="Duyệt hủy"
          onClose={close}
          onConfirm={() =>
            act((draft, actor, code) => decideMissionCancel(draft, actor, code, true, ''), 'Đã duyệt hủy phiếu.')
          }
        />
      )}
      {dialog === 'declineCancel' && (
        <ReasonDialog
          title="Không duyệt yêu cầu hủy"
          description="Phiếu tiếp tục ở trạng thái hiện tại. Khách sẽ thấy lý do này."
          label="Lý do không duyệt"
          confirm="Gửi phản hồi"
          onClose={close}
          onConfirm={(text) =>
            act((draft, actor, code) => decideMissionCancel(draft, actor, code, false, text), 'Đã gửi phản hồi.')
          }
        />
      )}
    </>
  )
}
