import { useState } from 'react'
import Button from '@/components/ui/Button'
import Notice from '@/components/ui/Notice'
import Panel from '@/components/ui/Panel'
import { activeActions } from '@/features/expert/policyRules'
import { CheckSummary, ExecutionPanel, IncidentPanel } from '@/features/manager/components/FlightReport'
import { LogBadge } from '@/features/manager/components/LogRow'
import VersionHistory from '@/features/manager/components/VersionHistory'
import { landingLabel, missionArea, slotText } from '@/features/manager/planning'
import { ConfirmDialog, Facts, ReasonDialog } from '@/features/requests/components/TicketParts'
import { formatDay, formatMoment, vnDate } from '@/features/requests/dates'
import { useRequests, type RequestsStore } from '@/features/requests/requestsContext'
import { termRows } from '@/features/requests/termRows'
import { problemOf } from '@/features/requests/ticketRules'
import { useSending } from '@/features/requests/useSending'
import type { FlightLog, MissionTicket, PreflightCheck } from '@/features/requests/types'
import ConditionalForm from './ConditionalForm'
import FlightDronePanel from './FlightDronePanel'
import FlightRoute from './FlightRoute'
import IncidentDialog from './IncidentDialog'
import PreflightForm from './PreflightForm'
import ResultForm from './ResultForm'
import { readingLeft } from '../flightClock'
import {
  canRequestConditional,
  canReturn,
  canTakeOff,
  confirmLanding,
  finishFlight,
  flightHold,
  handOverResult,
  holdFlight,
  landingChoices,
  reportIncident,
  requestConditional,
  returnFlight,
  savePreflight,
  takeOff,
  type CheckInput,
  type ResultInput,
} from '../flightRules'
import { flightStep, stageOf } from '../operatorItems'
import { currentCheck, isExpired, latestCheck } from '../preflight'
import { useFlightDrone } from '../useFlightDrone'
import { useNow } from '../useNow'

/** Số đang nhập dở của một chuyến, giữ lại khi bấm sang chuyến khác rồi quay về. */
export interface FlightDraft {
  check?: CheckInput
  result?: ResultInput
}

interface FlightViewProps {
  ticket: MissionTicket
  log: FlightLog
  draft: FlightDraft
  onDraft: (draft: FlightDraft) => void
}

type Act = (action: Parameters<RequestsStore['run']>[0], success: string) => string | null

