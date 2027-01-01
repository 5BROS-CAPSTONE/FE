import { useState } from 'react'
import Button from '@/components/ui/Button'
import { Field, NumberInput, Select } from '@/components/ui/FormFields'
import { inputClass } from '@/components/ui/inputClass'
import Notice from '@/components/ui/Notice'
import FlightImpact from '@/features/fleet/components/FlightImpact'
import ActionDialog from '@/features/manager/components/ActionDialog'
import { dssDecisions, openProposals } from '@/features/manager/reports'
import { missionTypeLabels } from '@/features/requests/labels'
import type { MissionType } from '@/features/requests/types'
import { DecisionTag, PolicyHistory, ProposalNotice, ScoreScale } from './PolicyBits'
import { changesOf, flightsUsing, isDefaultSet, isOrdered, saveThreshold, toggleThreshold } from '../policyRules'
import type { PolicyScope, ThresholdSet } from '../policyTypes'
import { useDialogParam } from '../useDialogParam'
import { answerWith, usePolicyWork } from '../usePolicyWork'

const numberOf = (text: string) => (text.trim() ? Number(text.replace(',', '.')) : NaN)

/** Thêm hoặc sửa một bộ ngưỡng. */
export default function ThresholdFormDialog({ set }: { set?: ThresholdSet }) {
  const { proposal, close } = useDialogParam()
  const { data, policy, drones, profiles, activeProfiles, act } = usePolicyWork()
  const [scope, setScope] = useState<PolicyScope>({ type: set?.type ?? '', profileId: set?.profileId ?? '' })
  const [degraded, setDegraded] = useState(set ? String(set.degraded) : '')
  const [fly, setFly] = useState(set ? String(set.fly) : '')
  const [basis, setBasis] = useState('')
  const [toggling, setToggling] = useState(false)
  const [reason, setReason] = useState('')
  const values = { degraded: numberOf(degraded), fly: numberOf(fly) }
  const entered = !Number.isNaN(values.degraded) && !Number.isNaN(values.fly)
  const ordered = isOrdered(values)
  const chosen = !!set || !isDefaultSet(scope)
  const flights = chosen ? flightsUsing(data, drones, scope) : []

  const save = () =>
    act(
      (draft, actor) => {
        const code = saveThreshold(
          draft,
          actor,
          { drones, profiles },
          { ...scope, ...values, basis },
          set?.code ?? null,
        )
        answerWith(proposal, `Đã sửa bộ ngưỡng ${code}.`)(draft, actor)
      },
      set ? `Đã lưu ${set.code} thành v${set.version + 1}.` : 'Đã tạo bộ ngưỡng.',
    )
  return (
    <>
      <ActionDialog
        form
        icon={set ? 'edit' : 'add'}
        title={set ? `Sửa bộ ngưỡng ${set.code}` : 'Thêm bộ ngưỡng'}
        description={
          set
            ? `${set.active ? 'Đang dùng' : 'Đã ngưng'}, phiên bản v${set.version}. Lưu sẽ tạo phiên bản mới, đánh giá cũ giữ nguyên.`
            : 'Đặt ngưỡng riêng cho một loại nhiệm vụ, một dòng drone, hoặc cả hai.'
        }
        confirm={set ? `Lưu thành v${set.version + 1}` : 'Lưu bộ ngưỡng'}
        extra={
          set &&
          !isDefaultSet(set) && (
            <Button variant={set.active ? 'danger-outline' : 'outline'} onClick={() => setToggling(true)}>
              {set.active ? 'Ngưng dùng' : 'Dùng lại'}
            </Button>
          )
        }
        onClose={close}
        onConfirm={save}
      >
        <ProposalNotice item={openProposals(data).find((item) => item.code === proposal)} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Loại nhiệm vụ"
            htmlFor="threshold-type"
            hint={set ? 'Phạm vi không đổi được' : 'Để trống là mọi loại'}
          >
            <Select
              id="threshold-type"
              disabled={!!set}
              value={scope.type}
              placeholder="Mọi loại nhiệm vụ"
              options={Object.entries(missionTypeLabels).map(([value, label]) => ({ value, label }))}
              onChange={(value) => setScope((current) => ({ ...current, type: value as MissionType | '' }))}
            />
          </Field>
          <Field
            label="UAV Profile"
            htmlFor="threshold-profile"
            hint={set ? 'Cần phạm vi khác thì thêm bộ mới' : 'Để trống là mọi dòng'}
          >
            <Select
              id="threshold-profile"
              disabled={!!set}
              value={scope.profileId}
              placeholder="Mọi dòng drone"
              options={(set ? profiles : activeProfiles).map(({ id, model }) => ({ value: id, label: model }))}
              onChange={(profileId) => setScope((current) => ({ ...current, profileId }))}
            />
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Bay có điều kiện từ" htmlFor="threshold-degraded" required>
            <NumberInput id="threshold-degraded" unit="điểm" step="0.01" value={degraded} onChange={setDegraded} />
          </Field>
          <Field label="Có thể bay từ" htmlFor="threshold-fly" required>
            <NumberInput id="threshold-fly" unit="điểm" step="0.01" value={fly} onChange={setFly} />
          </Field>
        </div>
        {entered &&
          (ordered ? (
            <div>
              <ScoreScale {...values} />
              <p className="score-legend">
                {dssDecisions.toReversed().map((decision) => (
                  <DecisionTag key={decision} decision={decision} />
                ))}
              </p>
            </div>
          ) : (
            <Notice tone="error" className="">
              Cả hai mốc phải từ 0 đến 1, và mốc có thể bay phải cao hơn mốc có điều kiện.
            </Notice>
          ))}
        <Field label="Căn cứ chọn ngưỡng" htmlFor="threshold-basis" hint="Không bắt buộc">
          <textarea
            id="threshold-basis"
            className={inputClass()}
            maxLength={500}
            placeholder="Ví dụ: Kết quả các chuyến bay tháng trước"
            value={basis}
            onChange={(event) => setBasis(event.target.value)}
          />
        </Field>
        {set && isDefaultSet(set) && <Notice className="">Bộ mặc định không ngưng được.</Notice>}
        {(!set || set.active) && <FlightImpact flights={flights} />}
        {set && <PolicyHistory changes={changesOf(policy, 'threshold', set.code)} />}
      </ActionDialog>
      {toggling && set && (
        <ActionDialog
          title={`${set.active ? 'Ngưng dùng' : 'Dùng lại'} bộ ${set.code}?`}
          description={
            set.active
              ? 'Chuyến trong phạm vi này sẽ dùng bộ ngưỡng khớp tiếp theo.'
              : 'Chuyến trong phạm vi này sẽ dùng lại bộ ngưỡng này.'
          }
          confirm={set.active ? 'Ngưng dùng' : 'Dùng lại'}
          danger={set.active}
          onClose={() => setToggling(false)}
          onConfirm={() =>
            act(
              (draft, actor) => toggleThreshold(draft, actor, drones, set.code, reason),
              `Đã ${set.active ? 'ngưng' : 'dùng lại'} ${set.code}.`,
            )
          }
        >
          <Field label="Lý do" htmlFor="threshold-reason" required>
            <textarea
              id="threshold-reason"
              className={inputClass()}
              maxLength={500}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          </Field>
          <FlightImpact flights={flights} />
        </ActionDialog>
      )}
    </>
  )
}
