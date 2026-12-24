import { useState, type ReactNode } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import Button from '@/components/ui/Button'
import { Field } from '@/components/ui/FormFields'
import { inputClass } from '@/components/ui/inputClass'
import Notice from '@/components/ui/Notice'
import PageHeading from '@/components/ui/PageHeading'
import Panel from '@/components/ui/Panel'
import Segmented from '@/components/ui/Segmented'
import { formatArea } from '@/features/operations/geometry'
import FieldMap, { type MapShape } from '@/features/requests/components/FieldMap'
import {
  ConfirmDialog,
  Conversation,
  FactRows,
  Facts,
  ReasonDialog,
  TicketBadge,
} from '@/features/requests/components/TicketParts'
import { TicketStatusCard } from '@/features/requests/components/TicketProgress'
import TicketSidePanel from '@/features/requests/components/TicketSidePanel'
import { formatMoment } from '@/features/requests/dates'
import { proposedArea } from '@/features/requests/fieldTicketRules'
import { fieldActionLabels } from '@/features/requests/labels'
import TicketNotFound from '@/features/requests/pages/TicketNotFound'
import { useRequests } from '@/features/requests/requestsContext'
import { problemOf, type Actor } from '@/features/requests/ticketRules'
import type { FieldTicket, RequestsData } from '@/features/requests/types'
import { customerContact, staffFieldTickets } from '../common'
import ActionDialog from '../components/ActionDialog'
import DeactivateFieldDialog from '../components/DeactivateFieldDialog'
import HandOverDialog from '../components/HandOverDialog'
import {
  acceptFieldTicket,
  askFieldConfirm,
  askFieldInfo,
  cancelFieldTicket,
  commentAsManager,
  fieldRecipients,
  handOverFieldTicket,
  managerFieldActions,
  rejectFieldTicket,
  resolveFieldTicket,
  restartFieldTicket,
  resultLevels,
  reviewFieldTicket,
} from '../fieldRules'
import { managerFieldStep } from '../managerSteps'
import { staffPaths } from '../paths'

type Dialog = 'accept' | 'reject' | 'askInfo' | 'askConfirm' | 'deactivate' | 'resolve' | 'handOver' | 'cancel'

export default function ManagerFieldTicketPage() {
  const { code } = useParams()
  const { data } = useRequests()
  const ticket = staffFieldTickets(data).find((item) => item.code === code)
  if (!ticket) return <TicketNotFound backTo={staffPaths.fieldTickets} text="Không có phiếu cánh đồng này" />
  return <FieldTicketDetail key={ticket.code} ticket={ticket} />
}

