import { useState } from 'react'
import { useParams } from 'react-router-dom'
import Button from '@/components/ui/Button'
import Notice from '@/components/ui/Notice'
import PageHeading from '@/components/ui/PageHeading'
import Panel from '@/components/ui/Panel'
import { activeActions } from '@/features/expert/policyRules'
import { customerName } from '@/features/manager/common'
import { CheckSummary, ExecutionPanel, IncidentPanel } from '@/features/manager/components/FlightReport'
import { LogBadge } from '@/features/manager/components/LogRow'
import TakeoffMap from '@/features/manager/components/TakeoffMap'
import VersionHistory from '@/features/manager/components/VersionHistory'
import {
  landingLabel,
  missionArea,
  sampleAssessment,
  slotText,
  startModeLabels,
  takeoffLabel,
} from '@/features/manager/planning'
import { ConfirmDialog, FactRows, Facts, ReasonDialog } from '@/features/requests/components/TicketParts'
import { formatDay, formatMoment, vnDate } from '@/features/requests/dates'
import TicketNotFound from '@/features/requests/pages/TicketNotFound'
import { useRequests, type RequestsStore } from '@/features/requests/requestsContext'
import { termRows } from '@/features/requests/termRows'
import { problemOf } from '@/features/requests/ticketRules'
import type { FlightLog, MissionTicket } from '@/features/requests/types'
import ConditionalForm from '../components/ConditionalForm'
import IncidentDialog from '../components/IncidentDialog'
import PreflightForm from '../components/PreflightForm'
import ResultForm from '../components/ResultForm'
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
  ownFlights,
  reportIncident,
  requestConditional,
  returnFlight,
  savePreflight,
  takeOff,
} from '../flightRules'
import { flightStages, flightStep, stageOf } from '../operatorItems'
import { operatorPaths } from '../paths'
import { currentCheck, isExpired, latestCheck } from '../preflight'
import { useFlightDrone } from '../useFlightDrone'
import { useNow } from '../useNow'

export default function OperatorFlightPage() {
  const { code, number } = useParams()
  const { data, userName } = useRequests()
  const flight = ownFlights(data, userName).find(
    ({ ticket, log }) => ticket.code === code && String(log.number) === number,
  )
  if (!flight)
    return (
      <TicketNotFound backTo={operatorPaths.flights} title="Không tìm thấy chuyến bay" text="Không có chuyến bay này" />
    )
  return <Flight key={`${code}-${number}`} ticket={flight.ticket} log={flight.log} />
}

type Act = (action: Parameters<RequestsStore['run']>[0], success: string) => string | null

