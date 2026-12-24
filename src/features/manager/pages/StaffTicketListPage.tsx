import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import Button from '@/components/ui/Button'
import DataTable, { type Column } from '@/components/ui/DataTable'
import EmptyState from '@/components/ui/EmptyState'
import { Select } from '@/components/ui/FormFields'
import MetricCard from '@/components/ui/MetricCard'
import PageHeading from '@/components/ui/PageHeading'
import ListFilters from '@/features/fleet/components/ListFilters'
import { TicketBadge } from '@/features/requests/components/TicketParts'
import { formatMoment } from '@/features/requests/dates'
import { fieldActionLabels, ticketStatusLabels, ticketStatuses } from '@/features/requests/labels'
import { useRequests } from '@/features/requests/requestsContext'
import type { TicketKind } from '@/features/requests/ticketItems'
import type { TicketStatus } from '@/features/requests/types'
import { staffPaths } from '../paths'
import { staffGroupLabels, staffItems, type StaffGroup, type StaffItem } from '../staffItems'

const groups = Object.keys(staffGroupLabels) as (StaffGroup | 'all')[]

/** Bốn thẻ lọc của phiếu nhiệm vụ, chia theo chặng xử lý. */
const stages: { value: string; label: string; statuses: TicketStatus[] }[] = [
  { value: '', label: 'Tất cả phiếu', statuses: ticketStatuses },
  { value: 'xem-xet', label: 'Cần xem xét', statuses: ['SUBMITTED', 'UNDER_REVIEW'] },
  { value: 'xu-ly', label: 'Đang xử lý', statuses: ['IN_PROGRESS', 'NEEDS_INFO', 'RE_OPEN'] },
  { value: 'cho-xac-nhan', label: 'Chờ xác nhận kết quả', statuses: ['RESOLVED'] },
]

const title: Column<StaffItem> = {
  label: 'Phiếu yêu cầu',
  cell: (item) => (
    <>
      <Link to={item.page}>{item.title}</Link>
      <small>{item.code}</small>
    </>
  ),
}
const status: Column<StaffItem> = {
  label: 'Trạng thái',
  cell: (item) => <TicketBadge status={item.status} step={item.step} />,
}
const customer: Column<StaffItem> = { label: 'Khách hàng', cell: (item) => item.customer }
const holder: Column<StaffItem> = { label: 'Người xử lý', cell: (item) => item.holder }
const updated: Column<StaffItem> = { label: 'Cập nhật', cell: (item) => formatMoment(item.updatedAt) }
const action: Column<StaffItem> = {
  label: 'Thao tác',
  cell: (item) => <Link to={item.step.to}>{(item.step.needsYou && item.step.cta) || 'Chi tiết'}</Link>,
}

const columns: Record<TicketKind, Column<StaffItem>[]> = {
  mission: [
    title,
    { label: 'Loại phiếu', cell: (item) => item.typeLabel || '—' },
    status,
    customer,
    { label: 'Manager phụ trách', cell: (item) => item.manager },
    holder,
    updated,
    action,
  ],
  field: [
    title,
    customer,
    { label: 'Hành động', cell: (item) => item.typeLabel || '—' },
    {
      label: 'Cánh đồng',
      cell: (item) =>
        item.action === 'ADD_FIELD' ? `Mới: ${item.fieldName || 'chưa đặt tên'}` : item.fieldName || '—',
    },
    status,
    { label: 'Ngày gửi', cell: (item) => (item.submittedAt ? formatMoment(item.submittedAt) : 'Chưa gửi') },
    holder,
    updated,
    action,
  ],
}

