import { useState } from 'react'
import { dssDecisions, dssLabels } from '@/features/manager/reports'
import { scoreSteps } from '../expertOverview'
import { scoreText } from '../policyRules'

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)
const describe = (values: number[]) =>
  dssDecisions.map((decision, index) => `${values[index]} ${dssLabels[decision].toLowerCase()}`).join(', ')
const rangeOf = (bin: number) => `${scoreText(bin / scoreSteps)} đến ${scoreText((bin + 1) / scoreSteps)}`

export const DecisionLegend = () => (
  <ul className="decision-legend" aria-hidden="true">
    {dssDecisions.map((decision) => (
      <li key={decision} data-decision={decision}>
        {dssLabels[decision]}
      </li>
    ))}
  </ul>
)

/** Các đánh giá rơi vào khoảng điểm nào, mỗi cột chia màu theo kết quả. Rê chuột hoặc chạm để xem từng khoảng. */
export function ScoreHistogram({ bins }: { bins: number[][] }) {
  const [active, setActive] = useState<number | null>(null)
  const totals = bins.map(sum)
  const max = Math.max(1, ...totals)
  const shown = active ?? totals.indexOf(Math.max(...totals))
  return (
    <div className="score-histogram">
      <p aria-live="polite">
        {active === null && 'Nhiều nhất: '}điểm <strong>{rangeOf(shown)}</strong>
        <small>
          {totals[shown]} đánh giá: {describe(bins[shown])}
        </small>
      </p>
      <div aria-hidden="true" onPointerLeave={() => setActive(null)}>
        {bins.map((values, bin) => (
          <div
            key={rangeOf(bin)}
            data-active={bin === shown || undefined}
            onPointerEnter={() => setActive(bin)}
            onPointerDown={() => setActive(bin)}
          >
            {dssDecisions.map((decision, index) => (
              <i
                key={decision}
                data-decision={decision}
                hidden={!values[index]}
                style={{ height: `${(values[index] / max) * 100}%` }}
              />
            ))}
          </div>
        ))}
      </div>
      <p aria-hidden="true">
        {['0', '0,5', '1'].map((mark) => (
          <span key={mark}>{mark}</span>
        ))}
      </p>
      <ul className="sr-only" aria-label="Số đánh giá theo khoảng điểm">
        {bins.map((values, bin) => (
          <li key={rangeOf(bin)}>
            {rangeOf(bin)}: {describe(values)}
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Mỗi nhóm một thanh đầy, chia theo tỉ lệ kết quả để so các nhóm với nhau. */
export function DecisionRows({ label, groups }: { label: string; groups: { name: string; values: number[] }[] }) {
  return (
    <ul className="decision-rows" aria-label={label}>
      {groups.map(({ name, values }) => (
        <li key={name}>
          <span>{name}</span>
          <strong>{sum(values)}</strong>
          <div aria-hidden="true">
            {dssDecisions.map((decision, index) => (
              <i key={decision} data-decision={decision} hidden={!values[index]} style={{ flexGrow: values[index] }} />
            ))}
          </div>
          <small>{describe(values)}</small>
        </li>
      ))}
    </ul>
  )
}