function FieldTicketDetail({ ticket }: { ticket: FieldTicket }) {
  const { data, userName, run } = useRequests()
  const navigate = useNavigate()
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const actions = managerFieldActions(ticket, userName)
  const step = managerFieldStep(ticket, userName)
  const { proposal } = ticket
  const field = data.fields.find((item) => item.id === ticket.fieldId)
  const stopping = ticket.action === 'DEACTIVATE_FIELD'
  const area = proposedArea(proposal)
  const shapes: MapShape[] = [
    ...(field ? [{ id: field.id, label: field.name, polygon: field.polygon, pin: field.pin }] : []),
    ...(proposal.polygon.length && !ticket.done
      ? [{ id: 'proposal', label: 'Khách đề xuất', polygon: proposal.polygon, tone: 'proposal' as const }]
      : []),
  ]
  const close = () => setDialog(null)
  const act = (action: (data: RequestsData, actor: Actor, code: string) => void, success: string) =>
    problemOf(run((draft, actor) => action(draft, actor, ticket.code), success))
  const perform = () => {
    if (stopping) setDialog('deactivate')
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
      />
      <div className="ticket-layout">
        <div className="min-w-0 space-y-5">
          <TicketStatusCard status={ticket.status} accepted={ticket.accepted} step={step}>
            {actions.edit ? (
              <Button icon="edit" onClick={() => navigate(staffPaths.editFieldTicket(ticket.code))}>
                Viết tiếp và gửi
              </Button>
            ) : actions.review ? (
              <Button icon="visibility" onClick={() => act(reviewFieldTicket, 'Đã nhận xem xét phiếu.')}>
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
              <Button icon="restart_alt" onClick={() => act(restartFieldTicket, 'Đã bắt đầu xử lý lại.')}>
                Bắt đầu xử lý lại
              </Button>
            ) : actions.perform ? (
              <Button icon={stopping ? 'pause_circle' : 'edit'} onClick={perform}>
                {ticket.action ? fieldActionLabels[ticket.action] : 'Thực hiện'}
              </Button>
            ) : actions.resolve ? (
              <div className="flex flex-wrap gap-3">
                <Button icon="task_alt" onClick={() => setDialog('resolve')}>
                  Gửi kết quả cho khách
                </Button>
                {actions.correct && (
                  <Button variant="outline" icon="edit" onClick={perform}>
                    Sửa lại cánh đồng
                  </Button>
                )}
              </div>
            ) : null}
          </TicketStatusCard>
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
          <Panel title="Đề xuất của khách" aside={ticket.action && fieldActionLabels[ticket.action]}>
            <div className="space-y-5 p-5">
              {stopping ? (
                <Facts
                  items={[
                    ['Cánh đồng', field && `${field.name} · ${field.areaHa.toFixed(1)} ha`],
                    ['Lý do ngưng', proposal.reason],
                  ]}
                />
              ) : (
                <div className="grid gap-4 md:grid-cols-2">
                  <CompareCard title="Hiện tại">
                    {field ? (
                      <FactRows
                        items={[
                          ['Tên', field.name],
                          ['Diện tích', `${formatArea(field.areaHa)} ha`],
                          ['Địa chỉ', field.address],
                          ['Trạng thái', field.active ? 'Đang sử dụng' : 'Đã ngưng'],
                        ]}
                      />
                    ) : (
                      <p className="text-body-sm text-on-surface-variant">Chưa có, đây là cánh đồng mới.</p>
                    )}
                  </CompareCard>
                  <CompareCard title="Khách đề xuất" highlight>
                    <FactRows
                      items={[
                        ['Tên', proposal.name],
                        ['Diện tích', area === null ? '' : `${formatArea(area)} ha`],
                        ['Địa chỉ', proposal.address],
                        [
                          'Ranh giới',
                          !proposal.polygon.length
                            ? 'Chưa có, chỉ nhập diện tích'
                            : proposal.kmlName
                              ? `File ${proposal.kmlName}`
                              : 'Khách vẽ trên bản đồ',
                        ],
                        ['Ghi chú', proposal.note],
                      ]}
                    />
                  </CompareCard>
                </div>
              )}
              {shapes.length > 0 && <FieldMap title="Vị trí cánh đồng và đề xuất của khách" shapes={shapes} />}
            </div>
          </Panel>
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
                        act(
                          (draft, actor, code) => commentAsManager(draft, actor, code, text, internal),
                          internal ? 'Đã lưu ghi chú nội bộ.' : 'Đã gửi.',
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
            ['Khách hàng', customerContact(data, ticket.customerId)],
            ['Hành động', ticket.action && fieldActionLabels[ticket.action]],
            ['Ngày gửi', ticket.submittedAt && formatMoment(ticket.submittedAt)],
            ...(ticket.createdBy ? ([['Người lập thay', ticket.createdBy]] as [string, string][]) : []),
            ['Manager tiếp nhận', ticket.accepted ? ticket.manager : 'Chưa có'],
            ['Đang giữ phiếu', ticket.assignee === 'customer' ? 'Khách hàng' : (ticket.handler ?? 'Chưa có')],
          ]}
          history={ticket.history}
          showStatus
          action={
            actions.handOver && (
              <div className="space-y-2">
                <Button variant="outline" icon="how_to_reg" className="w-full" onClick={() => setDialog('askConfirm')}>
                  Gửi khách xác nhận
                </Button>
                <Button variant="outline" icon="person_add" className="w-full" onClick={() => setDialog('handOver')}>
                  Bàn giao
                </Button>
                <Button variant="danger-outline" className="w-full" onClick={() => setDialog('cancel')}>
                  Hủy phiếu
                </Button>
              </div>
            )
          }
        />
      </div>
      {dialog === 'accept' && (
        <ConfirmDialog
          title={`Tiếp nhận phiếu ${ticket.code}?`}
          description="Bạn sẽ là Manager xử lý phiếu này."
          confirm="Tiếp nhận"
          onClose={close}
          onConfirm={() => act(acceptFieldTicket, 'Đã tiếp nhận phiếu.')}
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
            act((draft, actor, code) => rejectFieldTicket(draft, actor, code, text), 'Đã từ chối phiếu.')
          }
        />
      )}
      {dialog === 'askInfo' && (
        <ReasonDialog
          title="Yêu cầu khách bổ sung"
          description="Phiếu chuyển sang khách và quay lại hàng đợi khi khách trả lời."
          label="Thông tin cần bổ sung"
          placeholder="Ví dụ: gửi lại ranh giới phía bờ kênh"
          confirm="Gửi yêu cầu"
          onClose={close}
          onConfirm={(text) => act((draft, actor, code) => askFieldInfo(draft, actor, code, text), 'Đã gửi yêu cầu.')}
        />
      )}
      {dialog === 'askConfirm' && (
        <ReasonDialog
          title="Gửi khách xác nhận thay đổi"
          description="Dùng khi cách xử lý khác với đề xuất ban đầu của khách."
          label="Nội dung cần khách xác nhận"
          confirm="Gửi khách"
          onClose={close}
          onConfirm={(text) =>
            act((draft, actor, code) => askFieldConfirm(draft, actor, code, text), 'Đã gửi khách xác nhận.')
          }
        />
      )}
      {dialog === 'handOver' && (
        <HandOverDialog
          title="Bàn giao phiếu"
          description={`Người nhận sẽ làm tiếp. ${ticket.manager} vẫn là Manager đã tiếp nhận phiếu.`}
          people={fieldRecipients(userName).map((name) => ({ name, role: 'Manager' }))}
          onClose={close}
          onConfirm={(recipient, note) =>
            act(
              (draft, actor, code) => handOverFieldTicket(draft, actor, code, recipient, note),
              `Đã bàn giao cho ${recipient}.`,
            )
          }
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
          onConfirm={(text) =>
            act((draft, actor, code) => cancelFieldTicket(draft, actor, code, text), 'Đã hủy phiếu.')
          }
        />
      )}
      {dialog === 'deactivate' && field && (
        <DeactivateFieldDialog field={field} ticketCode={ticket.code} onClose={close} />
      )}
      {dialog === 'resolve' && (
        <ResolveDialog
          done={ticket.done}
          version={ticket.resultVersion + 1}
          onClose={close}
          onConfirm={(level, text) =>
            act((draft, actor, code) => resolveFieldTicket(draft, actor, code, level, text), 'Đã gửi kết quả.')
          }
        />
      )}
    </>
  )
}

