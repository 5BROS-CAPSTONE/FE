import { useNavigate } from 'react-router-dom'
import { Badge } from '@/components/ui/Badge'
import Button from '@/components/ui/Button'
import Icon from '@/components/ui/Icon'
import { requestPaths } from '../paths'
import type { FieldRecord } from '../types'
import FieldPhoto from './FieldPhoto'

interface FieldCardProps {
  field: FieldRecord
  /** Số phiếu của cánh đồng đang chờ khách làm. */
  waiting: number
  onOpen: () => void
}

export default function FieldCard({ field, waiting, onOpen }: FieldCardProps) {
  const navigate = useNavigate()
  return (
    <li className="field-card" data-inactive={!field.active}>
      <button type="button" className="field-card-photo" aria-label={`Xem bản đồ ${field.name}`} onClick={onOpen}>
        <FieldPhoto field={field} />
        <span className="field-card-hint">
          <Icon name="map" size={18} />
          Xem bản đồ
        </span>
      </button>
      <div className="field-card-body">
        <div className="flex items-start justify-between gap-3">
          <h2>{field.name}</h2>
          <span className="shrink-0 font-semibold">{field.areaHa.toFixed(1)} ha</span>
        </div>
        <p>{field.address}</p>
        {(!field.active || waiting > 0 || field.polygon.length < 3) && (
          <div className="mt-3 flex flex-wrap gap-2">
            {!field.active && <Badge>Ngưng sử dụng</Badge>}
            {field.active && waiting > 0 && <Badge tone="warning">{waiting} việc cần làm</Badge>}
            {field.polygon.length < 3 && <Badge>Chưa có ranh giới</Badge>}
          </div>
        )}
        {field.active && (
          <div className="field-card-actions">
            <Button
              icon="add"
              aria-label={`Tạo nhiệm vụ cho ${field.name}`}
              onClick={() => navigate(requestPaths.newMissionTicket(field.id))}
            >
              Tạo nhiệm vụ
            </Button>
            <button
              type="button"
              aria-label={`Sửa ${field.name}`}
              onClick={() => navigate(requestPaths.newFieldTicket('EDIT_FIELD', field.id))}
            >
              Sửa
            </button>
            <button
              type="button"
              aria-label={`Ngưng ${field.name}`}
              onClick={() => navigate(requestPaths.newFieldTicket('DEACTIVATE_FIELD', field.id))}
            >
              Ngưng
            </button>
          </div>
        )}
      </div>
    </li>
  )
}
