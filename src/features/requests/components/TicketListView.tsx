import type { ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'
import Button from '@/components/ui/Button'
import EmptyState from '@/components/ui/EmptyState'
import { inputClass } from '@/components/ui/inputClass'
import PageHeading from '@/components/ui/PageHeading'
import { useRequests } from '../requestsContext'
import { ticketGroupLabels, ticketItems, type TicketGroup, type TicketKind } from '../ticketItems'
import TicketRow from './TicketRow'

interface TicketListViewProps {
  kind: TicketKind
  subtitle: string
  action: ReactNode
  empty: string
}

/** Danh sách phiếu dùng chung cho hai loại. Bộ lọc nằm trên địa chỉ nên bấm quay lại vẫn còn. */
export default function TicketListView({ kind, subtitle, action, empty }: TicketListViewProps) {
  const { data, customerId } = useRequests()
  const [params, setParams] = useSearchParams()
  const all = ticketItems(data, customerId).filter((item) => item.kind === kind)
  const groups = (Object.keys(ticketGroupLabels) as TicketGroup[]).map((value) => ({
    value,
    count: value === 'all' ? all.length : all.filter((item) => item.group === value).length,
  }))
  const group = groups.find((item) => item.value === params.get('nhom'))?.value ?? 'all'
  const search = params.get('tim') ?? ''
  const keyword = search.trim().toLocaleLowerCase('vi')
  const items = all.filter(
    (item) =>
      (group === 'all' || item.group === group) &&
      [item.code, item.title, ...item.facts].join(' ').toLocaleLowerCase('vi').includes(keyword),
  )
  const filter = (next: { nhom?: string; tim?: string }) =>
    setParams(
      Object.entries({ nhom: group === 'all' ? '' : group, tim: search, ...next }).filter(([, value]) => value),
      { replace: true },
    )
  return (
    <>
      <PageHeading
        title={kind === 'field' ? 'Phiếu cánh đồng' : 'Phiếu nhiệm vụ'}
        subtitle={subtitle}
        actions={action}
        scene={kind}
      />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label="Lọc theo tình trạng" className="ui-chips">
          {groups.map(({ value, count }) => (
            <button
              key={value}
              type="button"
              aria-pressed={group === value}
              onClick={() => filter({ nhom: value === 'all' ? '' : value })}
            >
              {ticketGroupLabels[value]} <span>{count}</span>
            </button>
          ))}
        </div>
        <input
          type="search"
          aria-label="Tìm phiếu"
          placeholder="Tìm theo tên, mã, cánh đồng"
          className={`${inputClass()} w-full md:w-72`}
          value={search}
          onChange={(event) => filter({ tim: event.target.value })}
        />
      </div>
      <div className="operation-panel overflow-hidden bg-surface-container-lowest">
        {items.length ? (
          <div className="ticket-rows">
            <div className="ticket-row-head" aria-hidden="true">
              <span>Phiếu</span>
              <span>Cánh đồng</span>
              <span>{kind === 'field' ? 'Ngày gửi' : 'Ngày bay'}</span>
              <span>Tình trạng</span>
            </div>
            {items.map((item) => (
              <TicketRow key={item.code} item={item} />
            ))}
          </div>
        ) : all.length ? (
          <EmptyState icon="search_off" title="Không có phiếu nào khớp">
            <Button variant="outline" className="mt-2" onClick={() => setParams({}, { replace: true })}>
              Xem tất cả phiếu
            </Button>
          </EmptyState>
        ) : (
          <EmptyState icon="assignment" title="Bạn chưa có phiếu nào">
            {empty}
          </EmptyState>
        )}
      </div>
    </>
  )
}
