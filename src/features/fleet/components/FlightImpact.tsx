import Notice from '@/components/ui/Notice'
import type { ScheduledLog } from '@/features/manager/planning'
import { flightText } from '../flightImpact'
import { useFleetWork } from '../useFleetWork'

interface FlightImpactProps {
  flights: ScheduledLog[]
  /** Drone không dùng được nữa nên được trả lại, Manager phải chọn drone khác. */
  release?: boolean
  /** Không có nhiệm vụ nào thì vẫn nói rõ, dùng ở bước xác nhận. */
  showEmpty?: boolean
}

/** Báo trước nhiệm vụ nào đang giữ chỗ drone và sẽ bị ảnh hưởng. */
export default function FlightImpact({ flights, release, showEmpty }: FlightImpactProps) {
  const { getDrone } = useFleetWork()
  if (!flights.length)
    return showEmpty ? (
      <div>
        <h3 className="mb-1 font-semibold">Đánh giá bị ảnh hưởng (0)</h3>
        <p className="text-body-sm text-on-surface-variant">Không có nhiệm vụ nào đang giữ chỗ drone.</p>
      </div>
    ) : null
  return (
    <Notice tone="warning" className="">
      <strong className="font-semibold">Đánh giá bị ảnh hưởng ({flights.length})</strong>
      <ul className="my-2 space-y-2">
        {flights.map((flight) => (
          <li key={`${flight.ticket.code}-${flight.log.number}`}>
            {flightText(flight)} – {getDrone(flight.log.droneId)?.name ?? flight.log.droneId}
            <small className="block text-body-sm">Đánh giá hết hiệu lực{release && ' · Giải phóng drone'}</small>
          </li>
        ))}
      </ul>
      {release
        ? 'Mission Manager sẽ nhận thông báo để chọn drone khác cho nhiệm vụ.'
        : 'Mission Manager phụ trách sẽ nhận thông báo để đánh giá lại.'}
    </Notice>
  )
}