/** Chuyến đang chọn: đường bay ở trên, việc phải làm bên trái, drone và kế hoạch bên phải. */
export default function FlightView({ ticket, log, draft, onDraft }: FlightViewProps) {
  const { data, run } = useRequests()
  const now = useNow()
  const [dialog, setDialog] = useState<'takeoff' | 'hold' | 'return' | 'incident' | 'land' | null>(null)
  const drone = useFlightDrone(log.droneId)
  const { sending, send } = useSending()
  const close = () => setDialog(null)
  const act: Act = (action, success) => problemOf(run(action, success))
  const stage = stageOf(ticket, log, now)
  const step = flightStep(ticket, log, now)
  const { landed } = log
  const wrongDay = log.status === 'PLANNED' && log.date !== vnDate(now)
  const dayNote = `Chuyến này lên lịch ngày ${formatDay(log.date)}, hôm nay là ${formatDay(vnDate(now))}.`
  return (
    <article className="flight-view" aria-label={`${ticket.code}, chuyến ${log.number}`}>
      <header className="flight-top">
        <div>
          <h2>{ticket.title}</h2>
          <LogBadge ticket={ticket} log={log} />
          <p>
            {ticket.code} · Chuyến {log.number} · {slotText(log)}
          </p>
        </div>
        {log.status !== 'CANCELLED' && <FlightRoute log={log} stage={stage} />}
      </header>
      <div className="flight-columns">
        <div className="min-w-0 space-y-5">
          <Panel title={step.title}>
            <div className="space-y-5 p-5">
              {step.detail && <p className="text-body-md">{step.detail}</p>}
              {wrongDay && !flightHold(ticket, log) && (
                <Notice tone="warning" className="">
                  {dayNote}
                </Notice>
              )}
              {log.status === 'PLANNED' && !flightHold(ticket, log) && (
                <BeforeFlight
                  ticket={ticket}
                  log={log}
                  now={now}
                  act={act}
                  draft={draft.check}
                  onDraft={(check) => onDraft({ check })}
                  onTakeOff={() => setDialog('takeoff')}
                />
              )}
              {log.status === 'IN_FLIGHT' && !log.safeAt && (
                <>
                  <Facts
                    items={[
                      ['Cất cánh lúc', log.takeoffAt && formatMoment(log.takeoffAt)],
                      ['Hạ cánh dự kiến', `${log.end} tại ${landingLabel(log)}`],
                    ]}
                  />
                  <div className="flight-actions">
                    <Button icon="flight_land" onClick={() => setDialog('land')}>
                      Đã hạ cánh an toàn
                    </Button>
                    <Button variant="danger-outline" icon="warning" onClick={() => setDialog('incident')}>
                      Báo sự cố
                    </Button>
                  </div>
                </>
              )}
              {log.status === 'IN_FLIGHT' && log.safeAt && (
                <ResultForm
                  log={log}
                  type={ticket.terms.type}
                  areaHa={missionArea(data, ticket)}
                  drone={drone}
                  places={landingChoices}
                  draft={draft.result}
                  onDraft={(result) => onDraft({ result })}
                  onSave={(input) => {
                    const problem = act(
                      (data, actor) => finishFlight(data, actor, ticket.code, log.number, drone, input),
                      'Đã lưu kết quả, chờ bạn giao Manager.',
                    )
                    if (!problem) onDraft({})
                    return problem
                  }}
                />
              )}
              {stage === 4 && (
                <Button
                  icon="send"
                  disabled={sending}
                  onClick={() =>
                    send(
                      () =>
                        act(
                          (draft, actor) => handOverResult(draft, actor, ticket.code, log.number),
                          'Đã giao kết quả cho Manager.',
                        ),
                      () => {},
                    )
                  }
                >
                  Giao kết quả cho {ticket.manager ?? 'Manager'}
                </Button>
              )}
              {canReturn(ticket, log) && log.hold && (
                <Notice className="" title={`Đã báo Manager tạm chờ lúc ${formatMoment(log.hold.at)}`}>
                  {log.hold.reason}
                </Notice>
              )}
              {canReturn(ticket, log) && (
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-outline-variant pt-5">
                  <p className="text-body-sm text-on-surface-variant">Chưa bay ngay được?</p>
                  <div className="flex flex-wrap gap-3">
                    <Button variant="outline" icon="hourglass_top" onClick={() => setDialog('hold')}>
                      Báo tạm chờ
                    </Button>
                    <Button variant="danger-outline" icon="block" onClick={() => setDialog('return')}>
                      Không cất cánh
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </Panel>
          {log.execution && (
            <ExecutionPanel
              execution={log.execution}
              landing={
                landed && (
                  <Facts
                    items={[
                      ['Nơi hạ cánh', landed.place],
                      ['Hạ cánh lúc', formatMoment(landed.at)],
                    ]}
                  />
                )
              }
            />
          )}
          {!!log.incidents?.length && <IncidentPanel incidents={log.incidents} />}
          {log.status !== 'PLANNED' && !!log.checks?.length && (
            <Panel title="Kiểm tra trước bay">
              <div className="p-5">
                <CheckSummary checks={log.checks} />
              </div>
            </Panel>
          )}
          <Panel title="Yêu cầu của khách">
            <div className="p-5">
              <Facts items={termRows(ticket.terms, data.fields)} />
            </div>
          </Panel>
          <VersionHistory history={log.history} />
        </div>
        <FlightDronePanel ticket={ticket} log={log} />
      </div>
      {dialog === 'takeoff' && (
        <ConfirmDialog
          title="Xác nhận cất cánh?"
          description={`${wrongDay ? `${dayNote} ` : ''}Hệ thống ghi giờ cất cánh và báo Manager. Bạn vẫn điều khiển drone bằng tay cầm.`}
          confirm="Cất cánh"
          onClose={close}
          onConfirm={() =>
            act((draft, actor) => takeOff(draft, actor, ticket.code, log.number), 'Đã ghi giờ cất cánh.')
          }
        />
      )}
      {dialog === 'land' && (
        <ConfirmDialog
          title="Drone đã hạ cánh an toàn?"
          description="Sau bước này bạn không báo thêm sự cố được, chỉ nhập kết quả chuyến bay."
          confirm="Đã hạ cánh"
          onClose={close}
          onConfirm={() =>
            act((draft, actor) => confirmLanding(draft, actor, ticket.code, log.number), 'Đã xác nhận hạ cánh.')
          }
        />
      )}
      {dialog === 'hold' && (
        <ReasonDialog
          title="Báo Manager đang tạm chờ"
          description="Chuyến vẫn giữ lịch và bạn đo lại được khi sẵn sàng. Khách không thấy nội dung này."
          label="Đang chờ điều gì"
          confirm="Báo Manager"
          onClose={close}
          onConfirm={(text) =>
            act((draft, actor) => holdFlight(draft, actor, ticket.code, log.number, text), 'Đã báo Manager.')
          }
        />
      )}
      {dialog === 'return' && (
        <ReasonDialog
          title="Báo không cất cánh"
          description="Manager sẽ hủy chuyến này và xếp lại lịch. Khách không thấy lý do này."
          label="Lý do không cất cánh"
          confirm="Báo Manager"
          danger
          onClose={close}
          onConfirm={(text) =>
            act((draft, actor) => returnFlight(draft, actor, ticket.code, log.number, text), 'Đã báo Manager.')
          }
        />
      )}
      {dialog === 'incident' && (
        <IncidentDialog
          onClose={close}
          onSave={(input) =>
            act(
              (draft, actor) => reportIncident(draft, actor, ticket.code, log.number, input),
              'Đã lưu sự cố và báo Manager.',
            )
          }
        />
      )}
    </article>
  )
}

interface BeforeFlightProps {
  ticket: MissionTicket
  log: FlightLog
  now: Date
  act: Act
  draft?: CheckInput
  onDraft: (input?: CheckInput) => void
  onTakeOff: () => void
}

function BeforeFlight({ ticket, log, now, act, draft, onDraft, onTakeOff }: BeforeFlightProps) {
  const { data } = useRequests()
  const drone = useFlightDrone(log.droneId)
  const [measuring, setMeasuring] = useState(!!draft)
  const latest = latestCheck(ticket, log)
  const current = currentCheck(ticket, log, now)
  const { conditional } = log
  if (!drone.batteries.length)
    return (
      <Notice tone="warning" className="">
        {drone.name} chưa gắn pin nên chưa kiểm tra trước bay được. Liên hệ kỹ thuật viên hoặc báo không cất cánh.
      </Notice>
    )
  if (!latest || measuring)
    return (
      <PreflightForm
        drone={drone}
        current={current}
        draft={draft}
        onDraft={onDraft}
        onCancel={
          latest
            ? () => {
                setMeasuring(false)
                onDraft()
              }
            : undefined
        }
        onSave={(input) => {
          const problem = act(
            (data, actor) => savePreflight(data, actor, ticket.code, log.number, drone, input),
            'Đã lưu kết quả kiểm tra.',
          )
          if (!problem) {
            setMeasuring(false)
            onDraft()
          }
          return problem
        }}
      />
    )
  const ready = canTakeOff(ticket, log, now)
  // Bay được thì nút cất cánh nằm trên bảng số đo, khỏi phải cuộn xuống tìm.
  const actions = (
    <div className="flight-actions">
      {ready && (
        <Button icon="flight_takeoff" onClick={onTakeOff}>
          Xác nhận cất cánh
        </Button>
      )}
      <Button variant={current ? 'outline' : 'primary'} icon="refresh" onClick={() => setMeasuring(true)}>
        Đo lại
      </Button>
    </div>
  )
  return (
    <>
      {conditional?.status === 'APPROVED' && (
        <Notice tone={isExpired(latest, now) ? 'warning' : 'success'} className="" title="Manager đã đồng ý">
          {isExpired(latest, now)
            ? 'Số đo đã hết hạn nên phải đo lại. Nếu kết quả vẫn là bay có điều kiện thì cần xin duyệt lại.'
            : conditional.response || 'Áp dụng đúng các điều kiện đã cam kết khi bay.'}
        </Notice>
      )}
      {current && <ReadingLeft check={current} now={now} />}
      {ready && actions}
      <CheckSummary checks={log.checks!} />
      {canRequestConditional(ticket, log, now) && (
        <ConditionalForm
          options={activeActions(data.policy)}
          onSend={(actions, note) =>
            act(
              (draft, actor) => requestConditional(draft, actor, ticket.code, log.number, actions, note),
              'Đã gửi Manager duyệt.',
            )
          }
        />
      )}
      {!ready && actions}
    </>
  )
}

/** Số đo cạn dần theo thời gian; hết thì phải đo lại mới cất cánh được. */
function ReadingLeft({ check, now }: { check: PreflightCheck; now: Date }) {
  const { minutes, share } = readingLeft(check, now)
  return (
    <div className="reading-left">
      <p>
        Số đo còn dùng được <strong>{minutes} phút</strong>
      </p>
      <div aria-hidden="true">
        <i style={{ width: `${share}%` }} />
      </div>
    </div>
  )
}
