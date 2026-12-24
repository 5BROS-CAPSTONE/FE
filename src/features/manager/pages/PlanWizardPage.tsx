import { useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import Button from '@/components/ui/Button'
import { Field } from '@/components/ui/FormFields'
import { inputClass } from '@/components/ui/inputClass'
import Notice from '@/components/ui/Notice'
import PageHeading from '@/components/ui/PageHeading'
import Panel from '@/components/ui/Panel'
import { ConfirmDialog, Facts, FactRows, ReasonDialog } from '@/features/requests/components/TicketParts'
import { formatDay } from '@/features/requests/dates'
import { missionTypeLabels, shiftLabels } from '@/features/requests/labels'
import TicketNotFound from '@/features/requests/pages/TicketNotFound'
import { useRequests } from '@/features/requests/requestsContext'
import { problemOf } from '@/features/requests/ticketRules'
import type { MissionTicket, PlanDraft } from '@/features/requests/types'
import { customerName, fieldName, staffMissionTickets } from '../common'
import { AlternativeList, PickList, StartStep } from '../components/PlanSteps'
import { managerMissionActions } from '../missionRules'
import { staffPaths } from '../paths'
import {
  alternatives,
  batteryRounds,
  changeDraft,
  chosenSlot,
  confirmReturned,
  draftFor,
  droneOptions,
  flightEstimate,
  landingLabel,
  missionArea,
  operatorOptions,
  planProblem,
  planSteps,
  proposeAlternative,
  publishPlan,
  recordWaiting,
  returnedLog,
  sampleAssessment,
  startModeLabels,
  savePlanDraft,
  slotText,
  startProblem,
  takeoffLabel,
  timeOptions,
  type Alternative,
} from '../planning'
import { useDroneResources } from '../useDroneResources'

export default function PlanWizardPage() {
  const { code } = useParams()
  const [params] = useSearchParams()
  const { data, userName } = useRequests()
  const ticket = staffMissionTickets(data).find((item) => item.code === code)
  if (!ticket || !managerMissionActions(ticket, userName).plan)
    return <TicketNotFound backTo={staffPaths.planning} text="Phiếu này không chờ bạn lập kế hoạch" />
  const editing = Number(params.get('chuyen')) || null
  return <PlanWizard key={`${ticket.code}-${editing}-${ticket.version}`} ticket={ticket} editing={editing} />
}

function PlanWizard({ ticket, editing }: { ticket: MissionTicket; editing: number | null }) {
  const { data, run } = useRequests()
  const navigate = useNavigate()
  const drones = useDroneResources()
  const [draft, setDraft] = useState(() => draftFor(ticket, editing))
  const [problem, setProblem] = useState('')
  const [showOthers, setShowOthers] = useState(false)
  const [proposing, setProposing] = useState<Alternative | null>(null)
  const [dialog, setDialog] = useState<'returned' | 'waiting' | 'publish' | null>(null)
  const now = new Date()
  const returned = returnedLog(ticket)
  const lastChange = ticket.changes.at(-1)
  const { step } = draft

  /** Lưu nháp sau mỗi thay đổi để thoát ra vào lại vẫn còn. Nháp chưa giữ lịch của ai. */
  const update = (next: PlanDraft) => {
    setDraft(next)
    setProblem('')
    run((store, actor) => savePlanDraft(store, actor, ticket.code, next))
  }
  const change = (patch: Partial<PlanDraft>) => update(changeDraft(draft, patch))

  const slots = timeOptions(data, ticket, draft, now)
  const slot = chosenSlot(data, ticket, draft, now)
  const estimate = flightEstimate(data, ticket, draft)
  const chosenDrone = drones.find((drone) => drone.id === draft.droneId)
  const droneList = slot ? droneOptions(data, ticket, draft, slot, drones, draft.editing) : []
  const operatorList = slot ? operatorOptions(data, ticket, slot, draft.editing) : []
  const shortOf = [
    droneList.length > 0 && droneList.every((item) => item.problem) && 'drone',
    operatorList.length > 0 && operatorList.every((item) => item.problem) && 'Operator',
  ].filter(Boolean)
  const stuck = (step === 2 && !slots.length) || (step === 3 && shortOf.length > 0)

  const problemAt = [
    startProblem(data, ticket, draft),
    slot ? '' : 'Vui lòng chọn khung giờ',
    planProblem(data, ticket, draft, drones, now),
  ]
  const next = () => {
    const found = problemAt[step - 1]
    if (found) setProblem(found)
    else {
      setShowOthers(false)
      update({ ...draft, step: step + 1 })
    }
  }
  const publish = () => {
    const result = run(
      (store, actor) => publishPlan(store, actor, ticket.code, draft, drones),
      draft.editing === null ? 'Đã đưa chuyến bay lên lịch.' : 'Đã cập nhật kế hoạch bay.',
    )
    if (result.ok) navigate(staffPaths.log(ticket.code, result.value))
    return problemOf(result)
  }

  const heading = (
    <PageHeading
      crumbs={[{ label: 'Lập kế hoạch', to: '/lap-ke-hoach' }, { label: ticket.code }]}
      title={draft.editing === null ? 'Lập kế hoạch bay' : `Sửa kế hoạch chuyến ${draft.editing}`}
      subtitle={ticket.title}
    />
  )
  const request = (
    <Panel title="Yêu cầu của khách" aside={<Link to={staffPaths.missionTicket(ticket.code)}>Xem phiếu</Link>}>
      <div className="p-5">
        <FactRows
          items={[
            ['Khách hàng', customerName(data, ticket.customerId)],
            ['Nhiệm vụ', ticket.terms.type && missionTypeLabels[ticket.terms.type]],
            ['Cánh đồng', fieldName(data, ticket.terms.fieldId)],
            ['Diện tích', `${missionArea(data, ticket).toFixed(1)} ha`],
            ['Phiên bản yêu cầu', ticket.version],
            ['Ngày bay', formatDay(ticket.terms.date)],
            ['Khung giờ', ticket.terms.shift && shiftLabels[ticket.terms.shift]],
          ]}
        />
      </div>
      <div className="border-t border-outline-variant p-5">
        <h3 className="mb-1 text-sm font-semibold">Phương án đang lập</h3>
        <p className="mb-3 text-body-sm text-on-surface-variant">Bản nháp, tự lưu, chưa giữ lịch của ai.</p>
        <FactRows
          items={[
            ['Hình thức', startModeLabels[draft.mode]],
            ['Cất cánh', takeoffLabel(data, draft)],
            ['Hạ cánh', landingLabel(data, draft)],
            ['Giờ bay', slot && `${slot.start}–${slot.end}`],
            ['Drone', chosenDrone?.name],
            ['Operator', draft.operator],
          ]}
        />
      </div>
    </Panel>
  )

  if (returned)
    return (
      <>
        {heading}
        <div className="ticket-layout">
          <Panel title={`Chuyến ${returned.number} không cất cánh`}>
            <div className="space-y-4 p-5">
              <p className="text-body-md">
                {returned.operator} báo: {returned.returned!.reason}
              </p>
              <p className="text-body-sm text-on-surface-variant">
                Xác nhận hủy chuyến {slotText(returned)} để trả lại lịch của drone và Operator, sau đó lập kế hoạch mới.
              </p>
              <Button icon="event_busy" onClick={() => setDialog('returned')}>
                Hủy chuyến này
              </Button>
            </div>
          </Panel>
          {request}
        </div>
        {dialog === 'returned' && (
          <ReasonDialog
            title={`Hủy chuyến ${returned.number}?`}
            description="Chuyến đã hủy vẫn giữ lại trong lịch sử của phiếu."
            label="Lý do hủy chuyến"
            confirm="Hủy chuyến"
            danger
            onClose={() => setDialog(null)}
            onConfirm={(text) =>
              problemOf(run((store, actor) => confirmReturned(store, actor, ticket.code, text), 'Đã hủy chuyến.'))
            }
          />
        )}
      </>
    )

  return (
    <>
      {heading}
      <div className="ticket-layout">
        <div className="min-w-0 space-y-5">
          <Panel title={`${step}. ${planSteps[step - 1]}`} aside={`Bước ${step}/${planSteps.length}`}>
            <ol className="ticket-steps" aria-label="Các bước lập kế hoạch">
              {planSteps.map((label, index) => {
                const state = index + 1 < step ? 'done' : index + 1 === step ? 'current' : 'next'
                return (
                  <li key={label} data-state={state} aria-current={state === 'current' ? 'step' : undefined}>
                    <span aria-hidden="true" />
                    {state === 'done' ? (
                      <button
                        type="button"
                        className="underline underline-offset-4"
                        onClick={() => update({ ...draft, step: index + 1 })}
                      >
                        {label}
                      </button>
                    ) : (
                      label
                    )}
                  </li>
                )
              })}
            </ol>
            <div className="space-y-5 p-5">
              {problem && (
                <Notice tone="error" alert className="">
                  {problem}
                </Notice>
              )}
              {step === 1 && lastChange?.status === 'REVISION_REQUESTED' && (
                <Notice tone="warning" className="" title="Khách chưa đồng ý đề xuất trước">
                  {lastChange.reply}
                </Notice>
              )}
              {step === 1 && draft.waiting && (
                <Notice className="" title="Đang chờ xử lý">
                  {draft.waiting}
                </Notice>
              )}
              {step === 1 && <StartStep data={data} ticket={ticket} draft={draft} onChange={change} />}
              {step === 2 && (
                <>
                  <Facts
                    columns={3}
                    items={[
                      ['Thời gian tác nghiệp', `${estimate.task} phút`],
                      ['Bay từ trạm ra ruộng', `${estimate.outbound} phút`],
                      ['Bay về trạm', `${estimate.inbound} phút`],
                      ['Chuẩn bị và làm tròn', `${estimate.buffer} phút`],
                      ['Tổng thời lượng', `${estimate.duration} phút`],
                      ['Khung giờ khách chọn', ticket.terms.shift && shiftLabels[ticket.terms.shift]],
                    ]}
                  />
                  <p className="text-body-sm text-on-surface-variant">
                    Tính theo định mức mẫu {estimate.perHa} phút/ha cho {missionArea(data, ticket).toFixed(1)} ha.
                  </p>
                  {slots.length ? (
                    <PickList
                      name="plan-slot"
                      label="Khung giờ"
                      value={draft.start}
                      options={slots.map((slot) => ({
                        id: slot.start,
                        name: `${slot.start}–${slot.end}`,
                        detail: `${estimate.duration} phút · ${sampleAssessment({ ...draft, start: slot.start })} (mẫu)`,
                        problem: '',
                      }))}
                      onChange={(start) => change({ start, date: ticket.terms.date })}
                    />
                  ) : (
                    <Notice tone="warning" className="">
                      Không có khung giờ nào đủ thời gian trong {formatDay(ticket.terms.date)},{' '}
                      {ticket.terms.shift && shiftLabels[ticket.terms.shift].toLocaleLowerCase('vi')}.
                    </Notice>
                  )}
                </>
              )}
              {step === 3 && (
                <>
                  {shortOf.length > 0 && (
                    <Notice tone="warning" className="">
                      Khung giờ này không còn {shortOf.join(' và ')} nào trống.
                    </Notice>
                  )}
                  <div className="grid gap-5 xl:grid-cols-2">
                    <div>
                      <h3 className="mb-2 text-sm font-semibold">Drone</h3>
                      <PickList
                        name="plan-drone"
                        label="Drone"
                        value={draft.droneId}
                        options={droneList}
                        onChange={(droneId) => change({ droneId })}
                      />
                    </div>
                    <div>
                      <h3 className="mb-2 text-sm font-semibold">Operator</h3>
                      <PickList
                        name="plan-operator"
                        label="Operator"
                        value={draft.operator}
                        options={operatorList}
                        onChange={(operator) => change({ operator })}
                      />
                    </div>
                  </div>
                </>
              )}
              {step === 4 && (
                <>
                  <Facts
                    items={[
                      ['Mã phiếu', ticket.code],
                      ['Phiên bản yêu cầu', ticket.version],
                      [
                        'Vùng tác nghiệp',
                        `${fieldName(data, ticket.terms.fieldId)} · ${missionArea(data, ticket).toFixed(1)} ha`,
                      ],
                      ['Khung giờ khách chọn', ticket.terms.shift && shiftLabels[ticket.terms.shift]],
                      ['Ngày và giờ bay', slot && slotText(slot)],
                      ['Thời gian tác nghiệp', `${estimate.task} phút`],
                      ['Tổng thời lượng', `${estimate.duration} phút`],
                      ['Hình thức', startModeLabels[draft.mode]],
                      ['Drone', chosenDrone?.name],
                      ['Pin dự kiến', chosenDrone && batteryRounds(estimate.airborne, chosenDrone)],
                      ['Operator', draft.operator],
                      ['Cất cánh', takeoffLabel(data, draft)],
                      ['Hạ cánh', landingLabel(data, draft)],
                      ['Đánh giá dự kiến (mẫu)', sampleAssessment(draft)],
                    ]}
                  />
                  {sampleAssessment(draft) === 'Bay có điều kiện' && (
                    <Notice tone="warning" className="">
                      Khung giờ này có thể gió gần ngưỡng. Vẫn lên lịch được, Operator sẽ đo lại trước bay và xin bạn
                      duyệt nếu cần.
                    </Notice>
                  )}
                  {draft.editing !== null && (
                    <Field label="Lý do đổi kế hoạch" htmlFor="plan-reason" required>
                      <textarea
                        id="plan-reason"
                        className={inputClass()}
                        maxLength={500}
                        value={draft.reason}
                        onChange={(event) => change({ reason: event.target.value })}
                      />
                    </Field>
                  )}
                </>
              )}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-outline-variant pt-5">
                {step > 1 ? (
                  <Button variant="outline" onClick={() => update({ ...draft, step: step - 1 })}>
                    Quay lại
                  </Button>
                ) : (
                  <span />
                )}
                <div className="flex flex-wrap gap-3">
                  {(step === 2 || step === 3) && !stuck && (
                    <Button variant="secondary" onClick={() => setShowOthers((shown) => !shown)}>
                      {showOthers ? 'Ẩn phương án khác' : 'Xem phương án khác'}
                    </Button>
                  )}
                  {step === 4 && (
                    <Button
                      variant="outline"
                      icon="save"
                      onClick={() => navigate(staffPaths.missionTicket(ticket.code))}
                    >
                      Giữ nháp
                    </Button>
                  )}
                  {step < 4 ? (
                    !stuck && <Button onClick={next}>Tiếp tục</Button>
                  ) : (
                    <Button icon="event_available" onClick={() => setDialog('publish')}>
                      {draft.editing === null ? 'Đưa lên lịch' : 'Cập nhật lịch'}
                    </Button>
                  )}
                </div>
              </div>
            </div>
          </Panel>
          {(stuck || showOthers) && (step === 2 || step === 3) && (
            <Panel title="Phương án khác">
              <div className="space-y-4 p-5">
                <AlternativeList
                  options={alternatives(data, ticket, draft, drones, now)}
                  onUse={(option) => {
                    setShowOthers(false)
                    update({ ...changeDraft(draft, { start: option.start, date: option.date }), step: 3 })
                  }}
                  onPropose={setProposing}
                />
                <Button variant="outline" icon="hourglass_empty" onClick={() => setDialog('waiting')}>
                  Ghi nhận đang chờ
                </Button>
              </div>
            </Panel>
          )}
        </div>
        {request}
      </div>
      {proposing && (
        <ReasonDialog
          title="Đề xuất lịch khác với khách"
          description={`${slotText(proposing)}. Phiếu chuyển sang khách, khách đồng ý thì bạn lập kế hoạch tiếp.`}
          label="Lý do đổi lịch"
          confirm="Gửi khách xác nhận"
          onClose={() => setProposing(null)}
          onConfirm={(text) => {
            const result = run(
              (store, actor) => proposeAlternative(store, actor, ticket.code, proposing, draft, text),
              'Đã gửi đề xuất cho khách.',
            )
            if (result.ok) navigate(staffPaths.missionTicket(ticket.code))
            return problemOf(result)
          }}
        />
      )}
      {dialog === 'publish' && (
        <ConfirmDialog
          title={draft.editing === null ? 'Đưa chuyến bay lên lịch?' : 'Cập nhật lịch bay?'}
          description={`${slot ? slotText(slot) : ''}, ${chosenDrone?.name ?? ''}, ${draft.operator}. Lịch của drone và Operator sẽ được giữ, Operator nhận thông báo.`}
          confirm="Xác nhận"
          onClose={() => setDialog(null)}
          onConfirm={publish}
        />
      )}
      {dialog === 'waiting' && (
        <ReasonDialog
          title="Ghi nhận đang chờ"
          description="Phiếu vẫn ở mục cần xử lý, kèm ghi chú để cả nhóm biết đang vướng gì."
          label="Đang chờ điều gì"
          confirm="Ghi nhận"
          onClose={() => setDialog(null)}
          onConfirm={(text) =>
            problemOf(run((store, actor) => recordWaiting(store, actor, ticket.code, draft, text), 'Đã ghi nhận.'))
          }
        />
      )}
    </>
  )
}
