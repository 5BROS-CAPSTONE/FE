import EmptyState from '@/components/ui/EmptyState'
import PageHeading from '@/components/ui/PageHeading'
import { useListParams } from '@/features/fleet/useListParams'
import ListFilters from '@/features/fleet/components/ListFilters'
import { customerName, fieldName } from '@/features/manager/common'
import TicketRow from '@/features/requests/components/TicketRow'
import { formatDay } from '@/features/requests/dates'
import { useRequests } from '@/features/requests/requestsContext'
import { missionIcons } from '@/features/requests/ticketItems'
import { awaitsOpinion, expertStep, expertTickets } from '../expertTickets'

export default function ExpertTicketsPage() {
  const { data, userName } = useRequests()
  const { get, set } = useListParams()
  const [group, search] = [get('nhom'), get('tim')]
  const keyword = search.trim().toLocaleLowerCase('vi')
  const matching = expertTickets(data, userName).filter((ticket) =>
    [ticket.code, ticket.title, customerName(data, ticket.customerId)]
      .join(' ')
      .toLocaleLowerCase('vi')
      .includes(keyword),
  )
  const waiting = matching.filter((ticket) => awaitsOpinion(ticket, userName))
  const done = matching.filter((ticket) => !waiting.includes(ticket))
  const rows = group === 'cho' ? waiting : group === 'xong' ? done : matching
  return (
    <>
      <PageHeading
        title="Phiếu được giao"
        subtitle="Phiếu Manager nhờ bạn cho ý kiến chuyên môn. Gửi ý kiến xong, phiếu quay lại Manager."
      />
      <ListFilters
        label="Lọc theo tình trạng"
        chips={[
          { value: '', label: 'Tất cả', count: matching.length },
          { value: 'cho', label: 'Chờ ý kiến của tôi', count: waiting.length },
          { value: 'xong', label: 'Đã trả Manager', count: done.length },
        ]}
        value={group}
        onChip={(value) => set('nhom', value)}
        search={search}
        placeholder="Tìm theo tên, mã, khách hàng"
        onSearch={(value) => set('tim', value)}
      />
      {rows.length ? (
        <div className="operation-panel overflow-hidden bg-surface-container-lowest">
          <div className="ticket-rows ticket-rows--staff">
            <div className="ticket-row-head" aria-hidden="true">
              <span>Phiếu</span>
              <span>Khách hàng</span>
              <span>Ngày bay</span>
              <span>Tình trạng</span>
            </div>
            {rows.map((ticket) => (
              <TicketRow
                key={ticket.code}
                item={{
                  code: ticket.code,
                  title: ticket.title,
                  icon: ticket.terms.type ? missionIcons[ticket.terms.type] : 'assignment',
                  fieldName: fieldName(data, ticket.terms.fieldId),
                  day: formatDay(ticket.terms.date),
                  status: ticket.status,
                  step: expertStep(ticket, userName),
                }}
                columns={[customerName(data, ticket.customerId), formatDay(ticket.terms.date)]}
              />
            ))}
          </div>
        </div>
      ) : (
        <EmptyState icon="task_alt" title={keyword ? 'Không có phiếu nào khớp' : 'Không có phiếu nào ở mục này'} />
      )}
    </>
  )
}
