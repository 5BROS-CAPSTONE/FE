import FieldMap, { type MapShape } from '@/features/requests/components/FieldMap'
import type { FlightPlan, MissionTicket, RequestsData } from '@/features/requests/types'
import { fieldPoints, pointPosition } from '../planning'

interface TakeoffMapProps {
  data: RequestsData
  ticket: MissionTicket
  plan: FlightPlan
  note: string
}

/** Ranh giới cánh đồng kèm điểm cất, hạ cánh tại ruộng. Không có bản vẽ hoặc bay từ trạm thì không hiện. */
export default function TakeoffMap({ data, ticket, plan, note }: TakeoffMapProps) {
  const field = data.fields.find((item) => item.id === ticket.terms.fieldId)
  const takeoff = plan.mode === 'ON_SITE' ? plan.takeoff : ''
  const pin = (place: string, label: string): MapShape[] =>
    fieldPoints[place] ? [{ id: label, label, polygon: [], pin: pointPosition(data, ticket, place) }] : []
  const pins =
    takeoff && takeoff === plan.landing
      ? pin(takeoff, 'Cất và hạ cánh')
      : [...pin(takeoff, 'Cất cánh'), ...pin(plan.landing, 'Hạ cánh')]
  if (!field?.polygon.length || !pins.length) return null
  return (
    <div>
      <FieldMap
        title={`Điểm cất, hạ cánh tại ${field.name}`}
        shapes={[{ id: field.id, label: field.name, polygon: field.polygon }, ...pins]}
      />
      <p className="mt-2 text-body-sm text-on-surface-variant">{note}</p>
    </div>
  )
}
