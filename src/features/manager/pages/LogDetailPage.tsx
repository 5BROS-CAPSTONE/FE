import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import Button from '@/components/ui/Button'
import { Field, Select } from '@/components/ui/FormFields'
import { inputClass } from '@/components/ui/inputClass'
import Notice from '@/components/ui/Notice'
import PageHeading from '@/components/ui/PageHeading'
import Panel from '@/components/ui/Panel'
import { ConfirmDialog, FactRows, Facts, ReasonDialog } from '@/features/requests/components/TicketParts'
import { formatMoment } from '@/features/requests/dates'
import { flightStatusLabels } from '@/features/requests/labels'
import TicketNotFound from '@/features/requests/pages/TicketNotFound'
import { useRequests } from '@/features/requests/requestsContext'
import { problemOf } from '@/features/requests/ticketRules'
import type { FlightLog, MissionTicket } from '@/features/requests/types'
import { customerName, fieldName, staffMissionTickets } from '../common'
import ActionDialog from '../components/ActionDialog'
import VersionHistory from '../components/VersionHistory'
import { CheckSummary, ExecutionPanel, IncidentPanel } from '../components/FlightReport'
import { LogBadge } from '../components/LogRow'
import { staffPaths } from '../paths'
import {
  canChangeLog,
  canDecideConditional,
  canReceiveDrone,
  changeOperator,
  decideConditional,
  isStale,
  landingLabel,
  missionArea,
  operatorOptions,
  receiveDrone,
  sampleAssessment,
  slotOf,
  slotText,
  staleReason,
  startModeLabels,
  takeoffLabel,
} from '../planning'
import { useDroneResources } from '../useDroneResources'

const isBattery = (label: string) => label.startsWith('PIN-')
const conditionalText = { PENDING: 'Đang chờ duyệt', APPROVED: 'Đã đồng ý', REJECTED: 'Đã từ chối' } as const

export default function LogDetailPage() {
  const { code, number } = useParams()
  const { data } = useRequests()
  const ticket = staffMissionTickets(data).find((item) => item.code === code)
  const log = ticket?.logs.find((item) => String(item.number) === number)
  if (!ticket || !log)
    return <TicketNotFound backTo={staffPaths.logs} title="Không tìm thấy chuyến bay" text="Không có chuyến bay này" />
  return <LogDetail key={`${ticket.code}-${log.number}`} ticket={ticket} log={log} />
}

