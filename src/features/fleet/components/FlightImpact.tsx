import Notice from '@/components/ui/Notice'
import type { ScheduledLog } from '@/features/manager/planning'
import { flightText } from '../flightImpact'

/** Báo trước chuyến bay nào bị ảnh hưởng; không có chuyến nào thì không hiện. */
export default function FlightImpact({ flights, release }: { flights: ScheduledLog[]; release?: boolean }) {
  if (!flights.length) return null
  return (
    <Notice tone="warning" className="">
      <strong className="font-semibold">{flights.length} chuyến bay bị ảnh hưởng</strong>
      <ul className="my-1 list-inside list-disc">
        {flights.map((flight) => (
          <li key={`${flight.ticket.code}-${flight.log.number}`}>{flightText(flight)}</li>
        ))}
      </ul>
      {release
        ? 'Đánh giá của các chuyến này hết hiệu lực và drone được trả lại. Manager sẽ nhận thông báo để chọn drone khác.'
        : 'Đánh giá của các chuyến này hết hiệu lực. Manager sẽ nhận thông báo để xem lại kế hoạch.'}
    </Notice>
  )
}
