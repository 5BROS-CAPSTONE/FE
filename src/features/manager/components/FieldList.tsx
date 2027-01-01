import { useEffect, useRef } from 'react'
import FieldShape from '@/components/brand/FieldShape'
import { Badge } from '@/components/ui/Badge'
import type { FieldRecord } from '@/features/requests/types'
import { hectares } from '../common'

export interface FieldListItem {
  field: FieldRecord
  customer: string
  /** Phiếu đang mở, và trong đó bao nhiêu phiếu đang chờ người xem. */
  tickets: number
  waiting: number
  flying: boolean
}

interface FieldListProps {
  items: FieldListItem[]
  selectedId: string
  onSelect: (id: string) => void
}

/** Danh sách để chọn cánh đồng. Chỉ ghi nhãn khi có điều khác thường, để mắt không phải lọc. */
export default function FieldList({ items, selectedId, onSelect }: FieldListProps) {
  const list = useRef<HTMLUListElement>(null)
  // Chọn từ bản đồ thì cuộn danh sách tới đúng dòng, không làm trang nhảy theo.
  useEffect(() => {
    const box = list.current!
    const row = box.querySelector<HTMLElement>('[aria-current="true"]')?.parentElement
    if (!row) return
    if (row.offsetTop < box.scrollTop) box.scrollTop = row.offsetTop
    else if (row.offsetTop + row.offsetHeight > box.scrollTop + box.clientHeight)
      box.scrollTop = row.offsetTop + row.offsetHeight - box.clientHeight
  }, [selectedId])
  return (
    <ul ref={list} className="field-list" aria-label="Danh sách cánh đồng">
      {items.map(({ field, customer, tickets, waiting, flying }) => (
        <li key={field.id}>
          <button
            type="button"
            aria-current={field.id === selectedId}
            data-inactive={!field.active}
            onClick={() => onSelect(field.id)}
          >
            <span className="field-list-shape">
              <FieldShape polygon={field.polygon} />
            </span>
            <span className="field-list-main">
              <strong>{field.name}</strong>
              <small>{customer}</small>
              <span className="field-list-notes">
                {flying && <Badge tone="success">Đang bay</Badge>}
                {!field.active && <Badge>Đã ngưng</Badge>}
                {field.polygon.length < 3 && <Badge tone="warning">Chưa có ranh giới</Badge>}
                {tickets > 0 && (
                  <small>
                    {tickets} phiếu{waiting > 0 && `, ${waiting} chờ bạn`}
                  </small>
                )}
              </span>
            </span>
            <span className="field-list-area">{hectares(field.areaHa)}</span>
          </button>
        </li>
      ))}
    </ul>
  )
}