function LogDetail({ ticket, log }: { ticket: MissionTicket; log: FlightLog }) {
  const { data, userName, run } = useRequests()
  const navigate = useNavigate()
  const drones = useDroneResources()
  const [now] = useState(() => new Date().toISOString())
  const [note, setNote] = useState('')
  const [dialog, setDialog] = useState<'operator' | 'approve' | 'reject' | 'receive' | null>(null)
  const close = () => setDialog(null)
  const changeable = canChangeLog(ticket, log, userName)
  const { conditional, landed, returned } = log
  const validUntil = log.checks?.[0]?.validUntil
  const checkExpired = !!validUntil && Date.parse(validUntil) < Date.parse(now)
  /** Pin Operator đã khai ở lần đo gần nhất. */
  const latest = log.checks?.[0]
  const batteries = latest?.entered?.batteries ?? latest?.inputs.map(([label]) => label).filter(isBattery) ?? []
  const holdsSchedule = (log.status === 'PLANNED' && !log.released) || log.status === 'IN_FLIGHT'
  const landing = landed && (
    <div className="space-y-4">
      <Facts
        items={[
          ['Nơi hạ cánh', landed.place],
          ['Hạ cánh lúc', formatMoment(landed.at)],
          ...(landed.stationId
            ? ([
                [
                  'Tiếp nhận drone',
                  landed.receivedAt ? formatMoment(landed.receivedAt) : 'Chưa xác nhận, drone chưa dùng được',
                ],
              ] as [string, string][])
            : []),
        ]}
      />
      {canReceiveDrone(ticket, log, userName) && (
        <Button icon="inventory" onClick={() => setDialog('receive')}>
          Xác nhận đã tiếp nhận drone
        </Button>
      )}
    </div>
  )
  return (
    <>
      <PageHeading
        crumbs={[{ label: 'Log bay', to: '/log-bay' }, { label: `${ticket.code} · Chuyến ${log.number}` }]}
        title={`Chuyến ${log.number} · ${ticket.title}`}
        subtitle={slotText(log)}
        badge={<LogBadge ticket={ticket} log={log} />}
      />
      <div className="ticket-layout">
        <div className="min-w-0 space-y-5">
          {returned && log.status === 'PLANNED' && (
            <Notice tone="warning" className="" title="Operator báo không cất cánh">
              {returned.reason}
              {ticket.handler === userName && (
                <Button variant="outline" className="mt-3 flex" onClick={() => navigate(staffPaths.plan(ticket.code))}>
                  Hủy chuyến và lập lại
                </Button>
              )}
            </Notice>
          )}
          {log.hold && log.status === 'PLANNED' && (
            <Notice tone="warning" className="" title={`Operator đang tạm chờ, báo lúc ${formatMoment(log.hold.at)}`}>
              {log.hold.reason}
            </Notice>
          )}
          {isStale(ticket, log) && (
            <Notice tone="warning" className="" title="Kế hoạch cần cập nhật">
              {staleReason(ticket, log)} Cập nhật kế hoạch trước khi bay.
            </Notice>
          )}
          {log.handover?.at === null && (
            <Notice className="">Operator đã lưu kết quả nhưng chưa giao. Bạn gửi khách được sau khi họ giao.</Notice>
          )}
          {!conditional && !!log.checks?.length && (
            <Panel title="Kiểm tra trước bay">
              <div className="p-5">
                <CheckSummary checks={log.checks} />
              </div>
            </Panel>
          )}
          {conditional && (
            <Panel title="Bay có điều kiện" aside={conditionalText[conditional.status]}>
              <div className="space-y-4 p-5">
                <p className="text-body-md">{conditional.reason}</p>
                <p className="text-body-sm text-on-surface-variant">
                  {log.operator} gửi lúc {formatMoment(conditional.at)}
                </p>
                {!!log.checks?.length && <CheckSummary checks={log.checks} />}
                {conditional.response && <p className="text-body-sm">Phản hồi: {conditional.response}</p>}
                {canDecideConditional(ticket, log, userName) && checkExpired && (
                  <Notice tone="warning" className="">
                    Số đo đã hết hạn. Dù bạn đồng ý, Operator vẫn phải đo lại và xin duyệt lại nếu còn cảnh báo.
                  </Notice>
                )}
                {canDecideConditional(ticket, log, userName) && (
                  <div className="flex flex-wrap gap-3">
                    <Button icon="check_circle" onClick={() => setDialog('approve')}>
                      Đồng ý cho bay
                    </Button>
                    <Button variant="danger-outline" onClick={() => setDialog('reject')}>
                      Từ chối
                    </Button>
                  </div>
                )}
              </div>
            </Panel>
          )}
          {log.execution ? (
            <ExecutionPanel execution={log.execution} landing={landing} />
          ) : (
            landing && (
              <Panel title="Sau khi hạ cánh">
                <div className="p-5">{landing}</div>
              </Panel>
            )
          )}
          {!!log.incidents?.length && <IncidentPanel incidents={log.incidents} />}
          <Panel title="Kế hoạch bay" aside={`Phiên bản ${log.version}`}>
            <div className="p-5">
              <Facts
                items={[
                  ['Ngày và khung giờ', slotText(log)],
                  ['Trạng thái log', flightStatusLabels[log.status]],
                  ['Giữ lịch', holdsSchedule ? 'Đang giữ lịch' : 'Đã giải phóng'],
                  ['Cánh đồng', fieldName(data, ticket.terms.fieldId)],
                  ['Diện tích tác nghiệp', `${missionArea(data, ticket).toFixed(1)} ha`],
                  ['Hình thức', startModeLabels[log.mode]],
                  ['Cất cánh', takeoffLabel(data, log)],
                  ['Hạ cánh', landingLabel(data, log)],
                  ['Drone', drones.find((drone) => drone.id === log.droneId)?.name ?? log.droneId],
                  ['Bộ pin', batteries.join(', ') || 'Chưa có, Operator chọn khi đo trước bay'],
                  ['Operator', log.operator],
                  ...(log.takeoffAt ? ([['Cất cánh lúc', formatMoment(log.takeoffAt)]] as [string, string][]) : []),
                  ['Đánh giá (mẫu)', sampleAssessment(log)],
                  ...(log.cancelReason ? ([['Lý do hủy', log.cancelReason]] as [string, string][]) : []),
                ]}
              />
            </div>
          </Panel>
          <VersionHistory history={log.history} />
        </div>
        <Panel title="Phiếu nhiệm vụ">
          <div className="p-5">
            <FactRows
              items={[
                ['Mã phiếu', ticket.code],
                ['Khách hàng', customerName(data, ticket.customerId)],
                ['Cánh đồng', fieldName(data, ticket.terms.fieldId)],
                ['Manager phụ trách', ticket.manager],
              ]}
            />
          </div>
          <div className="space-y-2 border-t border-outline-variant p-5">
            <Button
              variant="outline"
              icon="assignment"
              className="w-full"
              onClick={() => navigate(staffPaths.missionTicket(ticket.code))}
            >
              Xem phiếu
            </Button>
            {changeable && (
              <>
                <Button
                  variant="outline"
                  icon="edit_calendar"
                  className="w-full"
                  onClick={() => navigate(staffPaths.plan(ticket.code, log.number))}
                >
                  Sửa kế hoạch
                </Button>
                <Button variant="outline" icon="person_add" className="w-full" onClick={() => setDialog('operator')}>
                  Đổi Operator
                </Button>
              </>
            )}
          </div>
        </Panel>
      </div>
      {dialog === 'operator' && <OperatorDialog ticket={ticket} log={log} onClose={close} />}
      {dialog === 'approve' && (
        <ActionDialog
          title="Đồng ý cho bay có điều kiện?"
          description={conditional?.reason}
          confirm="Đồng ý"
          onClose={close}
          onConfirm={() =>
            problemOf(
              run(
                (draft, actor) => decideConditional(draft, actor, ticket.code, log.number, true, note),
                'Đã đồng ý cho bay.',
              ),
            )
          }
        >
          <Field label="Lưu ý cho Operator" htmlFor="approve-note" hint="Không bắt buộc.">
            <textarea
              id="approve-note"
              className={inputClass()}
              maxLength={500}
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />
          </Field>
        </ActionDialog>
      )}
      {dialog === 'reject' && (
        <ReasonDialog
          title="Từ chối bay có điều kiện"
          description="Operator sẽ thấy lý do và chưa được cất cánh."
          label="Lý do từ chối"
          confirm="Từ chối"
          danger
          onClose={close}
          onConfirm={(text) =>
            problemOf(
              run(
                (draft, actor) => decideConditional(draft, actor, ticket.code, log.number, false, text),
                'Đã từ chối yêu cầu.',
              ),
            )
          }
        />
      )}
      {dialog === 'receive' && (
        <ConfirmDialog
          title="Xác nhận tiếp nhận drone?"
          description={`Drone đã có mặt tại ${landed?.place} và sẵn sàng cho chuyến sau.`}
          confirm="Xác nhận"
          onClose={close}
          onConfirm={() =>
            problemOf(run((draft, actor) => receiveDrone(draft, actor, ticket.code, log.number), 'Đã tiếp nhận drone.'))
          }
        />
      )}
    </>
  )
}

