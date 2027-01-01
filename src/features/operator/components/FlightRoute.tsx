import type { CSSProperties } from 'react'
import Icon from '@/components/ui/Icon'
import { formatDay, formatMoment } from '@/features/requests/dates'
import type { FlightLog } from '@/features/requests/types'
import { flightStages } from '../operatorItems'

/** Vị trí năm mốc trên đường bay, theo % của khung: đậu, lên cao, bay, rồi về mặt đất. */
const points = [
  [10, 82],
  [30, 46],
  [50, 16],
  [70, 82],
  [90, 82],
] as const
const icons = ['fact_check', 'flight_takeoff', 'flight', 'edit_note', 'send']

const curve = ([x1, y1]: readonly [number, number], [x2, y2]: readonly [number, number]) => {
  const middle = (x1 + x2) / 2
  return `M${x1} ${y1}C${middle} ${y1} ${middle} ${y2} ${x2} ${y2}`
}

/** Trong ngày bay chỉ cần ghi giờ, khác ngày mới ghi thêm ngày. */
const shortTime = (moment: string, date: string) => {
  const [day, clock] = formatMoment(moment).split(' ')
  return day === formatDay(date) ? clock : `${day.slice(0, 5)} ${clock}`
}

/** Tiến độ chuyến bay vẽ thành một đường bay; biểu tượng drone trượt tới mốc đang đứng. */
export default function FlightRoute({ log, stage }: { log: FlightLog; stage: number }) {
  const at = Math.min(stage, points.length - 1)
  const times = [log.checks?.[0]?.at, log.takeoffAt, undefined, log.landed?.at ?? log.safeAt, log.handover?.at]
  return (
    <div className="flight-route">
      <div aria-hidden="true">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none">
          {points.slice(1).map((point, index) => (
            <path key={index} d={curve(points[index], point)} data-done={index < stage || undefined} />
          ))}
        </svg>
        {points.map(([x, y], index) => (
          <i key={index} data-done={index < stage || undefined} style={{ left: `${x}%`, top: `${y}%` }} />
        ))}
        <span
          data-flying={stage === 2 || undefined}
          style={{ '--x': `${points[at][0]}%`, '--y': `${points[at][1]}%` } as CSSProperties}
        >
          <Icon name={stage < points.length ? icons[stage] : 'check'} size={22} />
        </span>
      </div>
      <ol aria-label="Các bước thực hiện chuyến bay">
        {flightStages.map((label, index) => {
          const state = index < stage ? 'done' : index === stage ? 'current' : 'next'
          const time = index < stage && times[index]
          return (
            <li key={label} data-state={state} aria-current={state === 'current' ? 'step' : undefined}>
              {label}
              {time && <small>{shortTime(time, log.date)}</small>}
            </li>
          )
        })}
      </ol>
    </div>
  )
}
