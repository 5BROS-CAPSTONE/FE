import type { CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { formatDay } from '@/features/requests/dates'
import { dayName } from '../flightClock'
import type { FlightItem } from '../operatorItems'
import type { flightAgenda, planAndActual } from '../operatorOverview'

interface AgendaProps {
  agenda: ReturnType<typeof flightAgenda>
  now: Date
  droneName: (id: string) => string
}

const toneOf = ({ log, group }: FlightItem) =>
  log.status === 'IN_FLIGHT' ? 'blue' : group === 'action' ? 'amber' : 'green'

/** Lịch 7 ngày tới: mỗi ngày một hàng, mỗi chuyến một thanh theo giờ trong ngày. */
export function FlightAgenda({ agenda: { from, to, days }, now, droneName }: AgendaProps) {
  const step = (to - from) % 4 ? 3 : 4
  const hours = Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, index) => from + index * step)
  return (
    <div className="flight-agenda" style={{ '--step': `${(step / (to - from)) * 100}%` } as CSSProperties}>
      <p aria-hidden="true">
        {hours.map((hour) => (
          <span
            key={hour}
            data-end={hour === to || undefined}
            style={{ left: `${((hour - from) / (to - from)) * 100}%` }}
          >
            {hour}:00
          </span>
        ))}
      </p>
      <ul aria-label="Lịch bay 7 ngày tới">
        {days.map(({ day, flights }, index) => (
          <li key={day} data-today={!index || undefined}>
            <strong>{dayName(day, now)}</strong>
            <div>
              {flights.map(({ item, left, width }) => (
                <Link key={item.key} to={item.step.to} title={`${item.title}: ${item.log.start}–${item.log.end}`}>
                  <i data-tone={toneOf(item)} style={{ left: `${left}%`, width: `${width}%` }} />
                  <span style={left + width > 55 ? { right: `${100 - left}%` } : { left: `${left + width}%` }}>
                    {item.log.start} · {droneName(item.log.droneId)}
                  </span>
                </Link>
              ))}
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Mỗi chuyến một thanh số phút bay thật; vạch đứng là số phút theo kế hoạch. */
export function PlanBars({ rows }: { rows: ReturnType<typeof planAndActual> }) {
  const longest = Math.max(1, ...rows.flatMap(({ planned, actual }) => [planned, actual]))
  return (
    <ul className="plan-bars" aria-label="Thời gian bay so với kế hoạch">
      {rows.map(({ item, planned, actual }) => (
        <li key={item.key}>
          <Link to={item.step.to}>
            <span>
              {item.title}
              <small>{formatDay(item.log.date)}</small>
            </span>
            <strong>{actual} phút</strong>
            <div aria-hidden="true">
              <i
                data-tone={item.log.status === 'ABORTED' ? 'amber' : 'green'}
                style={{ width: `${(actual / longest) * 100}%` }}
              />
              <b style={{ left: `${(planned / longest) * 100}%` }} />
            </div>
            <small>Kế hoạch {planned} phút</small>
          </Link>
        </li>
      ))}
    </ul>
  )
}
