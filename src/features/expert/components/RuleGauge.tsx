import { dssLabels } from '@/features/manager/reports'
import { amount, conditionText, gaugeRange, limitFieldLabels, ruleVariables } from '../policyRules'
import type { RuleCondition, RuleKind } from '../policyTypes'

/** Thanh đo của một luật: vạch là giới hạn, phần tô màu là vùng vi phạm. */
export default function RuleGauge({ rule }: { rule: RuleCondition & { kind: RuleKind } }) {
  const [from, to] = gaugeRange(rule)
  const at = Math.min(100, Math.max(0, ((rule.limit - from) / (to - from)) * 100))
  const upward = rule.operator.startsWith('G')
  const unit = rule.limitField ? '%' : ruleVariables[rule.variable].unit
  const violated = dssLabels[rule.kind === 'HARD' ? 'NO_FLY' : 'DEGRADED']
  const labels = ['Đạt', violated]
  return (
    <div className="rule-gauge" data-kind={rule.kind}>
      <div role="img" aria-label={`Vi phạm khi ${conditionText(rule)}`}>
        <i style={{ left: upward ? `${at}%` : 0, width: `${upward ? 100 - at : at}%` }} />
        <b style={{ left: `${at}%` }}>
          <span data-edge={at < 12 ? 'start' : at > 88 ? 'end' : undefined}>{amount(rule.limit, unit)}</span>
        </b>
      </div>
      <p aria-hidden="true">
        {(upward ? labels : labels.toReversed()).map((label) => (
          <span key={label} data-violated={label === violated || undefined}>
            {label}
          </span>
        ))}
      </p>
      {rule.limitField && <small>100% là {limitFieldLabels[rule.limitField]}</small>}
    </div>
  )
}