function Flight({ ticket, log }: { ticket: MissionTicket; log: FlightLog }) {
  const { data, run } = useRequests()
  const now = useNow()
  const [dialog, setDialog] = useState<'takeoff' | 'hold' | 'return' | 'incident' | 'land' | null>(null)
  const drone = useFlightDrone(log.droneId)
  const close = () => setDialog(null)
  const act: Act = (action, success) => problemOf(run(action, success))
  const stage = stageOf(ticket, log, now)
  const step = flightStep(ticket, log, now)
  const { landed } = log
  const wrongDay = log.status === 'PLANNED' && log.date !== vnDate(now)
  const dayNote = `Chuyến này lên lịch ngày ${formatDay(log.date)}, hôm nay là ${formatDay(vnDate(now))}.`
  return (
    <>
      <PageHeading
        crumbs={[
          { label: 'Chuyến bay của tôi', to: '/chuyen-bay' },
          { label: `${ticket.code} · Chuyến ${log.number}` },
        ]}
        title={ticket.title}
        subtitle={slotText(log)}
        badge={<LogBadge ticket={ticket} log={log} />}
      />
      <div className="ticket-layout">
        <div className="min-w-0 space-y-5">
          <Panel title={step.title}>
            {log.status !== 'CANCELLED' && (
              <ol className="ticket-steps" aria-label="Các bước thực hiện chuyến bay">
                {flightStages.map((label, index) => {
                  const state = index < stage ? 'done' : index === stage ? 'current' : 'next'
                  return (
                    <li key={label} data-state={state} aria-current={state === 'current' ? 'step' : undefined}>
                      <span aria-hidden="true" />
                      {label}
                    </li>
                  )
                })}
              </ol>
            )}
            <div className="space-y-5 p-5">
              {step.detail && <p className="text-body-md">{step.detail}</p>}
              {wrongDay && !flightHold(ticket, log) && (
                <Notice tone="warning" className="">
                  {dayNote}
                </Notice>
              )}
              {log.status === 'PLANNED' && !flightHold(ticket, log) && (
                <BeforeFlight ticket={ticket} log={log} now={now} act={act} onTakeOff={() => setDialog('takeoff')} />
              )}
              {log.status === 'IN_FLIGHT' && !log.safeAt && (
                <>
                  <Facts
                    items={[
                      ['Cất cánh lúc', log.takeoffAt && formatMoment(log.takeoffAt)],
                      ['Hạ cánh dự kiến', `${log.end} tại ${landingLabel(data, log)}`],
                    ]}
                  />
                  <div className="flex flex-wrap gap-3">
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
                  places={landingChoices(data)}
                  onSave={(input) =>
                    act(
                      (draft, actor) => finishFlight(draft, actor, ticket.code, log.number, drone, input),
                      'Đã lưu kết quả, chờ bạn giao Manager.',
                    )
                  }
                />
              )}
              {stage === 4 && (
                <Button
                  icon="send"
                  onClick={() =>
                    act(
                      (draft, actor) => handOverResult(draft, actor, ticket.code, log.number),
                      'Đã giao kết quả cho Manager.',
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
                      ...(landed.stationId
                        ? ([['Trạm nhận drone', landed.receivedAt ? 'Đã nhận' : 'Chờ Manager xác nhận']] as [
                            string,
                            string,
                          ][])
                        : []),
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
        <Panel title="Kế hoạch bay" aside={`Phiên bản ${log.version}`}>
          <div className="space-y-5 p-5">
            <FactRows
              items={[
                ['Ngày bay', formatDay(log.date)],
                ['Giờ bay', `${log.start}–${log.end}`],
                ['Xuất phát', startModeLabels[log.mode]],
                ['Cất cánh', takeoffLabel(data, log)],
                ['Hạ cánh', landingLabel(data, log)],
                ['Drone', `${drone.name} · ${drone.model}`],
                ['Pin', drone.batteries.join(', ')],
                ['Đánh giá lúc lập', sampleAssessment({ ...log, conditional: null })],
                ['Khách hàng', customerName(data, ticket.customerId)],
                ['Manager', ticket.manager],
              ]}
            />
            <TakeoffMap data={data} ticket={ticket} plan={log} note="Vị trí minh họa, chốt lại tại ruộng." />
          </div>
        </Panel>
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
    </>
  )
}

interface BeforeFlightProps {
  ticket: MissionTicket
  log: FlightLog
  now: Date
  act: Act
  onTakeOff: () => void
}

function BeforeFlight({ ticket, log, now, act, onTakeOff }: BeforeFlightProps) {
  const { data } = useRequests()
  const drone = useFlightDrone(log.droneId)
  const [measuring, setMeasuring] = useState(false)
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
        onCancel={latest ? () => setMeasuring(false) : undefined}
        onSave={(input) => {
          const problem = act(
            (draft, actor) => savePreflight(draft, actor, ticket.code, log.number, drone, input),
            'Đã lưu kết quả kiểm tra.',
          )
          if (!problem) setMeasuring(false)
          return problem
        }}
      />
    )
  const ready = canTakeOff(ticket, log, now)
  return (
    <>
      {conditional?.status === 'APPROVED' && (
        <Notice tone={isExpired(latest, now) ? 'warning' : 'success'} className="" title="Manager đã đồng ý">
          {isExpired(latest, now)
            ? 'Số đo đã hết hạn nên phải đo lại. Nếu kết quả vẫn là bay có điều kiện thì cần xin duyệt lại.'
            : conditional.response || 'Áp dụng đúng các điều kiện đã cam kết khi bay.'}
        </Notice>
      )}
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
      <div className="flex flex-wrap gap-3">
        {ready && (
          <Button icon="flight_takeoff" onClick={onTakeOff}>
            Xác nhận cất cánh
          </Button>
        )}
        <Button variant={current ? 'outline' : 'primary'} icon="refresh" onClick={() => setMeasuring(true)}>
          Đo lại
        </Button>
      </div>
    </>
  )
}
