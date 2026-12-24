import { useState } from 'react'
import { Badge } from '@/components/ui/Badge'
import Button from '@/components/ui/Button'
import DataTable from '@/components/ui/DataTable'
import EmptyState from '@/components/ui/EmptyState'
import { Field } from '@/components/ui/FormFields'
import { inputClass } from '@/components/ui/inputClass'
import MetricCard from '@/components/ui/MetricCard'
import Notice from '@/components/ui/Notice'
import Panel from '@/components/ui/Panel'
import FlightImpact from '@/features/fleet/components/FlightImpact'
import ActionDialog from '@/features/manager/components/ActionDialog'
import { dssDecisions, dssLabels } from '@/features/manager/reports'
import { formatMoment, vnDate } from '@/features/requests/dates'
import { missionTypeLabels } from '@/features/requests/labels'
import type { DssDecision } from '@/features/requests/types'
import { sampleAssessments } from '@/mocks/policy'
import {
  amount,
  conditionText,
  flightsInScope,
  maxTrialDays,
  toggleRule,
  ruleVariables,
  trialRangeError,
  trialText,
  tryRule,
} from '../policyRules'
import type { SafetyRule } from '../policyTypes'
import { useDialogParam } from '../useDialogParam'
import { usePolicyWork } from '../usePolicyWork'

const tones = { FLY: 'success', DEGRADED: 'warning', NO_FLY: 'danger' } as const
const Decision = ({ value }: { value: DssDecision }) => <Badge tone={tones[value]}>{dssLabels[value]}</Badge>

/** Chạy thử trên đánh giá cũ, rồi bật hoặc tắt luật ngay trong hộp. */
export default function RuleTrialDialog({ rule }: { rule: SafetyRule }) {
  const { data, policy, drones, profiles, act } = usePolicyWork()
  const { close } = useDialogParam()
  const [now] = useState(() => new Date())
  const today = vnDate(now)
  const [range, setRange] = useState({ from: vnDate(now, -maxTrialDays), to: today })
  const [shown, setShown] = useState<typeof range | null>(range)
  const [error, setError] = useState('')
  const [reason, setReason] = useState('')
  const verb = rule.enabled ? 'Tắt' : 'Bật'
  const result = shown && tryRule(policy, rule.code, sampleAssessments(now), profiles, shown.from, shown.to)
  const { label, unit } = ruleVariables[rule.variable]
  const moves = dssDecisions.flatMap((before) =>
    dssDecisions.flatMap((after) => {
      const count = result?.changed.filter((row) => row.before === before && row.after === after).length ?? 0
      return count ? [{ before, after, count }] : []
    }),
  )
  const day = (key: 'from' | 'to', text: string) => (
    <Field label={text} htmlFor={`trial-${key}`} required>
      <input
        id={`trial-${key}`}
        type="date"
        className={inputClass()}
        max={today}
        value={range[key]}
        onChange={(event) => setRange((current) => ({ ...current, [key]: event.target.value }))}
      />
    </Field>
  )
  return (
    <ActionDialog
      form
      icon="science"
      title={`Chạy thử luật ${rule.code}`}
      description={`${rule.name}: ${conditionText(rule)}. Thử ${verb.toLowerCase()} luật trên đánh giá cũ, không đổi dữ liệu thật.`}
      confirm={`${verb} luật`}
      cancel="Giữ nguyên"
      danger={rule.enabled}
      disabled={!result}
      onClose={close}
      onConfirm={() =>
        act(
          (draft, actor) => toggleRule(draft, actor, drones, rule.code, reason),
          `Đã ${verb.toLowerCase()} luật ${rule.code}.`,
        )
      }
    >
      <form
        noValidate
        className="grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
        onSubmit={(event) => {
          event.preventDefault()
          const problem = trialRangeError(range.from, range.to, today)
          setError(problem)
          setShown(problem ? null : range)
        }}
      >
        {error && (
          <Notice tone="error" alert className="sm:col-span-3">
            {error}
          </Notice>
        )}
        {day('from', 'Từ ngày')}
        {day('to', 'Đến ngày')}
        <Button type="submit" variant="outline" icon="play_arrow">
          Chạy thử
        </Button>
        <p className="text-body-sm text-on-surface-variant sm:col-span-3">Tối đa {maxTrialDays} ngày.</p>
      </form>
      {result && shown && (
        <>
          <section className="grid grid-cols-3 gap-3" aria-label="Kết quả chạy thử">
            <MetricCard label="Đánh giá trong phạm vi" value={result.total} />
            <MetricCard label="Vi phạm luật" value={result.violated} />
            <MetricCard label="Đổi quyết định" value={result.changed.length} />
          </section>
          <Panel
            title={`Đánh giá đổi quyết định nếu ${verb.toLowerCase()}`}
            aside={`${trialText(shown.from, shown.to)}, số liệu mẫu`}
          >
            {result.changed.length ? (
              <>
                <ul className="flex flex-wrap gap-x-8 gap-y-3 border-b border-outline-variant p-5">
                  {moves.map(({ before, after, count }) => (
                    <li key={before + after} className="flex flex-wrap items-center gap-2 text-body-md">
                      <Decision value={before} /> → <Decision value={after} />
                      <strong className="font-semibold">{count} đánh giá</strong>
                    </li>
                  ))}
                </ul>
                <DataTable
                  label="Đánh giá đổi quyết định"
                  rows={result.changed}
                  keyOf={({ item }) => item.code}
                  unit="đánh giá"
                  resetKey={`${shown.from}-${shown.to}`}
                  columns={[
                    {
                      label: 'Nhiệm vụ',
                      cell: ({ item }) => (
                        <>
                          {item.mission}
                          <small>
                            {missionTypeLabels[item.type]} ·{' '}
                            {profiles.find((entry) => entry.id === item.profileId)?.model}
                          </small>
                        </>
                      ),
                    },
                    { label: 'Thời điểm', cell: ({ item }) => formatMoment(item.at) },
                    { label, cell: ({ actual }) => amount(actual, unit) },
                    { label: 'Giới hạn', cell: ({ limit }) => amount(limit, unit) },
                    { label: 'Hiện tại', cell: ({ before }) => <Decision value={before} /> },
                    { label: `Nếu ${verb.toLowerCase()}`, cell: ({ after }) => <Decision value={after} /> },
                  ]}
                />
              </>
            ) : (
              <EmptyState icon="task_alt" title="Không có quyết định nào thay đổi" />
            )}
          </Panel>
          <Field label={`Lý do ${verb.toLowerCase()} luật`} htmlFor="trial-reason" required>
            <textarea
              id="trial-reason"
              className={inputClass()}
              maxLength={500}
              placeholder={`Chỉ cần khi bạn ${verb.toLowerCase()} luật, được lưu vào lịch sử thay đổi`}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          </Field>
          <FlightImpact flights={flightsInScope(data, drones, [rule])} />
        </>
      )}
    </ActionDialog>
  )
}