/** Hàng đợi và danh sách phiếu của Manager. Bộ lọc nằm trên địa chỉ nên bấm quay lại vẫn còn. */
export default function StaffTicketListPage({ kind }: { kind: TicketKind }) {
  const { data, userName } = useRequests()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const isField = kind === 'field'
  const all = staffItems(data, userName, kind)
  const group = isField ? (groups.find((value) => value === params.get('nhom')) ?? 'action') : 'all'
  const stage = (!isField && stages.find((item) => item.value === params.get('chang'))) || stages[0]
  const mine = params.get('cuaToi') === '1'
  const picked = params.get('trangThai') ?? ''
  const act = params.get('hanhDong') ?? ''
  const search = params.get('tim') ?? ''
  const keyword = search.trim().toLocaleLowerCase('vi')
  const items = all.filter(
    (item) =>
      (group === 'all' || item.group === group) &&
      stage.statuses.includes(item.status) &&
      (!mine || item.holder === userName) &&
      (!picked || item.status === picked) &&
      (!act || item.action === act) &&
      [item.code, item.title, item.customer, item.fieldName].join(' ').toLocaleLowerCase('vi').includes(keyword),
  )
  const filter = (next: Record<string, string>) =>
    setParams(
      Object.entries({
        nhom: isField ? group : '',
        chang: stage.value,
        cuaToi: mine ? '1' : '',
        trangThai: picked,
        hanhDong: act,
        tim: search,
        ...next,
      }).filter(([key, value]) => value && !(key === 'nhom' && value === 'action')),
      { replace: true },
    )
  const filtered = !!(picked || act || keyword || mine || stage.value)
  const clear = () => setParams(isField ? { nhom: 'all' } : {}, { replace: true })
  return (
    <>
      <PageHeading
        title={isField ? 'Phiếu cánh đồng' : 'Phiếu nhiệm vụ'}
        subtitle={
          isField
            ? 'Yêu cầu thêm, sửa hoặc ngưng cánh đồng của khách.'
            : 'Yêu cầu bay của khách, từ lúc gửi tới khi có kết quả.'
        }
        actions={
          isField && (
            <Button icon="add" onClick={() => navigate(staffPaths.newFieldTicket)}>
              Tạo phiếu thay khách
            </Button>
          )
        }
      />
      {!isField && (
        <section className="home-metrics" aria-label="Lọc theo chặng xử lý">
          {stages.map((item) => (
            <MetricCard
              key={item.value}
              label={item.label}
              value={all.filter((ticket) => item.statuses.includes(ticket.status)).length}
              selected={stage.value === item.value}
              onClick={() => filter({ chang: item.value, trangThai: '' })}
            />
          ))}
        </section>
      )}
      <ListFilters
        label="Lọc theo tình trạng"
        chips={
          isField
            ? groups.map((value) => ({
                value,
                label: staffGroupLabels[value],
                count: value === 'all' ? all.length : all.filter((item) => item.group === value).length,
              }))
            : undefined
        }
        value={group}
        onChip={(value) => filter({ nhom: value })}
        search={search}
        placeholder="Tìm theo tên, mã, khách hàng, cánh đồng"
        onSearch={(tim) => filter({ tim })}
      >
        <div className="sm:w-48">
          <Select
            id="staff-ticket-status"
            label="Lọc theo trạng thái"
            value={picked}
            placeholder="Mọi trạng thái"
            options={ticketStatuses
              .filter((value) => (isField || value !== 'DRAFT') && stage.statuses.includes(value))
              .map((value) => ({ value, label: ticketStatusLabels[value] }))}
            onChange={(trangThai) => filter({ trangThai })}
          />
        </div>
        {isField ? (
          <div className="sm:w-48">
            <Select
              id="staff-ticket-action"
              label="Lọc theo hành động"
              value={act}
              placeholder="Mọi hành động"
              options={Object.entries(fieldActionLabels).map(([value, label]) => ({ value, label }))}
              onChange={(hanhDong) => filter({ hanhDong })}
            />
          </div>
        ) : (
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={mine}
              onChange={(event) => filter({ cuaToi: event.target.checked ? '1' : '' })}
            />
            Được giao cho tôi
          </label>
        )}
        {filtered && (
          <Button variant="secondary" onClick={clear}>
            Xóa bộ lọc
          </Button>
        )}
      </ListFilters>
      {items.length ? (
        <div className="operation-panel overflow-hidden bg-surface-container-lowest">
          <DataTable
            label={isField ? 'Danh sách phiếu cánh đồng' : 'Danh sách phiếu nhiệm vụ'}
            columns={columns[kind]}
            rows={items}
            keyOf={(item) => item.code}
            unit="phiếu"
            resetKey={params.toString()}
          />
        </div>
      ) : group === 'action' && !filtered ? (
        <EmptyState icon="task_alt" title="Không có phiếu nào chờ bạn">
          <Button variant="outline" className="mt-2" onClick={() => filter({ nhom: 'all' })}>
            Xem tất cả phiếu
          </Button>
        </EmptyState>
      ) : (
        <EmptyState icon="search_off" title="Không có phiếu nào khớp">
          <Button variant="outline" className="mt-2" onClick={clear}>
            Xem tất cả phiếu
          </Button>
        </EmptyState>
      )}
    </>
  )
}
