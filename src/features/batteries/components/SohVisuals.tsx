import { useTween } from '@/hooks/useMotion'
import { formatDay } from '@/features/requests/dates'
import type { SohReading } from '@/types'

/** Vòng SoH hiện hành; đang nhập số mới thì vòng chạy theo số đó. */
export function SohRing({ value, expired }: { value: number; expired: boolean }) {
  const shown = useTween(value)
  return (
    <div className="soh-ring" data-expired={expired || undefined}>
      <svg viewBox="0 0 42 42" aria-hidden="true">
        <circle cx="21" cy="21" r="18" />
        <circle cx="21" cy="21" r="18" pathLength="100" strokeDasharray={`${shown} 100`} />
      </svg>
      <p>
        <strong>{Math.round(shown * 10) / 10}%</strong>
        SoH
      </p>
    </div>
  )
}

/** SoH qua từng lần đo, cũ bên trái, mới bên phải. Cần ít nhất hai bản đo. */
export function SohTrend({ readings }: { readings: SohReading[] }) {
  const points = readings.toReversed()
  const times = points.map(({ date }) => Date.parse(date))
  const [start, end] = [Math.min(...times), Math.max(...times)]
  const low = Math.max(0, Math.floor(Math.min(...points.map(({ value }) => value)) / 10) * 10 - 10)
  const placed = points.map((reading, index) => ({
    ...reading,
    // Các bản đo cùng một ngày thì chia đều cho khỏi chồng lên nhau.
    x: end > start ? ((times[index] - start) / (end - start)) * 100 : (index / (points.length - 1)) * 100,
    y: ((100 - reading.value) / (100 - low)) * 100,
  }))
  const line = placed.map(({ x, y }) => `${x},${y}`).join(' ')
  return (
    <figure className="soh-trend" aria-label="SoH theo thời gian">
      <div aria-hidden="true">
        <span>100%</span>
        <span>{low}%</span>
      </div>
      <div>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <polygon points={`0,100 ${line} 100,100`} />
          <polyline points={line} pathLength="1" />
        </svg>
        {placed.map(({ x, y, value, date }, index) => (
          <i
            key={index}
            style={{ left: `${x}%`, top: `${y}%` }}
            title={`${formatDay(date)}: ${value}%`}
            data-last={index === placed.length - 1 || undefined}
          />
        ))}
      </div>
      <figcaption>
        <span>{formatDay(points[0].date)}</span>
        <span>{formatDay(points[points.length - 1].date)}</span>
      </figcaption>
    </figure>
  )
}
