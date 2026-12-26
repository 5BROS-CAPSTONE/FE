import { Link } from 'react-router-dom'
import Button from '@/components/ui/Button'
import DataTable from '@/components/ui/DataTable'
import EmptyState from '@/components/ui/EmptyState'
import { Select } from '@/components/ui/FormFields'
import MetricCard from '@/components/ui/MetricCard'
import PageHeading from '@/components/ui/PageHeading'
import ListFilters from '@/features/fleet/components/ListFilters'
import { useListParams } from '@/features/fleet/useListParams'
import { customerName } from '@/features/manager/common'
import { ticketStages } from '@/features/manager/staffItems'
import { TicketBadge } from '@/features/requests/components/TicketParts'
import { formatMoment } from '@/features/requests/dates'
import { fieldActionLabels, missionTypeLabels, ticketStatusLabels } from '@/features/requests/labels'
import { useRequests } from '@/features/requests/requestsContext'
import { awaitsOpinion, expertStep, expertTickets, holderText, ticketTypeLabel } from '../expertTickets'
import { expertPaths } from '../paths'

export default function ExpertTicketsPage() {
  const { data, userName } = useRequests()
  const { get, set, clear } = useListParams()
  const stage = ticketStages.find((item) => item.value === get('chang')) ?? ticketStages[0]
  const statuses = stage.statuses.filter((value) => value !== 'DRAFT')
  const status = statuses.find((value) => value === get('trangThai')) ?? ''
  const [type, search] = [get('loai'), get('tim')]
  const waiting = get('nhom') === 'cho'
  const keyword = search.trim().toLocaleLowerCase('vi')
  const all = expertTickets(data, userName)
  const rows = all.filter(
    (ticket) =>
      stage.statuses.includes(ticket.status) &&
      (!status || ticket.status === status) &&
      (!type || ('terms' in ticket ? ticket.terms.type : ticket.action) === type) &&
      (!waiting || awaitsOpinion(ticket, userName)) &&
      [ticket.code, ticket.title, customerName(data, ticket.customerId)]
        .join(' ')
        .toLocaleLowerCase('vi')
        .includes(keyword),
  )
  const filtered = !!(stage.value || status || type || waiting || keyword)
  return (
    <>
      <PageHeading
        title="Phiếu được giao"
        subtitle="Phiếu Manager nhờ bạn cho ý kiến chuyên môn. Gửi ý kiến xong, phiếu quay lại Manager."
      />
      <section className="home-metrics" aria-label="Lọc theo chặng xử lý">
        {ticketStages.map((item) => (
          <MetricCard
            key={item.value}
            label={item.label}
            value={all.filter((ticket) => item.statuses.includes(ticket.status)).length}
            selected={stage.value === item.value}
            onClick={() => set('chang', item.value)}
          />
        ))}
      </section>
      <ListFilters search={search} placeholder="Tìm theo tên, mã, khách hàng" onSearch={(value) => set('tim', value)}>
        <div className="sm:w-48">
          <Select
            id="expert-ticket-type"
            label="Lọc theo loại phiếu"
            value={type}
            placeholder="Mọi loại phiếu"
            options={Object.entries({ ...missionTypeLabels, ...fieldActionLabels }).map(([value, label]) => ({
              value,
              label,
            }))}
            onChange={(value) => set('loai', value)}
          />
        </div>
        <div className="sm:w-48">
          <Select
            id="expert-ticket-status"
            label="Lọc theo trạng thái"
            value={status}
            placeholder="Mọi trạng thái"
            options={statuses.map((value) => ({ value, label: ticketStatusLabels[value] }))}
            onChange={(value) => set('trangThai', value)}
          />
        </div>
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={waiting}
            onChange={(event) => set('nhom', event.target.checked ? 'cho' : '')}
          />
          Chờ ý kiến của tôi
        </label>
        {filtered && (
          <Button variant="secondary" onClick={clear}>
            Xóa bộ lọc
          </Button>
        )}
      </ListFilters>
      {rows.length ? (
        <div className="operation-panel overflow-hidden bg-surface-container-lowest">
          <DataTable
            label="Danh sách phiếu được giao"
            rows={rows}
            keyOf={(ticket) => ticket.code}
            unit="phiếu"
            resetKey={[stage.value, status, type, waiting, search].join()}
            columns={[
              {
                label: 'Phiếu yêu cầu',
                cell: (ticket) => (
                  <>
                    <Link to={expertPaths.ticket(ticket.code)}>{ticket.title}</Link>
                    <small>{ticket.code}</small>
                  </>
                ),
              },
              {
                label: 'Loại phiếu',
                cell: (ticket) => ticketTypeLabel(ticket) || '—',
              },
              {
                label: 'Trạng thái',
                cell: (ticket) => <TicketBadge status={ticket.status} step={expertStep(ticket, userName)} />,
              },
              { label: 'Khách hàng', cell: (ticket) => customerName(data, ticket.customerId) },
              { label: 'Manager phụ trách', cell: (ticket) => ticket.manager ?? 'Chưa có' },
              { label: 'Người xử lý hiện tại', cell: (ticket) => holderText(ticket, userName) },
              { label: 'Cập nhật', cell: (ticket) => formatMoment(ticket.updatedAt) },
              {
                label: 'Thao tác',
                cell: (ticket) => (
                  <Link to={expertPaths.ticket(ticket.code)}>
                    {awaitsOpinion(ticket, userName) ? 'Cho ý kiến' : 'Chi tiết'}
                  </Link>
                ),
              },
            ]}
          />
        </div>
      ) : (
        <EmptyState icon="task_alt" title={filtered ? 'Không có phiếu nào khớp' : 'Chưa có phiếu nào giao cho bạn'} />
      )}
    </>
  )
}
