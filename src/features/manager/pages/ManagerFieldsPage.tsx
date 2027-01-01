import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '@/auth/authContext'
import Button from '@/components/ui/Button'
import EmptyState from '@/components/ui/EmptyState'
import { Select } from '@/components/ui/FormFields'
import Loading from '@/components/ui/Loading'
import PageHeading from '@/components/ui/PageHeading'
import Segmented from '@/components/ui/Segmented'
import ListFilters from '@/features/fleet/components/ListFilters'
import type { MapShape } from '@/features/requests/components/FieldMap'
import { useRequests } from '@/features/requests/requestsContext'
import type { FieldRecord } from '@/features/requests/types'
import { customerContact, customerName, hectares } from '../common'
import DeactivateFieldDialog from '../components/DeactivateFieldDialog'
import FieldDetail from '../components/FieldDetail'
import FieldList from '../components/FieldList'
import { flyingOver } from '../fieldRules'
import { staffPaths } from '../paths'
import { staffItems } from '../staffItems'

const LiveMap = lazy(() => import('@/features/requests/components/LiveFieldMap'))

const states = [
  { value: 'active', label: 'Đang sử dụng' },
  { value: 'inactive', label: 'Đã ngưng' },
  { value: 'all', label: 'Tất cả' },
]
const layers = [
  { value: 'satellite', label: 'Vệ tinh' },
  { value: 'street', label: 'Đường đi' },
] as const
type Layer = (typeof layers)[number]['value']

const plain = (text: string) =>
  text.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase()

/** Chọn cánh đồng ở danh sách hoặc trên bản đồ, thông tin và việc cần làm hiện ngay bên cạnh. */
export default function ManagerFieldsPage() {
  const { data, userName } = useRequests()
  const { can } = useAuth()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const [stopping, setStopping] = useState<FieldRecord | null>(null)
  const [layer, setLayer] = useState<Layer>('satellite')
  const [focus, setFocus] = useState(0)
  const view = useRef<HTMLDivElement>(null)
  const state = states.find((item) => item.value === params.get('tinhTrang'))?.value ?? 'active'
  const customer = params.get('khach') ?? ''
  const search = params.get('tim') ?? ''

  const inScope = data.fields.filter(
    (field) =>
      (!customer || field.customerId === customer) &&
      plain([field.id, field.name, field.address, customerContact(data, field.customerId)].join(' ')).includes(
        plain(search.trim()),
      ),
  )
  const inState = (field: FieldRecord, value: string) => value === 'all' || field.active === (value === 'active')
  const fields = inScope
    .filter((field) => inState(field, state))
    .toSorted((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name, 'vi', { numeric: true }))
  const selected = fields.find((field) => field.id === params.get('canhDong')) ?? fields[0]
  const area = fields.reduce((sum, field) => sum + field.areaHa, 0)
  const open = staffItems(data, userName).filter((item) => item.group !== 'done')
  const ticketsOf = (field: FieldRecord) => open.filter((item) => item.fieldId === field.id)

  const shapes = fields.map(({ id, name, polygon, pin, active }): MapShape => ({
    id,
    label: name,
    polygon,
    pin,
    tone: active ? 'current' : 'inactive',
  }))

  const change = (next: Record<string, string>) =>
    setParams(
      (current) => {
        const updated = new URLSearchParams(current)
        for (const [key, value] of Object.entries(next)) {
          if (value) updated.set(key, value)
          else updated.delete(key)
        }
        return updated
      },
      // Không có dòng này thì mỗi lần chọn hay lọc, trang lại nhảy lên đầu.
      { replace: true, preventScrollReset: true },
    )
  const pick = (id: string) => {
    change({ canhDong: id })
    setFocus((value) => value + 1)
  }
  // Điện thoại xếp bản đồ dưới danh sách, máy tính có thể đang cuộn quá bản đồ: chọn xong thì đưa bản đồ vào tầm nhìn.
  useEffect(() => {
    if (!focus || !view.current) return
    const { top } = view.current.getBoundingClientRect()
    if (top < 0 || top > window.innerHeight / 2) window.scrollTo({ top: window.scrollY + top - 80, behavior: 'smooth' })
  }, [focus])

  return (
    <>
      <PageHeading
        title="Cánh đồng"
        subtitle={`${fields.length} cánh đồng, ${hectares(area)}`}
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
        onChip={(value) => change({ tinhTrang: value === 'active' ? '' : value })}
        search={search}
        placeholder="Tìm theo tên, địa chỉ, khách hàng"
        onSearch={(tim) => change({ tim })}
      >
        <div className="sm:w-64">
          <Select
            id="field-customer"
            label="Lọc theo khách hàng"
            value={customer}
            placeholder="Mọi khách hàng"
            options={data.customers.map(({ id }) => ({ value: id, label: customerContact(data, id) }))}
            onChange={(khach) => change({ khach })}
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
        <div className="field-browser">
          <FieldList
            selectedId={selected.id}
            onSelect={pick}
            items={fields.map((field) => {
              const tickets = ticketsOf(field)
              return {
                field,
                customer: customerName(data, field.customerId),
                tickets: tickets.length,
                waiting: tickets.filter((item) => item.group === 'action').length,
                flying: !!flyingOver(data, field.id),
              }
            })}
          />
          <div ref={view} className="field-browser-view">
            <div className="field-browser-map">
              <Suspense fallback={<Loading>Đang mở bản đồ</Loading>}>
                <LiveMap
                  card
                  browse
                  focus={focus}
                  title="Bản đồ cánh đồng"
                  shapes={shapes}
                  selectedId={selected.id}
                  center={selected.polygon[0] ?? selected.pin ?? [106.95, 10.79]}
                  layer={layer}
                  onSelect={pick}
                />
              </Suspense>
              <div className="field-browser-layers">
                <Segmented
                  name="field-layer"
                  label="Nền bản đồ"
                  options={[...layers]}
                  value={layer}
                  onChange={setLayer}
                />
              </div>
            </div>
            <FieldDetail field={selected} tickets={ticketsOf(selected)} onStop={() => setStopping(selected)} />
          </div>
        </div>
      )}
      {stopping && <DeactivateFieldDialog field={stopping} onClose={() => setStopping(null)} />}
    </>
  )
}
