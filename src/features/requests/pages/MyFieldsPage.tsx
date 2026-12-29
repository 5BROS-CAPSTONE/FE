import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Badge } from '@/components/ui/Badge'
import Button from '@/components/ui/Button'
import EmptyState from '@/components/ui/EmptyState'
import Icon from '@/components/ui/Icon'
import PageHeading from '@/components/ui/PageHeading'
import FieldMap from '../components/FieldMap'
import { TicketBadge } from '../components/TicketParts'
import { requestPaths } from '../paths'
import { useRequests } from '../requestsContext'
import { ticketItems } from '../ticketItems'
import { ownFields } from '../ticketRules'

export default function MyFieldsPage() {
  const { data, customerId } = useRequests()
  const navigate = useNavigate()
  const [picked, setPicked] = useState<string | null | undefined>(undefined)
  const fields = ownFields(data, customerId).toSorted((a, b) => Number(b.active) - Number(a.active))
  // Chưa bấm gì thì mở sẵn cánh đồng đầu tiên.
  const selected = picked === undefined ? (fields[0]?.id ?? null) : picked
  const selectedFields = fields.filter((field) => field.id === selected)
  const active = fields.filter((field) => field.active)
  const area = active.reduce((sum, field) => sum + field.areaHa, 0)
  const open = ticketItems(data, customerId).filter((item) => item.group === 'action' || item.group === 'working')
  const select = (id: string) => setPicked(selected === id ? null : id)
  return (
    <>
      <PageHeading
        title="Cánh đồng của tôi"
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
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <div className="min-w-0 lg:sticky lg:top-24">
            <FieldMap
              title="Bản đồ các cánh đồng của tôi"
              legend
              selectedId={selected}
              onSelect={select}
              shapes={selectedFields.map((field) => ({
                id: field.id,
                label: field.name,
                polygon: field.polygon,
                pin: field.pin,
                tone: field.active ? 'current' : 'inactive',
              }))}
            />
            {selectedFields.length === 0 ? (
              <p className="mt-2 text-body-sm text-on-surface-variant">Chọn một cánh đồng để xem ranh giới.</p>
            ) : (
              !selectedFields[0].polygon.length && (
                <p className="mt-2 text-body-sm text-on-surface-variant">Cánh đồng này chưa có ranh giới.</p>
              )
            )}
          </div>
          <ul className="field-list" aria-label="Danh sách cánh đồng">
            {fields.map((field) => {
              const tickets = open.filter((item) => item.fieldId === field.id)
              const waiting = tickets.filter((item) => item.step.needsYou).length
              const expanded = selected === field.id
              return (
                <li key={field.id} data-selected={expanded}>
                  <button
                    type="button"
                    aria-expanded={expanded}
                    aria-controls={`field-${field.id}`}
                    onClick={() => select(field.id)}
                  >
                    <span className="min-w-0 flex-1">
                      <strong>{field.name}</strong>
                      <small>{field.areaHa.toFixed(1)} ha</small>
                    </span>
                    {!field.active ? (
                      <Badge>Ngưng sử dụng</Badge>
                    ) : (
                      waiting > 0 && <Badge tone="warning">{waiting} việc cần làm</Badge>
                    )}
                    <Icon name={expanded ? 'expand_less' : 'expand_more'} size={20} />
                  </button>
                  <div id={`field-${field.id}`} hidden={!expanded} className="px-5 pb-5">
                    {expanded && (
                      <>
                        <p className="text-sm text-on-surface-variant">{field.address}</p>
                        {field.active && (
                          <div className="mt-4 grid grid-cols-2 gap-2">
                            <Button
                              icon="add"
                              className="col-span-2"
                              aria-label={`Tạo nhiệm vụ cho ${field.name}`}
                              onClick={() => navigate(requestPaths.newMissionTicket(field.id))}
                            >
                              Tạo nhiệm vụ
                            </Button>
                            <Button
                              variant="outline"
                              icon="edit"
                              aria-label={`Sửa ${field.name}`}
                              onClick={() => navigate(requestPaths.newFieldTicket('EDIT_FIELD', field.id))}
                            >
                              Sửa
                            </Button>
                            <Button
                              variant="outline"
                              icon="pause_circle"
                              aria-label={`Ngưng ${field.name}`}
                              onClick={() => navigate(requestPaths.newFieldTicket('DEACTIVATE_FIELD', field.id))}
                            >
                              Ngưng
                            </Button>
                          </div>
                        )}
                        {tickets.length > 0 && (
                          <>
                            <h3 className="mb-1 mt-5 text-sm font-semibold">Phiếu đang mở</h3>
                            <ul className="divide-y divide-outline-variant">
                              {tickets.map((item) => (
                                <li key={item.code}>
                                  <Link
                                    to={item.step.to}
                                    className="flex min-h-12 items-center gap-3 py-2 text-sm hover:underline"
                                  >
                                    <span className="min-w-0 flex-1">{item.title}</span>
                                    <TicketBadge status={item.status} step={item.step} />
                                  </Link>
                                </li>
                              ))}
                            </ul>
                          </>
                        )}
                      </>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </>
  )
}