function CompareCard({ title, highlight, children }: { title: string; highlight?: boolean; children: ReactNode }) {
  return (
    <section
      aria-label={title}
      className={`rounded-lg border p-4 ${highlight ? 'border-primary bg-surface-container-low' : 'border-outline-variant'}`}
    >
      <h3 className="mb-3 text-sm font-semibold">{title}</h3>
      {children}
    </section>
  )
}

function ResolveDialog({
  done,
  version,
  onConfirm,
  onClose,
}: {
  done: string
  version: number
  onConfirm: (level: string, text: string) => string | null
  onClose: () => void
}) {
  const [level, setLevel] = useState<(typeof resultLevels)[number]>(resultLevels[0])
  const [text, setText] = useState(`${done}.`)
  return (
    <ActionDialog
      title="Gửi kết quả cho khách"
      description={`Kết quả phiên bản ${version}. Khách xem rồi đóng phiếu, hoặc yêu cầu xử lý lại.`}
      confirm="Gửi kết quả"
      onClose={onClose}
      onConfirm={() => onConfirm(level, text)}
    >
      <Field label="Mức hoàn thành" htmlFor="resolve-level">
        <Segmented
          name="resolve-level"
          label="Mức hoàn thành"
          value={level}
          options={resultLevels.map((value) => ({ value, label: value }))}
          onChange={setLevel}
        />
      </Field>
      <Field label="Nội dung kết quả" htmlFor="resolve-text" required>
        <textarea
          id="resolve-text"
          className={inputClass()}
          maxLength={1000}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
      </Field>
    </ActionDialog>
  )
}
