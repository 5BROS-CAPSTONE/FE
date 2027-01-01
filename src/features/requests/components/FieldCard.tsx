import { lazy, Suspense, useMemo } from 'react'
import Loading from '@/components/ui/Loading'
import { Link, useNavigate } from 'react-router-dom'
import FieldShape from '@/components/brand/FieldShape'
import { Badge } from '@/components/ui/Badge'
import Button from '@/components/ui/Button'
import Icon from '@/components/ui/Icon'
import { requestPaths } from '../paths'
import type { ticketItems } from '../ticketItems'
import type { FieldRecord } from '../types'
import type { MapShape } from './FieldMap'
import { TicketBadge } from './TicketParts'

const LiveMap = lazy(() => import('./LiveFieldMap'))

interface FieldCardProps {
  field: FieldRecord
  /** Phiếu đang mở của cánh đồng này. */
  tickets: ReturnType<typeof ticketItems>
  layer: 'satellite' | 'street'
}

export default function FieldCard({ field, tickets, layer }: FieldCardProps) {
  const navigate = useNavigate()
  const { id, name, polygon, pin, active } = field
  const shapes = useMemo(
    (): MapShape[] => [{ id, label: name, polygon, pin, tone: active ? 'current' : 'inactive' }],
    [id, name, polygon, pin, active],
  )
  const start = polygon[0] ?? pin
  const waiting = tickets.filter((item) => item.step.needsYou).length
  return (
    <li className="field-card" data-inactive={!active}>
      <div className="field-card-map">
        {start ? (
          <Suspense fallback={<Loading>Đang mở bản đồ</Loading>}>
            <LiveMap card title={`Bản đồ ${name}`} shapes={shapes} selectedId={id} center={start} layer={layer} />
          </Suspense>
        ) : (
          <FieldShape polygon={[]} />
        )}
      </div>
      <div className="field-card-body">
        <div className="flex items-start justify-between gap-3">
          <h2>{name}</h2>
          <span className="shrink-0 font-semibold">{field.areaHa.toFixed(1)} ha</span>
        </div>
        <p>{field.address}</p>
        {(!active || polygon.length < 3) && (
          <div className="mt-3 flex flex-wrap gap-2">
            {!active && <Badge>Ngưng sử dụng</Badge>}
            {polygon.length < 3 && <Badge>Chưa có ranh giới</Badge>}
          </div>
        )}
        {tickets.length > 0 && (
          <details className="field-card-tickets">
            <summary>
              {tickets.length} phiếu đang mở
              {waiting > 0 && <Badge tone="warning">{waiting} việc cần làm</Badge>}
              <Icon name="expand_more" size={20} />
            </summary>
            <ul className="divide-y divide-outline-variant">
              {tickets.map((item) => (
                <li key={item.code}>
                  <Link to={item.step.to} className="flex min-h-12 items-center gap-3 py-2 text-sm hover:underline">
                    <span className="min-w-0 flex-1">{item.title}</span>
                    <TicketBadge status={item.status} step={item.step} />
                  </Link>
                </li>
              ))}
            </ul>
          </details>
        )}
        {active && (
          <div className="field-card-actions">
            <Button
              icon="add"
              aria-label={`Tạo nhiệm vụ cho ${name}`}
              onClick={() => navigate(requestPaths.newMissionTicket(id))}
            >
              Tạo nhiệm vụ
            </Button>
            <button
              type="button"
              aria-label={`Sửa ${name}`}
              onClick={() => navigate(requestPaths.newFieldTicket('EDIT_FIELD', id))}
            >
              Sửa
            </button>
            <button
              type="button"
              aria-label={`Ngưng ${name}`}
              onClick={() => navigate(requestPaths.newFieldTicket('DEACTIVATE_FIELD', id))}
            >
              Ngưng
            </button>
          </div>
        )}
      </div>
    </li>
  )
}
