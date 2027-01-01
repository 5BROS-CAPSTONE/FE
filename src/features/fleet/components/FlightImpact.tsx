import { useEffect, useState } from 'react'
import Loading from '@/components/ui/Loading'
import { apiRequest, errorMessage } from '@/auth/api'
import { useAuth } from '@/auth/authContext'
import { formatMoment } from '@/features/requests/dates'
import Notice from '@/components/ui/Notice'
import type { ScheduledLog } from '@/features/manager/planning'
import { flightText } from '../flightImpact'
import { useFleetWork } from '../useFleetWork'

interface FlightImpactProps {
  target?: string
  flights: ScheduledLog[]
  /** Drone không dùng được nữa nên được trả lại, Manager phải chọn drone khác. */
  release?: boolean
  /** Không có nhiệm vụ nào thì vẫn nói rõ, dùng ở bước xác nhận. */
  showEmpty?: boolean
}

/** Báo trước nhiệm vụ nào đang giữ chỗ drone và sẽ bị ảnh hưởng. */
export default function FlightImpact({ flights, release, showEmpty, target }: FlightImpactProps) {
  const { getDrone, remote } = useFleetWork()
  if (remote && target) return <ServerImpact key={target} target={target} />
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

interface AssessmentImpact {
  assessmentId: string
  flight: { code: string; attemptNo: number; plannedStart: string; droneName: string }
}
function ServerImpact({ target }: { target: string }) {
  const { session } = useAuth()
  const token = session?.accessToken
  const [rows, setRows] = useState<AssessmentImpact[]>()
  const [problem, setProblem] = useState('')
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    void apiRequest<AssessmentImpact[]>(target + '/assessment-impact', token, { signal }).then(
      (result) => {
        if (!signal.aborted) setRows(result)
      },
      (failure) => {
        if (!signal.aborted) setProblem(errorMessage(failure))
      },
    )
    return () => controller.abort()
  }, [target, token])
  if (problem) return <Notice tone="warning">Chưa kiểm tra được ảnh hưởng tới kế hoạch. {problem}</Notice>
  if (!rows) return <Loading variant="inline">Đang kiểm tra các đánh giá liên quan</Loading>
  if (!rows.length) return <p>Chưa có đánh giá nào bị ảnh hưởng.</p>
  return (
    <Notice tone="warning">
      <strong>{rows.length} đánh giá cần xem lại</strong>
      <ul>
        {rows.map(({ flight, assessmentId }) => (
          <li key={assessmentId}>
            {flight.code} · Lần {flight.attemptNo} · {flight.droneName} · {formatMoment(flight.plannedStart)}
          </li>
        ))}
      </ul>
    </Notice>
  )
}
