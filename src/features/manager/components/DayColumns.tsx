import { useState, type CSSProperties, type KeyboardEvent } from 'react'
import { axisTicks, type DayCount } from '../overview'

interface DayColumnsProps {
  /** Tên biểu đồ cho trình đọc màn hình. */
  label: string
  days: (DayCount & { name?: string })[]
  series: Series[]
  /** Chồng hai loại lên nhau khi cộng lại thành một tổng có nghĩa. */
  stacked?: boolean
  /** Vẽ thành đường, cho số lượng còn lại ở cuối mỗi ngày. Chỉ dùng với một loại số liệu. */
  line?: boolean
  /** Nằm ở cột hẹp nên ghi ít ngày hơn. */
  narrow?: boolean
  /** Mỗi cột là một tuần, `day` là ngày cuối tuần và `name` là khoảng ngày. */
  weekly?: boolean
  today: string
}

interface Series {
  name: string
  tone: 'green' | 'amber' | 'blue' | 'red'
}

const weekday = (day: string) =>
  new Date(`${day}T00:00:00+07:00`).toLocaleDateString('vi-VN', { weekday: 'long', timeZone: 'Asia/Ho_Chi_Minh' })
const shortDay = (day: string) => day.split('-').reverse().slice(0, 2).join('/')

/** Cột theo ngày với hai loại số liệu. Rê chuột, chạm hoặc bấm mũi tên trái phải để xem từng ngày. */
export default function DayColumns({
  label,
  days,
  series,
  stacked,
  line,
  narrow = line,
  weekly,
  today,
}: DayColumnsProps) {
  const [active, setActive] = useState<number | null>(null)
  const top = Math.max(
    ...days.map(({ values }) => (stacked ? values.reduce((sum, value) => sum + value, 0) : Math.max(...values))),
  )
  const ticks = axisTicks(top)
  const max = ticks.at(-1)!
  const every = Math.ceil(days.length / (narrow ? 4 : 7))
  const picked = active === null ? undefined : days[active]
  const points = days.map(({ values }, index) => ({
    x: ((index + 0.5) / days.length) * 100,
    y: 100 - (values[0] / max) * 100,
  }))
  const path = points.map(({ x, y }, index) => `${index ? 'L' : 'M'}${x} ${y}`).join('')
  const marked = points[active ?? points.length - 1]
  const nameOf = (day: string) => (day === today ? 'Hôm nay' : weekday(day))

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') return setActive(null)
    const move = { ArrowLeft: -1, ArrowRight: 1 }[event.key]
    if (!move) return
    event.preventDefault()
    setActive((value) => Math.min(days.length - 1, Math.max(0, (value ?? days.length - 1) + move)))
  }

  return (
    <div className="day-chart">
      {!line && (
        <ul className="day-chart-legend">
          {series.map(({ name, tone }, index) => (
            <li key={name}>
              <i data-tone={tone} aria-hidden="true" />
              {name}
              <strong>{days.reduce((sum, { values }) => sum + values[index], 0)}</strong>
            </li>
          ))}
        </ul>
      )}
      <div
        className="day-chart-plot"
        role="group"
        aria-label={`${label}. Bấm mũi tên trái, phải để xem từng ${weekly ? 'tuần' : 'ngày'}.`}
        tabIndex={0}
        onKeyDown={onKeyDown}
        onBlur={() => setActive(null)}
        onPointerLeave={() => setActive(null)}
      >
        <div className="day-chart-axis" aria-hidden="true">
          {ticks.map((tick) => (
            <span key={tick} style={{ bottom: `${(tick / max) * 100}%` }}>
              {tick}
            </span>
          ))}
        </div>
        <div className="day-chart-area" aria-hidden="true">
          {line && (
            <>
              <svg viewBox="0 0 100 100" preserveAspectRatio="none">
                <path className="day-chart-fill" d={`${path}L${points.at(-1)!.x} 100L${points[0].x} 100Z`} />
                <path className="day-chart-line" d={path} />
              </svg>
              <b style={{ left: `${marked.x}%`, top: `${marked.y}%` }} />
            </>
          )}
          {days.map(({ day, values }, index) => (
            <div
              key={day}
              className="day-chart-day"
              data-active={active === index}
              data-today={day === today}
              onPointerEnter={() => setActive(index)}
              onPointerDown={() => setActive(index)}
            >
              {!line && (
                <div className="day-chart-bars" data-stacked={!!stacked}>
                  {series.map(({ name, tone }, order) => (
                    <i
                      key={name}
                      data-tone={tone}
                      data-empty={!values[order]}
                      style={{ height: `${(values[order] / max) * 100}%` }}
                    />
                  ))}
                </div>
              )}
              {(days.length - 1 - index) % every === 0 && (
                <span>{day === today ? (weekly ? 'Tuần này' : 'Nay') : shortDay(day)}</span>
              )}
            </div>
          ))}
        </div>
        {picked && (
          <div
            className="day-chart-tip"
            role="status"
            data-side={active! >= days.length / 2 ? 'left' : 'right'}
            style={{ '--at': (active! + 0.5) / days.length } as CSSProperties}
          >
            <span>{picked.name ?? `${nameOf(picked.day)}, ${shortDay(picked.day)}`}</span>
            {series.map(({ name, tone }, index) => (
              <span key={name}>
                <i data-tone={tone} aria-hidden="true" />
                <strong>{picked.values[index]}</strong> {name.toLowerCase()}
              </span>
            ))}
          </div>
        )}
      </div>
      {/* Bọc ngoài vì bảng không chịu thu nhỏ, để trần thì làm rộng cả trang trên điện thoại. */}
      <div className="sr-only">
        <table>
          <caption>{label}</caption>
          <thead>
            <tr>
              <th scope="col">{weekly ? 'Tuần' : 'Ngày'}</th>
              {series.map(({ name }) => (
                <th key={name} scope="col">
                  {name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {days.map(({ day, name, values }) => (
              <tr key={day}>
                <th scope="row">{name ?? shortDay(day)}</th>
                {values.map((value, index) => (
                  <td key={series[index].name}>{value}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
