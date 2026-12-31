import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Button from '@/components/ui/Button'
import EmptyState from '@/components/ui/EmptyState'
import PageHeading from '@/components/ui/PageHeading'
import Segmented from '@/components/ui/Segmented'
import FieldCard from '../components/FieldCard'
import { requestPaths } from '../paths'
import { useRequests } from '../requestsContext'
import { ticketItems } from '../ticketItems'
import { ownFields } from '../ticketRules'

export default function MyFieldsPage() {
  const { data, customerId } = useRequests()
  const navigate = useNavigate()
  const [layer, setLayer] = useState<'satellite' | 'street'>('satellite')
  const fields = ownFields(data, customerId).toSorted((a, b) => Number(b.active) - Number(a.active))
  const active = fields.filter((field) => field.active)
  const area = active.reduce((sum, field) => sum + field.areaHa, 0)
  const tickets = ticketItems(data, customerId).filter((item) => item.group === 'action' || item.group === 'working')
  return (
    <>
      <PageHeading
        title="Cánh đồng của tôi"
        scene="field"
        subtitle={`${active.length} cánh đồng đang sử dụng · ${area.toFixed(1)} ha`}
        actions={
          <Button icon="add" onClick={() => navigate(requestPaths.newFieldTicket('ADD_FIELD'))}>
            Thêm cánh đồng
          </Button>
        }
      />
      {fields.length === 0 ? (
        <EmptyState icon="crop_free" title="Bạn chưa có cánh đồng nào">
          Gửi phiếu thêm cánh đồng để đội vận hành xác minh và đưa vào hệ thống.
        </EmptyState>
      ) : (
        <>
          <div className="field-layers">
            <Segmented
              name="field-layer"
              label="Nền bản đồ"
              options={[
                { value: 'satellite', label: 'Vệ tinh' },
                { value: 'street', label: 'Đường đi' },
              ]}
              value={layer}
              onChange={setLayer}
            />
          </div>
          <ul className="field-cards" data-many={fields.length > 2} aria-label="Danh sách cánh đồng">
            {fields.map((field) => (
              <FieldCard
                key={field.id}
                field={field}
                tickets={tickets.filter((item) => item.fieldId === field.id)}
                layer={layer}
              />
            ))}
          </ul>
        </>
      )}
    </>
  )
}
