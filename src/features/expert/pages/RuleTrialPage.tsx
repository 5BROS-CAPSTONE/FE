import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Badge } from '@/components/ui/Badge'
import Button from '@/components/ui/Button'
import EmptyState from '@/components/ui/EmptyState'
import { Field } from '@/components/ui/FormFields'
import { inputClass } from '@/components/ui/inputClass'
import MetricCard from '@/components/ui/MetricCard'
import Notice from '@/components/ui/Notice'
import PageHeading from '@/components/ui/PageHeading'
import Panel from '@/components/ui/Panel'
import { dssDecisions, dssLabels } from '@/features/manager/reports'
import { formatMoment, vnDate } from '@/features/requests/dates'
import { missionTypeLabels } from '@/features/requests/labels'
import TicketNotFound from '@/features/requests/pages/TicketNotFound'
import type { DssDecision } from '@/features/requests/types'
import { sampleAssessments } from '@/mocks/policy'
import ToggleRuleDialog from '../components/ToggleRuleDialog'
import { expertPaths } from '../paths'
import { amount, conditionText, maxTrialDays, ruleVariables, trialRangeError, trialText, tryRule } from '../policyRules'
import type { SafetyRule } from '../policyTypes'
import { usePolicyWork } from '../usePolicyWork'

const tones = { FLY: 'success', DEGRADED: 'warning', NO_FLY: 'danger' } as const
const Decision = ({ value }: { value: DssDecision }) => <Badge tone={tones[value]}>{dssLabels[value]}</Badge>

export default function RuleTrialPage() {
  const { code } = useParams()
  const { policy } = usePolicyWork()
  const rule = policy.rules.find((item) => item.code === code)
  if (!rule)
    return <TicketNotFound backTo={expertPaths.rules} title="Không tìm thấy luật" text="Không có luật an toàn này" />
  return <RuleTrial key={`${rule.code}-${rule.enabled}`} rule={rule} />
}

function RuleTrial({ rule }: { rule: SafetyRule }) {
  const navigate = useNavigate()
  const { policy, profiles } = usePolicyWork()
  const [now] = useState(() => new Date())
  const today = vnDate(now)
  const [range, setRange] = useState({ from: vnDate(now, -maxTrialDays), to: today })
  const [shown, setShown] = useState<typeof range | null>(null)
  const [error, setError] = useState('')
  const [toggling, setToggling] = useState(false)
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
    <>
      <PageHeading
        crumbs={[
          { label: 'Luật an toàn', to: '/luat-an-toan' },
          { label: rule.code, to: `/luat-an-toan/${rule.code}` },
          { label: 'Chạy thử' },
        ]}
        title={`Thử ${verb.toLowerCase()} luật ${rule.code}`}
        subtitle={`${rule.name}: ${conditionText(rule)}. Chỉ tính lại trên đánh giá cũ, không đổi dữ liệu thật.`}
      />
      <Panel title="Khoảng thời gian" className="mb-5" aside={`Tối đa ${maxTrialDays} ngày`}>
        <form
          noValidate
          className="grid gap-4 p-5 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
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
          <Button type="submit" icon="play_arrow">
            Chạy thử
          </Button>
        </form>
      </Panel>
      {result && shown && (
        <>
          <section className="mb-5 grid gap-4 sm:grid-cols-3" aria-label="Kết quả chạy thử">
            <MetricCard label="Đánh giá đã xét" value={result.total} />
            <MetricCard label="Vi phạm luật này" value={result.violated} />
            <MetricCard label="Đổi quyết định" value={result.changed.length} />
          </section>
          <Panel
            title={`Đánh giá đổi quyết định nếu ${verb.toLowerCase()}`}
            className="mb-5"
            aside={`${trialText(shown.from, shown.to)}, số liệu mẫu`}
          >
            {result.changed.length ? (
              <>
                <ul className="flex flex-wrap gap-x-8 gap-y-3 border-b border-outline-variant p-5">
                  {moves.map(({ before, after, count }) => (
                    <li key={before + after} className="flex items-center gap-2 text-body-md">
                      <Decision value={before} /> → <Decision value={after} />
                      <strong className="font-semibold">{count} đánh giá</strong>
                    </li>
                  ))}
                </ul>
                <div className="max-h-96 overflow-auto p-4" tabIndex={0} role="region" aria-label="Danh sách đánh giá">
                  <table className="compare-table">
                    <thead>
                      <tr>
                        <th>Đánh giá</th>
                        <th>{label}</th>
                        <th>Giới hạn</th>
                        <th>Hiện tại</th>
                        <th>Nếu {verb.toLowerCase()}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {result.changed.map(({ item, actual, limit, before, after }) => (
                        <tr key={item.code}>
                          <td>
                            {item.code} · {missionTypeLabels[item.type]}
                            <small className="block text-body-sm text-on-surface-variant">
                              {formatMoment(item.at)} · {profiles.find((entry) => entry.id === item.profileId)?.model}
                            </small>
                          </td>
                          <td>{amount(actual, unit)}</td>
                          <td>{amount(limit, unit)}</td>
                          <td>
                            <Decision value={before} />
                          </td>
                          <td>
                            <Decision value={after} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            ) : (
              <EmptyState icon="task_alt" title="Không có quyết định nào thay đổi" />
            )}
          </Panel>
          <div className="flex flex-wrap justify-end gap-3">
            <Button variant="secondary" onClick={() => navigate(expertPaths.rule(rule.code))}>
              Giữ nguyên
            </Button>
            <Button variant={rule.enabled ? 'danger-outline' : 'primary'} onClick={() => setToggling(true)}>
              {verb} luật
            </Button>
          </div>
        </>
      )}
      {toggling && <ToggleRuleDialog tried rule={rule} onClose={() => setToggling(false)} />}
    </>
  )
}
