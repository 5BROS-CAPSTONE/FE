import { useNavigate } from 'react-router-dom'
import { useAuth } from '@/auth/authContext'
import { Badge } from '@/components/ui/Badge'
import Button from '@/components/ui/Button'
import { measurePolygon } from '@/features/operations/geometry'
import TicketRow from '@/features/requests/components/TicketRow'
import { formatMoment } from '@/features/requests/dates'
import { useRequests } from '@/features/requests/requestsContext'
import type { FieldRecord } from '@/features/requests/types'
import { staffWeatherPath } from '@/features/weather/paths'
import { customerContact, hectares } from '../common'
import { flyingOver } from '../fieldRules'
import { staffPaths } from '../paths'
import type { StaffItem } from '../staffItems'

interface FieldDetailProps {
  field: FieldRecord
  /** Phiếu đang mở của cánh đồng này. */
  tickets: StaffItem[]
  onStop: () => void
}

/** Mọi thứ về cánh đồng đang chọn: thông tin, việc làm được và phiếu đang mở. */
export default function FieldDetail({ field, tickets, onStop }: FieldDetailProps) {
  const { data, remote } = useRequests()
  const { can } = useAuth()
  const navigate = useNavigate()
  const drawn = field.polygon.length >= 3
  const flying = flyingOver(data, field.id)
  const facts = [
    ['Diện tích', hectares(field.areaHa)],
    ['Chu vi', drawn ? `${Math.round(measurePolygon(field.polygon).perimeter).toLocaleString('vi-VN')} m` : '—'],
    [
      'Ranh giới',
      drawn
        ? `${field.source === 'KML' ? 'Đã lưu' : 'Vẽ trên bản đồ'}, ${field.polygon.length} điểm`
        : 'Chưa có, chỉ có điểm ghim',
    ],
  ]
  return (
    <section className="field-detail" aria-label={field.name}>
      <header>
        <div className="min-w-0">
          <h2>
            {field.name}
            <Badge tone={field.active ? 'success' : 'muted'}>{field.active ? 'Đang sử dụng' : 'Đã ngưng'}</Badge>
            {flying && <Badge tone="warning">Đang bay {flying.code}</Badge>}
          </h2>
          <p>
            {customerContact(data, field.customerId)}
            {!remote && ` · ${field.id}`}
          </p>
          <p>{field.address || 'Chưa có địa chỉ'}</p>
        </div>
        <div className="field-detail-actions">
          {field.active && can('weather:read') && (
            <Button
              variant="outline"
              icon="partly_cloudy_day"
              onClick={() => navigate(`${staffWeatherPath}?canhDong=${encodeURIComponent(field.id)}`)}
            >
              Thời tiết
            </Button>
          )}
          {field.active && can('area:update') && (
            <>
              <Button
                variant="outline"
                icon="edit"
                aria-label={`Sửa ${field.name}`}
                onClick={() => navigate(staffPaths.editField(field.id))}
              >
                Sửa
              </Button>
              <Button variant="danger-outline" icon="block" aria-label={`Ngưng ${field.name}`} onClick={onStop}>
                Ngưng
              </Button>
            </>
          )}
        </div>
      </header>
      <dl>
        {facts.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {field.description && <p className="field-detail-note">{field.description}</p>}
      <h3>
        Phiếu đang mở <span>{tickets.length}</span>
      </h3>
      {tickets.length ? (
        <div className="ticket-rows">
          {tickets.map((item) => (
            <TicketRow key={item.code} item={item} compact hint={item.step.title} />
          ))}
        </div>
      ) : (
        <p className="field-detail-empty">Cánh đồng này không có phiếu nào đang mở.</p>
      )}
      {!!field.changes?.length && (
        <>
          <h3>Lịch sử thay đổi</h3>
          <ul className="field-detail-changes">
            {field.changes.map((change, index) => (
              <li key={index}>
                {change.text}
                <small>
                  {change.actor} · {formatMoment(change.at)}
                </small>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}