function OperatorDialog({ ticket, log, onClose }: { ticket: MissionTicket; log: FlightLog; onClose: () => void }) {
  const { data, run } = useRequests()
  const [operator, setOperator] = useState('')
  const [note, setNote] = useState('')
  const options = operatorOptions(data, ticket, slotOf(log), log.number).filter(
    (item) => item.name !== log.operator && !item.problem,
  )
  return (
    <ActionDialog
      title="Đổi Operator"
      description={`${slotText(log)}. Hiện tại: ${log.operator}. Chỉ hiện người còn trống lịch.`}
      confirm="Đổi Operator"
      onClose={onClose}
      onConfirm={() =>
        problemOf(
          run(
            (draft, actor) => changeOperator(draft, actor, ticket.code, log.number, operator, note),
            `Đã giao chuyến bay cho ${operator}.`,
          ),
        )
      }
    >
      <Field label="Operator mới" htmlFor="new-operator" required>
        <Select
          id="new-operator"
          value={operator}
          placeholder="Chọn Operator"
          options={options.map((item) => ({ value: item.id, label: item.name }))}
          onChange={setOperator}
        />
      </Field>
      <Field label="Lý do" htmlFor="operator-note">
        <textarea
          id="operator-note"
          className={inputClass()}
          maxLength={500}
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
      </Field>
    </ActionDialog>
  )
}
