import { useState } from 'react'
import { Link } from 'react-router-dom'
import { hourStep, weekdays } from './adminActivity'

type Tone = 'green' | 'amber' | 'blue' | 'gray'

interface DonutProps {
  label: string
  unit: string
  parts: { label: string; tone: Tone; count: number; to: string }[]
}

/** Vòng tròn chia phần, tổng ở giữa, tên và số từng phần ghi bên cạnh. */
export function Donut({ label, unit, parts }: DonutProps) {
  const total = parts.reduce((sum, part) => sum + part.count, 0)
  const shown = parts.filter((part) => part.count)
  const gap = shown.length > 1 ? 1.2 : 0
  return (
    <div className="donut">
      <div className="donut-ring" aria-hidden="true">
        <svg viewBox="0 0 42 42">
          <circle cx="21" cy="21" r="15.915" />
          {shown.map((part) => {
            const before = shown.slice(0, shown.indexOf(part)).reduce((sum, item) => sum + item.count, 0)
            const size = (part.count / total) * 100
            return (
              <circle
                key={part.label}
                cx="21"
                cy="21"
                r="15.915"
                data-stroke={part.tone}
                strokeDasharray={`${Math.max(0.5, size - gap)} 100`}
                strokeDashoffset={-(before / total) * 100}
              />
            )
          })}
        </svg>
        <p>
          <strong>{total}</strong>
          {unit}
        </p>
      </div>
      <ul className="split-list" aria-label={label}>
        {parts.map((part) => (
          <li key={part.label}>
            <i data-tone={part.tone} aria-hidden="true" />
            <Link to={part.to}>{part.label}</Link>
            <strong>{part.count}</strong>
            <small>{total ? `${Math.round((part.count / total) * 100)}%` : '–'}</small>
          </li>
        ))}
      </ul>
    </div>
  )
}

const hours = (column: number) => `${column * hourStep}–${(column + 1) * hourStep} giờ`

/** Bảng ô màu: thứ trong tuần và giờ nào có nhiều hoạt động. Màu càng đậm càng nhiều. */
export function BusyHeatmap({ grid }: { grid: number[][] }) {
  const [active, setActive] = useState<[number, number] | null>(null)
  const max = Math.max(1, ...grid.flat())
  const peak = grid.flatMap((row, day) => row.map((value, column) => ({ value, day, column })))
  const busiest = peak.reduce((best, cell) => (cell.value > best.value ? cell : best))
  const shown = active ? { value: grid[active[0]][active[1]], day: active[0], column: active[1] } : busiest
  return (
    <div className="heatmap">
      <p aria-live="polite">
        {active ? '' : 'Nhiều nhất: '}
        <strong>
          {weekdays[shown.day]}, {hours(shown.column)}
        </strong>{' '}
        có {shown.value} hoạt động
      </p>
      <div className="heatmap-grid" aria-hidden="true" onPointerLeave={() => setActive(null)}>
        {grid.map((row, day) => (
          <div key={weekdays[day]}>
            <span>{day === 6 ? 'CN' : `T${day + 2}`}</span>
            {row.map((value, column) => (
              <i
                key={hours(column)}
                // 0 là không có gì, 1 đến 4 là mức đậm.
                data-level={value && Math.ceil((value / max) * 4)}
                data-active={(active?.[0] === day && active[1] === column) || undefined}
                onPointerEnter={() => setActive([day, column])}
                onPointerDown={() => setActive([day, column])}
              />
            ))}
          </div>
        ))}
        <div>
          <span />
          {grid[0].map((_, column) => (
            <small key={hours(column)}>{column % 2 ? '' : `${column * hourStep}h`}</small>
          ))}
        </div>
      </div>
      <p className="heatmap-legend" aria-hidden="true">
        Ít
        {[0, 1, 2, 3, 4].map((level) => (
          <i key={level} data-level={level} />
        ))}
        Nhiều
      </p>
      {/* Bọc ngoài vì bảng không chịu thu nhỏ, để trần thì làm rộng cả trang trên điện thoại. */}
      <div className="sr-only">
        <table>
          <caption>Số hoạt động theo thứ và giờ</caption>
          <thead>
            <tr>
              <th scope="col">Thứ</th>
              {grid[0].map((_, column) => (
                <th key={hours(column)} scope="col">
                  {hours(column)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {grid.map((row, day) => (
              <tr key={weekdays[day]}>
                <th scope="row">{weekdays[day]}</th>
                {row.map((value, column) => (
                  <td key={hours(column)}>{value}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

/** Chấm trên đường kẻ, để so các nhóm việc với nhau. */
export function DotPlot({ label, items }: { label: string; items: { label: string; value: number }[] }) {
  const widest = Math.max(1, ...items.map((item) => item.value))
  return (
    <ul className="dot-plot" aria-label={label}>
      {items.map((item) => (
        <li key={item.label}>
          <span>{item.label}</span>
          <span aria-hidden="true">
            <i style={{ width: `${(item.value / widest) * 100}%` }} />
          </span>
          <strong>{item.value}</strong>
        </li>
      ))}
    </ul>
  )
}

const point = (angle: number) => `${50 - 40 * Math.cos(angle)} ${48 - 40 * Math.sin(angle)}`

/** Đồng hồ nửa vòng, mỗi nấc là một mục đã xong. */
export function Gauge({ label, done, total }: { label: string; done: number; total: number }) {
  const step = Math.PI / total
  return (
    <div
      className="gauge"
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={done}
    >
      <svg viewBox="0 0 100 54" aria-hidden="true">
        {Array.from({ length: total }, (_, index) => (
          <path
            key={index}
            data-done={index < done || undefined}
            d={`M${point(index * step + 0.04)}A40 40 0 0 1 ${point((index + 1) * step - 0.04)}`}
          />
        ))}
      </svg>
      <p>
        <strong>
          {done}/{total}
        </strong>
        mục đã xong
      </p>
    </div>
  )
}

/** Đường nhỏ cho thời gian phản hồi của các lần cập nhật gần đây. */
export function Sparkline({ label, values }: { label: string; values: number[] }) {
  if (values.length < 2) return <p className="sparkline-wait">Đường biểu diễn hiện sau lần cập nhật kế tiếp.</p>
  const max = Math.max(1, ...values)
  const points = values.map((value, index) => `${(index / (values.length - 1)) * 100},${30 - (value / max) * 26}`)
  return (
    <svg className="sparkline" viewBox="0 0 100 32" preserveAspectRatio="none" role="img" aria-label={label}>
      <polygon points={`0,32 ${points.join(' ')} 100,32`} />
      <polyline points={points.join(' ')} />
    </svg>
  )
}
