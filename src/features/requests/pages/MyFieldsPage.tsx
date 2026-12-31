import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import Button from '@/components/ui/Button'
import EmptyState from '@/components/ui/EmptyState'
import Modal from '@/components/ui/Modal'
import PageHeading from '@/components/ui/PageHeading'
import FieldCard from '../components/FieldCard'
import FieldMap, { type MapShape } from '../components/FieldMap'
import { TicketBadge } from '../components/TicketParts'
import { mapTiles } from '../mapTiles'
import { requestPaths } from '../paths'
import { useRequests } from '../requestsContext'
import { ticketItems } from '../ticketItems'
import { ownFields } from '../ticketRules'

export default function MyFieldsPage() {
  const { data, customerId } = useRequests()
  const navigate = useNavigate()
  const [openId, setOpenId] = useState<string | null>(null)
  const fields = useMemo(
    () => ownFields(data, customerId).toSorted((a, b) => Number(b.active) - Number(a.active)),
    [data, customerId],
  )
  const shapes = useMemo(
    () =>
      fields.map((field): MapShape => ({
        id: field.id,
        label: field.name,
        polygon: field.polygon,
        pin: field.pin,
        tone: field.active ? 'current' : 'inactive',
      })),
    [fields],
  )
  const active = fields.filter((field) => field.active)
  const area = active.reduce((sum, field) => sum + field.areaHa, 0)
  const tickets = ticketItems(data, customerId).filter((item) => item.group === 'action' || item.group === 'working')
  const opened = fields.find((field) => field.id === openId)
  const openedTickets = tickets.filter((item) => item.fieldId === openId)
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
          <ul className="field-cards" data-many={fields.length > 2} aria-label="Danh sách cánh đồng">
            {fields.map((field) => (
              <FieldCard
                key={field.id}
                field={field}
                waiting={tickets.filter((item) => item.fieldId === field.id && item.step.needsYou).length}
                onOpen={() => setOpenId(field.id)}
              />
            ))}
          </ul>
          <p className="mt-4 text-xs text-on-surface-variant">Ảnh vệ tinh: {mapTiles.satellite.credit}</p>
        </>
      )}
      {opened && (
        <Modal
          wide
          tone="info"
          icon="map"
          title={opened.name}
          description={`${opened.areaHa.toFixed(1)} ha · ${opened.address}`}
          onClose={() => setOpenId(null)}
          footer={
            <Button variant="outline" onClick={() => setOpenId(null)}>
              Đóng
            </Button>
          }
        >
          <FieldMap
            title="Bản đồ các cánh đồng của tôi"
            browse
            selectedId={opened.id}
            onSelect={setOpenId}
            shapes={shapes}
          />
          {openedTickets.length > 0 && (
            <>
              <h3 className="mb-1 mt-5 text-sm font-semibold">Phiếu đang mở</h3>
              <ul className="divide-y divide-outline-variant">
                {openedTickets.map((item) => (
                  <li key={item.code}>
                    <Link to={item.step.to} className="flex min-h-12 items-center gap-3 py-2 text-sm hover:underline">
                      <span className="min-w-0 flex-1">{item.title}</span>
                      <TicketBadge status={item.status} step={item.step} />
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Modal>
      )}
    </>
  )
}
