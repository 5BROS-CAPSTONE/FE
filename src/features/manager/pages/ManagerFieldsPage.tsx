import { useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '@/auth/authContext'
import { Badge } from '@/components/ui/Badge'
import Button from '@/components/ui/Button'
import DataTable from '@/components/ui/DataTable'
import EmptyState from '@/components/ui/EmptyState'
import { Select } from '@/components/ui/FormFields'
import Icon from '@/components/ui/Icon'
import PageHeading from '@/components/ui/PageHeading'
import Panel from '@/components/ui/Panel'
import ListFilters from '@/features/fleet/components/ListFilters'
import { measurePolygon } from '@/features/operations/geometry'
import FieldMap from '@/features/requests/components/FieldMap'
import { FactRows } from '@/features/requests/components/TicketParts'
import { formatMoment } from '@/features/requests/dates'
import { useRequests } from '@/features/requests/requestsContext'
import type { FieldRecord } from '@/features/requests/types'
import { customerContact, customerName } from '../common'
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
  const { data, userName, remote } = useRequests()
  const { can } = useAuth()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const [picked, setPicked] = useState('')
  const mapRef = useRef<HTMLDivElement>(null)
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
  const selected = fields.find((field) => field.id === picked) ?? fields[0]
  const open = staffItems(data, userName).filter((item) => item.group !== 'done')
  const filter = (next: Record<string, string>) =>
    setParams(
      Object.entries({ tinhTrang: state === 'active' ? '' : state, khach: customer, tim: search, ...next }).filter(
        ([, value]) => value,
      ),
      { replace: true },
    )
  const show = (id: string) => {
    setPicked(id)
    mapRef.current?.scrollIntoView({ behavior: 'smooth' })
  }
  const area = fields.reduce((sum, field) => sum + field.areaHa, 0)
  return (
    <>
      <PageHeading
        title="Cánh đồng"
        subtitle={`Ranh giới và tình trạng cánh đồng của mọi khách. Đang hiện ${fields.length} cánh đồng, ${area.toFixed(1)} ha.`}
        actions={
          can('area:create') && (
            <Button icon="add" onClick={() => navigate(staffPaths.newField())}>
              Thêm cánh đồng
            </Button>
          )
        }
      />
      <ListFilters
        label="Lọc theo tình trạng sử dụng"
        chips={states.map((item) => ({
          ...item,
          count: inScope.filter((field) => inState(field, item.value)).length,
        }))}
        value={state}
        onChip={(value) => filter({ tinhTrang: value === 'active' ? '' : value })}
        search={search}
        placeholder="Tìm theo tên, mã, địa chỉ, khách hàng"
        onSearch={(tim) => filter({ tim })}
      >
        <div className="sm:w-64">
          <Select
            id="field-customer"
            label="Lọc theo khách hàng"
            value={customer}
            placeholder="Mọi khách hàng"
            options={data.customers.map(({ id }) => ({ value: id, label: customerContact(data, id) }))}
            onChange={(khach) => filter({ khach })}
          />
        </div>
      </ListFilters>
      {!selected ? (
        <EmptyState icon="search_off" title="Không có cánh đồng nào khớp">
          <Button variant="outline" className="mt-2" onClick={() => setParams({ tinhTrang: 'all' }, { replace: true })}>
            Xem tất cả cánh đồng
          </Button>
        </EmptyState>
      ) : (
        <div className="space-y-5">
          <div ref={mapRef} className="grid scroll-mt-24 items-start gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <FieldMap
              title="Bản đồ cánh đồng"
              legend
              selectedId={selected.id}
              onSelect={setPicked}
              shapes={fields.map((field) => ({
                id: field.id,
                label: field.name,
                polygon: field.polygon,
                pin: field.pin,
                tone: field.active ? 'current' : 'inactive',
              }))}
            />
            <FieldSummary field={selected} />
          </div>
          <div className="operation-panel overflow-hidden bg-surface-container-lowest">
            <DataTable
              label="Danh sách cánh đồng"
              rows={fields}
              keyOf={(field) => field.id}
              unit="cánh đồng"
              resetKey={params.toString()}
              columns={[
                {
                  label: 'Tên',
                  cell: (field) => (
                    <>
                      <button
                        type="button"
                        className="table-link"
                        aria-pressed={field.id === selected.id}
                        title="Xem trên bản đồ"
                        onClick={() => show(field.id)}
                      >
                        {field.name}
                      </button>
                      {!remote && <small>{field.id}</small>}
                    </>
                  ),
                },
                { label: 'Khách', cell: (field) => customerContact(data, field.customerId) },
                { label: 'Diện tích', cell: (field) => `${field.areaHa.toFixed(1)} ha` },
                { label: 'Địa chỉ', cell: (field) => field.address || '—' },
                {
                  label: 'Trạng thái',
                  cell: (field) => {
                    const flying = flyingOver(data, field.id)
                    return (
                      <>
                        <Badge tone={field.active ? 'success' : 'muted'}>
                          {field.active ? 'Đang sử dụng' : 'Đã ngưng'}
                        </Badge>
                        {flying && <small>Đang bay {flying.code}</small>}
                      </>
                    )
                  },
                },
                {
                  label: 'Phiếu đang mở',
                  cell: (field) => {
                    const tickets = open.filter((item) => item.fieldId === field.id)
                    return tickets.length ? (
                      <span className="flex flex-wrap gap-x-3 gap-y-1">
                        {tickets.map((item) => (
                          <Link key={item.code} to={item.page} title={item.title}>
                            {item.code}
                          </Link>
                        ))}
                      </span>
                    ) : (
                      '—'
                    )
                  },
                },
                {
                  label: 'Thao tác',
                  cell: (field) =>
                    field.active && can('area:update') ? (
                      <span className="row-actions">
                        <button
                          type="button"
                          className="ui-icon-button"
                          title="Sửa"
                          aria-label={`Sửa ${field.name}`}
                          onClick={() => navigate(staffPaths.editField(field.id))}
                        >
                          <Icon name="edit" size={18} />
                        </button>
                        <button
                          type="button"
                          className="ui-icon-button text-error"
                          title="Ngưng"
                          aria-label={`Ngưng ${field.name}`}
                          onClick={() => setStopping(field)}
                        >
                          <Icon name="block" size={18} />
                        </button>
                      </span>
                    ) : (
                      '—'
                    ),
                },
              ]}
            />
          </div>
        </div>
      )}
      {stopping && <DeactivateFieldDialog field={stopping} onClose={() => setStopping(null)} />}
    </>
  )
}

/** Phần của cánh đồng đang chọn mà bảng không đủ chỗ hiện. */
function FieldSummary({ field }: { field: FieldRecord }) {
  const { data, remote } = useRequests()
  return (
    <Panel title={field.name} aside={remote ? undefined : field.id}>
      <div className="space-y-5 p-5">
        <FactRows
          items={[
            ['Khách', customerContact(data, field.customerId)],
            [
              'Nguồn ranh giới',
              !field.polygon.length
                ? 'Chỉ có điểm tham chiếu'
                : field.source === 'KML'
                  ? 'Ranh giới đã lưu'
                  : 'Vẽ trên bản đồ',
            ],
            ...(field.polygon.length
              ? ([
                  ['Số đỉnh', field.polygon.length],
                  ['Chu vi', `${Math.round(measurePolygon(field.polygon).perimeter)} m`],
                ] as [string, ReactNode][])
              : []),
            ['Mô tả', field.description],
          ]}
        />
        {!!field.changes?.length && (
          <div>
            <h3 className="mb-2 text-sm font-semibold">Lịch sử thay đổi</h3>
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
          </div>
        )}
      </div>
    </Panel>
  )
}
