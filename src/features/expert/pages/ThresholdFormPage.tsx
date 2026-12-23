import { useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import Button from '@/components/ui/Button'
import { Field, NumberInput, Select } from '@/components/ui/FormFields'
import { inputClass } from '@/components/ui/inputClass'
import Notice from '@/components/ui/Notice'
import PageHeading from '@/components/ui/PageHeading'
import Panel from '@/components/ui/Panel'
import FlightImpact from '@/features/fleet/components/FlightImpact'
import ActionDialog from '@/features/manager/components/ActionDialog'
import { openProposals } from '@/features/manager/reports'
import { missionTypeLabels } from '@/features/requests/labels'
import TicketNotFound from '@/features/requests/pages/TicketNotFound'
import type { MissionType } from '@/features/requests/types'
import { OnBadge, PolicyHistory, ProposalNotice, ScoreScale } from '../components/PolicyBits'
import { expertPaths } from '../paths'
import {
  changesOf,
  flightsUsing,
  isDefaultSet,
  isOrdered,
  saveThreshold,
  scopeText,
  toggleThreshold,
} from '../policyRules'
import type { PolicyScope, ThresholdSet } from '../policyTypes'
import { answerWith, usePolicyWork } from '../usePolicyWork'

const numberOf = (text: string) => (text.trim() ? Number(text.replace(',', '.')) : NaN)

export default function ThresholdFormPage() {
  const { code } = useParams()
  const { policy } = usePolicyWork()
  const set = policy.thresholds.find((item) => item.code === code)
  if (code && !set)
    return (
      <TicketNotFound backTo={expertPaths.thresholds} title="Không tìm thấy bộ ngưỡng" text="Không có bộ ngưỡng này" />
    )
  return <ThresholdForm key={`${code}-${set?.version}`} set={set} />
}

function ThresholdForm({ set }: { set?: ThresholdSet }) {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const { data, policy, drones, profiles, activeProfiles, act } = usePolicyWork()
  const [scope, setScope] = useState<PolicyScope>({ type: set?.type ?? '', profileId: set?.profileId ?? '' })
  const [degraded, setDegraded] = useState(set ? String(set.degraded) : '')
  const [fly, setFly] = useState(set ? String(set.fly) : '')
  const [basis, setBasis] = useState('')
  const [problem, setProblem] = useState('')
  const [toggling, setToggling] = useState(false)
  const [reason, setReason] = useState('')
  const proposal = params.get('deXuat')
  const values = { degraded: numberOf(degraded), fly: numberOf(fly) }
  const entered = !Number.isNaN(values.degraded) && !Number.isNaN(values.fly)
  const ordered = isOrdered(values)
  const chosen = !!set || !isDefaultSet(scope)
  const flights = chosen ? flightsUsing(data, drones, scope) : []

  const save = () => {
    const failure = act(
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
    setProblem(failure ?? '')
    if (!failure) navigate(expertPaths.thresholds)
  }
  return (
    <>
      <PageHeading
        crumbs={[{ label: 'Bộ ngưỡng quyết định', to: '/bo-nguong' }, { label: set?.code ?? 'Thêm bộ ngưỡng' }]}
        title={set ? scopeText(set, profiles, 'Mặc định cho mọi chuyến') : 'Thêm bộ ngưỡng'}
        subtitle={
          set
            ? `${set.code} · phiên bản v${set.version}. Lưu sẽ tạo phiên bản mới, đánh giá cũ giữ nguyên.`
            : 'Đặt ngưỡng riêng cho một loại nhiệm vụ, một dòng drone, hoặc cả hai.'
        }
        badge={set && <OnBadge on={set.active} labels={['Đang dùng', 'Đã ngưng']} />}
      />
      <ProposalNotice item={openProposals(data).find((item) => item.code === proposal)} />
      {problem && (
        <Notice tone="error" alert>
          {problem}
        </Notice>
      )}
      <form
        className="ticket-layout"
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          save()
        }}
      >
        <div className="min-w-0 space-y-5">
          {!set && (
            <Panel title="Áp dụng cho">
              <div className="grid gap-4 p-5 sm:grid-cols-2">
                <Field label="Loại nhiệm vụ" htmlFor="threshold-type">
                  <Select
                    id="threshold-type"
                    value={scope.type}
                    placeholder="Mọi loại nhiệm vụ"
                    options={Object.entries(missionTypeLabels).map(([value, label]) => ({ value, label }))}
                    onChange={(value) => setScope((current) => ({ ...current, type: value as MissionType | '' }))}
                  />
                </Field>
                <Field label="Dòng drone" htmlFor="threshold-profile">
                  <Select
                    id="threshold-profile"
                    value={scope.profileId}
                    placeholder="Mọi dòng drone"
                    options={activeProfiles.map(({ id, model }) => ({ value: id, label: model }))}
                    onChange={(profileId) => setScope((current) => ({ ...current, profileId }))}
                  />
                </Field>
              </div>
            </Panel>
          )}
          <Panel title="Hai mốc điểm">
            <div className="space-y-5 p-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Bay có điều kiện từ" htmlFor="threshold-degraded" required>
                  <NumberInput
                    id="threshold-degraded"
                    unit="điểm"
                    step="0.01"
                    value={degraded}
                    onChange={setDegraded}
                  />
                </Field>
                <Field label="Có thể bay từ" htmlFor="threshold-fly" required>
                  <NumberInput id="threshold-fly" unit="điểm" step="0.01" value={fly} onChange={setFly} />
                </Field>
              </div>
              {entered &&
                (ordered ? (
                  <ScoreScale {...values} labelled />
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
                  value={basis}
                  onChange={(event) => setBasis(event.target.value)}
                />
              </Field>
            </div>
          </Panel>
        </div>
        <aside className="space-y-5">
          <Panel title={set ? `Lưu phiên bản v${set.version + 1}` : 'Lưu bộ ngưỡng'}>
            <div className="space-y-4 p-5">
              {(!set || set.active) && <FlightImpact flights={flights} />}
              <div className="space-y-3">
                <Button type="submit" icon="save" className="w-full">
                  {set ? `Lưu thành v${set.version + 1}` : 'Lưu bộ ngưỡng'}
                </Button>
                {set && !isDefaultSet(set) && (
                  <Button
                    variant={set.active ? 'danger-outline' : 'outline'}
                    className="w-full"
                    onClick={() => setToggling(true)}
                  >
                    {set.active ? 'Ngưng dùng' : 'Dùng lại'}
                  </Button>
                )}
                <Button variant="secondary" className="w-full" onClick={() => navigate(expertPaths.thresholds)}>
                  Hủy
                </Button>
              </div>
              {set && isDefaultSet(set) && (
                <p className="text-body-sm text-on-surface-variant">Bộ mặc định không ngưng được.</p>
              )}
            </div>
          </Panel>
          {set && <PolicyHistory changes={changesOf(policy, 'threshold', set.code)} />}
        </aside>
      </form>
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
