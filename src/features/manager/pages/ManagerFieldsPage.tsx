import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '@/auth/authContext'
import { Badge } from '@/components/ui/Badge'
import Button from '@/components/ui/Button'
import EmptyState from '@/components/ui/EmptyState'
import { Select } from '@/components/ui/FormFields'
import Icon from '@/components/ui/Icon'
import { inputClass } from '@/components/ui/inputClass'
import PageHeading from '@/components/ui/PageHeading'
import { measurePolygon } from '@/features/operations/geometry'
import FieldMap from '@/features/requests/components/FieldMap'
import { TicketBadge } from '@/features/requests/components/TicketParts'
import { formatMoment } from '@/features/requests/dates'
import { useRequests } from '@/features/requests/requestsContext'
import type { FieldRecord } from '@/features/requests/types'
import { customerName } from '../common'
import DeactivateFieldDialog from '../components/DeactivateFieldDialog'
import { flyingOver } from '../fieldRules'
import { staffPaths } from '../paths'
import { staffItems } from '../staffItems'

const states = [
  { value: 'active', label: 'Đang sử dụng' },
  { value: 'inactive', label: 'Đã ngưng' },
  { value: 'all', label: 'Tất cả' },
]

export default function ManagerFieldsPage() {
  const { data, userName } = useRequests()
  const { can } = useAuth()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const [picked, setPicked] = useState<string | null | undefined>(undefined)
  const [stopping, setStopping] = useState<FieldRecord | null>(null)
  const state = states.find((item) => item.value === params.get('tinhTrang'))?.value ?? 'active'
  const customer = params.get('khach') ?? ''
  const search = params.get('tim') ?? ''
  const keyword = search.trim().toLocaleLowerCase('vi')
  const inScope = data.fields.filter(
    (field) =>
      (!customer || field.customerId === customer) &&
      [field.id, field.name, field.address, customerName(data, field.customerId)]
        .join(' ')
        .toLocaleLowerCase('vi')
        .includes(keyword),
  )
  const inState = (field: FieldRecord, value: string) => value === 'all' || field.active === (value === 'active')
  const fields = inScope.filter((field) => inState(field, state))
  const selected = fields.some((field) => field.id === picked) || picked === null ? picked : fields[0]?.id
  const open = staffItems(data, userName).filter((item) => item.group !== 'done')
  const filter = (next: Record<string, string>) =>
    setParams(
      Object.entries({ tinhTrang: state === 'active' ? '' : state, khach: customer, tim: search, ...next }).filter(
        ([, value]) => value,
      ),
      { replace: true },
    )
  const select = (id: string) => setPicked(selected === id ? null : id)
  const area = fields.reduce((sum, field) => sum + field.areaHa, 0)
  return (
    <>
      <PageHeading
        title="Cánh đồng"
        subtitle={`${fields.length} cánh đồng · ${area.toFixed(1)} ha`}
        actions={
          can('area:create') && (
            <Button icon="add" onClick={() => navigate(staffPaths.newField())}>
              Thêm cánh đồng
            </Button>
          )
        }
      />
      <div role="group" aria-label="Lọc theo tình trạng sử dụng" className="ui-chips mb-3">
        {states.map((item) => (
          <button
            key={item.value}
            type="button"
            aria-pressed={state === item.value}
            onClick={() => filter({ tinhTrang: item.value === 'active' ? '' : item.value })}
          >
            {item.label} <span>{inScope.filter((field) => inState(field, item.value)).length}</span>
          </button>
        ))}
      </div>
      <div className="mb-4 flex flex-wrap gap-3">
        <input
          type="search"
          aria-label="Tìm cánh đồng"
          placeholder="Tìm theo tên, mã, địa chỉ, khách hàng"
          className={`${inputClass()} w-full sm:min-w-60 sm:flex-1`}
          value={search}
          onChange={(event) => filter({ tim: event.target.value })}
        />
        <div className="w-full sm:w-64" role="group" aria-label="Lọc theo khách hàng">
          <Select
            id="field-customer"
            value={customer}
            placeholder="Mọi khách hàng"
            options={data.customers.map(({ id, name }) => ({ value: id, label: name }))}
            onChange={(value) => filter({ khach: value })}
          />
        </div>
      </div>
      {fields.length === 0 ? (
        <EmptyState icon="search_off" title="Không có cánh đồng nào khớp">
          <Button variant="outline" className="mt-2" onClick={() => setParams({ tinhTrang: 'all' }, { replace: true })}>
            Xem tất cả cánh đồng
          </Button>
        </EmptyState>
      ) : (
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <div className="min-w-0 lg:sticky lg:top-24">
            <FieldMap
              title="Bản đồ cánh đồng"
              legend
              selectedId={selected}
              onSelect={select}
              shapes={fields.map((field) => ({
                id: field.id,
                label: field.name,
                polygon: field.polygon,
                pin: field.pin,
                tone: field.active ? 'current' : 'inactive',
              }))}
            />
          </div>
          <ul className="field-list" aria-label="Danh sách cánh đồng">
            {fields.map((field) => {
              const expanded = selected === field.id
              const tickets = open.filter((item) => item.fieldId === field.id)
              const flying = flyingOver(data, field.id)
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
                      <small>
                        {customerName(data, field.customerId)} · {field.areaHa.toFixed(1)} ha
                      </small>
                    </span>
                    {!field.active ? (
                      <Badge>Đã ngưng</Badge>
                    ) : flying ? (
                      <Badge tone="warning">Đang bay</Badge>
                    ) : (
                      tickets.length > 0 && <Badge tone="outline">{tickets.length} phiếu mở</Badge>
                    )}
                    <Icon name={expanded ? 'expand_less' : 'expand_more'} size={20} />
                  </button>
                  <div id={`field-${field.id}`} hidden={!expanded} className="px-5 pb-5">
                    {expanded && (
                      <>
                        <p className="text-sm text-on-surface-variant">
                          {field.id} · {field.address || 'Chưa có địa chỉ'}
                        </p>
                        <p className="mt-1 text-sm text-on-surface-variant">
                          Ranh giới:{' '}
                          {!field.polygon.length
                            ? 'chưa có, chỉ có điểm tham chiếu'
                            : field.source === 'KML'
                              ? 'lấy từ file KML'
                              : 'vẽ trên bản đồ'}
                          {field.polygon.length > 0 &&
                            ` · chu vi ${Math.round(measurePolygon(field.polygon).perimeter)} m`}
                        </p>
                        {field.description && <p className="mt-1 text-sm">{field.description}</p>}
                        {field.active && can('area:update') && (
                          <div className="mt-4 grid grid-cols-2 gap-2">
                            <Button
                              variant="outline"
                              icon="edit"
                              aria-label={`Sửa ${field.name}`}
                              onClick={() => navigate(staffPaths.editField(field.id))}
                            >
                              Sửa
                            </Button>
                            <Button
                              variant="outline"
                              icon="pause_circle"
                              aria-label={`Ngưng ${field.name}`}
                              onClick={() => setStopping(field)}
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
                                    to={
                                      item.kind === 'mission'
                                        ? staffPaths.missionTicket(item.code)
                                        : staffPaths.fieldTicket(item.code)
                                    }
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
                        {!!field.changes?.length && (
                          <>
                            <h3 className="mb-2 mt-5 text-sm font-semibold">Lịch sử thay đổi</h3>
                            <ul className="space-y-2 text-sm">
                              {field.changes.map((change, index) => (
                                <li key={index}>
                                  {change.text}
                                  <small className="block text-on-surface-variant">
                                    {change.actor} · {formatMoment(change.at)}
                                  </small>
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
      {stopping && <DeactivateFieldDialog field={stopping} onClose={() => setStopping(null)} />}
    </>
  )
}
