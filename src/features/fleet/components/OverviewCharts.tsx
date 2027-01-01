import { useState } from 'react'
import { Link } from 'react-router-dom'
import { formatDay } from '@/features/requests/dates'
import { flightStatusLabels } from '@/features/requests/labels'
import { currentSoh } from '../fleetRules'
import { fleetPaths } from '../paths'
import type { batteryStock, FleetFlight, flightWeek, SohDot } from '../technicianOverview'

type Tone = 'green' | 'amber' | 'blue' | 'red'

/** Chú thích màu của biểu đồ. */
export const ChartLegend = ({ items }: { items: readonly { tone: Tone; label: string }[] }) => (
  <ul className="stock-legend" aria-hidden="true">
    {items.map(({ tone, label }) => (
      <li key={label}>
        <i data-tone={tone} />
        {label}
      </li>
    ))}
  </ul>
)

/** Chừa mép để chấm ở rìa không bị cắt. */
const inset = (share: number) => 3 + share * 94

/** Mỗi chấm một nhóm pin: càng sang phải đo càng lâu, càng lên cao SoH càng lớn. Bấm chấm để xem pin. */
export function SohScatter({ dots }: { dots: SohDot[] }) {
  const [picked, setPicked] = useState(dots[0].key)
  const current = dots.find((dot) => dot.key === picked) ?? dots[0]
  const widest = Math.max(10, Math.ceil(Math.max(...dots.map((dot) => dot.days)) / 10) * 10)
  const low = Math.max(0, Math.floor(Math.min(...dots.map((dot) => dot.value - 5)) / 10) * 10)
  const middle = (100 + low) / 2
  return (
    <div className="soh-scatter">
      <ChartLegend
        items={[
          { tone: 'green', label: 'Còn hạn đo' },
          { tone: 'amber', label: 'Cần đo lại' },
        ]}
      />
      <div className="soh-scatter-plot">
        <div aria-hidden="true">
          {[100, middle, low].map((value) => (
            <span key={value}>{value}%</span>
          ))}
        </div>
        <div role="group" aria-label="SoH và số ngày từ lần đo gần nhất">
          {dots.map((dot) => (
            <button
              key={dot.key}
              type="button"
              data-tone={dot.expired ? 'amber' : 'green'}
              aria-pressed={dot === current}
              aria-label={`${dot.batteries.map(({ code }) => code).join(', ')}: SoH ${dot.value}%, đo ${dot.days} ngày trước${
                dot.expired ? ', cần đo lại' : ''
              }`}
              style={{
                left: `calc(${inset(dot.days / widest)}% + ${dot.shift * 22}px)`,
                top: `${inset((100 - dot.value) / (100 - low))}%`,
              }}
              onClick={() => setPicked(dot.key)}
              onPointerEnter={() => setPicked(dot.key)}
            >
              {dot.batteries.length > 1 && dot.batteries.length}
            </button>
          ))}
        </div>
        <p aria-hidden="true">
          <span>Mới đo hôm nay</span>
          <span>{widest} ngày trước</span>
        </p>
      </div>
      <div className="soh-scatter-pick" key={current.key}>
        <p>
          <strong>SoH {current.value}%</strong> đo ngày {formatDay(currentSoh(current.batteries[0]).date)}
          {current.expired && ', cần đo lại'}
        </p>
        <ul aria-label="Pin của chấm đang chọn">
          {current.batteries.map(({ code }) => (
            <li key={code}>
              <Link to={fleetPaths.battery(code)}>{code}</Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}

const stockParts = [
  { key: 'attached', tone: 'green', label: 'Đang gắn' },
  { key: 'spare', tone: 'blue', label: 'Chưa gán' },
  { key: 'missing', tone: 'amber', label: 'Còn thiếu' },
] as const

/** Mỗi dòng drone một thanh, mỗi ô một pin; ô cam là vị trí trên drone còn trống. */
export function BatteryStock({ rows }: { rows: ReturnType<typeof batteryStock> }) {
  return (
    <div className="stock">
      <ChartLegend items={stockParts} />
      <ul className="stock-rows" aria-label="Pin theo dòng drone">
        {rows.map((row) => (
          <li key={row.name}>
            <strong>{row.name}</strong>
            <div aria-hidden="true">
              {stockParts.map(({ key, tone }) => (
                <i key={key} data-tone={tone} hidden={!row[key]} style={{ flexGrow: row[key] }} />
              ))}
            </div>
            <small>
              {stockParts
                .filter(({ key }) => row[key])
                .map(({ key, label }) => `${row[key]} ${label.toLowerCase()}`)
                .join(', ')}
            </small>
          </li>
        ))}
      </ul>
    </div>
  )
}

const statusText = (status: FleetFlight['status']) => (flightStatusLabels[status] ?? status).toLowerCase()
const weekday = (day: string) => {
  const index = new Date(day).getUTCDay()
  return index ? `T${index + 1}` : 'CN'
}

/** Lịch 7 ngày tới, mỗi drone một hàng. Chuyến của drone chưa bay được thì tô cam. */
export function FlightWeek({ week, openable }: { week: ReturnType<typeof flightWeek>; openable: boolean }) {
  return (
    <div className="flight-week">
      <table aria-label="Lịch bay 7 ngày tới">
        <thead>
          <tr>
            <th scope="col">Drone</th>
            {week.days.map((day, index) => (
              <th key={day} scope="col" data-today={!index || undefined}>
                {index ? weekday(day) : 'Nay'}
                <small>{day.split('-').reverse().slice(0, 2).join('/')}</small>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {week.rows.map(({ drone, cells }) => (
            <tr key={drone.id}>
              <th scope="row">{openable ? <Link to={fleetPaths.drone(drone.id)}>{drone.name}</Link> : drone.name}</th>
              {cells.map((flights, index) => (
                <td key={week.days[index]} data-today={!index || undefined}>
                  {flights.map((flight) => (
                    <span
                      key={flight.key}
                      data-tone={
                        flight.status === 'IN_FLIGHT' ? 'blue' : drone.status === 'unavailable' ? 'amber' : 'green'
                      }
                      title={`${flight.code}, lần ${flight.number}: ${flight.start}–${flight.end}, ${statusText(flight.status)}`}
                    >
                      {flight.start}
                    </span>
                  ))}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
