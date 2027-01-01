import type { FlightLog } from '@/features/requests/types'
import { flightClock } from '../flightClock'
import { useNow } from '../useNow'

/** Tách riêng vì đồng hồ chạy từng giây, không kéo phần xung quanh vẽ lại theo. */
export default function FlightClock({ log }: { log: FlightLog }) {
  const clock = flightClock(log, useNow(log.status === 'IN_FLIGHT' && !log.safeAt ? 1000 : 15_000))
  if (!clock) return null
  return (
    <p className="flight-clock">
      {clock.label}
      <strong>{clock.value}</strong>
    </p>
  )
}
