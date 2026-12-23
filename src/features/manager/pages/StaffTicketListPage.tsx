import { useNavigate, useSearchParams } from 'react-router-dom'
import Button from '@/components/ui/Button'
import EmptyState from '@/components/ui/EmptyState'
import { Select } from '@/components/ui/FormFields'
import { inputClass } from '@/components/ui/inputClass'
import PageHeading from '@/components/ui/PageHeading'
import TicketRow from '@/features/requests/components/TicketRow'
import { fieldActionLabels, ticketStatusLabels, ticketStatuses } from '@/features/requests/labels'
import { useRequests } from '@/features/requests/requestsContext'
import type { TicketKind } from '@/features/requests/ticketItems'
import { staffPaths } from '../paths'
import { staffGroupLabels, staffItems, type StaffGroup } from '../staffItems'

const groups = Object.keys(staffGroupLabels) as (StaffGroup | 'all')[]

/** Hàng đợi và danh sách phiếu của Manager. Bộ lọc nằm trên địa chỉ nên bấm quay lại vẫn còn. */
export default function StaffTicketListPage({ kind }: { kind: TicketKind }) {
  const { data, userName } = useRequests()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const all = staffItems(data, userName, kind)
  const group = groups.find((value) => value === params.get('nhom')) ?? 'action'
  const status = params.get('trangThai') ?? ''
  const action = params.get('hanhDong') ?? ''
  const search = params.get('tim') ?? ''
  const keyword = search.trim().toLocaleLowerCase('vi')
  const items = all.filter(
    (item) =>
      (group === 'all' || item.group === group) &&
      (!status || item.status === status) &&
      (!action || item.action === action) &&
      [item.code, item.title, item.customer, item.fieldName].join(' ').toLocaleLowerCase('vi').includes(keyword),
  )
  const filter = (next: Record<string, string>) =>
    setParams(
      Object.entries({ nhom: group, trangThai: status, hanhDong: action, tim: search, ...next }).filter(
        ([key, value]) => value && !(key === 'nhom' && value === 'action'),
      ),
      { replace: true },
    )
  return (
    <>
      <PageHeading
        title={kind === 'field' ? 'Phiếu cánh đồng' : 'Phiếu nhiệm vụ'}
        subtitle={
          kind === 'field'
            ? 'Yêu cầu thêm, sửa hoặc ngưng cánh đồng của khách.'
            : 'Yêu cầu bay của khách, từ lúc gửi tới khi có kết quả.'
        }
        actions={
          kind === 'field' && (
            <Button icon="add" onClick={() => navigate(staffPaths.newFieldTicket)}>
              Tạo phiếu thay khách
            </Button>
          )
        }
      />
      <div role="group" aria-label="Lọc theo tình trạng" className="ui-chips mb-3">
        {groups.map((value) => (
          <button key={value} type="button" aria-pressed={group === value} onClick={() => filter({ nhom: value })}>
            {staffGroupLabels[value]}{' '}
            <span>{value === 'all' ? all.length : all.filter((item) => item.group === value).length}</span>
          </button>
        ))}
      </div>
      <div className="mb-4 flex flex-wrap gap-3">
        <input
          type="search"
          aria-label="Tìm phiếu"
          placeholder="Tìm theo tên, mã, khách hàng, cánh đồng"
          className={`${inputClass()} w-full sm:min-w-60 sm:flex-1`}
          value={search}
          onChange={(event) => filter({ tim: event.target.value })}
        />
        <div className="w-full sm:w-52" role="group" aria-label="Lọc theo trạng thái">
          <Select
            id="staff-ticket-status"
            value={status}
            placeholder="Mọi trạng thái"
            options={ticketStatuses
              .filter((value) => kind === 'field' || value !== 'DRAFT')
              .map((value) => ({ value, label: ticketStatusLabels[value] }))}
            onChange={(value) => filter({ trangThai: value })}
          />
        </div>
        {kind === 'field' && (
          <div className="w-full sm:w-52" role="group" aria-label="Lọc theo hành động">
            <Select
              id="staff-ticket-action"
              value={action}
              placeholder="Mọi hành động"
              options={Object.entries(fieldActionLabels).map(([value, label]) => ({ value, label }))}
              onChange={(value) => filter({ hanhDong: value })}
            />
          </div>
        )}
      </div>
      <div className="operation-panel overflow-hidden bg-surface-container-lowest">
        {items.length ? (
          <div className="ticket-rows ticket-rows--staff">
            <div className="ticket-row-head" aria-hidden="true">
              <span>Phiếu</span>
              <span>Khách hàng</span>
              <span>Đang giữ phiếu</span>
              <span>Tình trạng</span>
            </div>
            {items.map((item) => (
              <TicketRow
                key={item.code}
                item={item}
                columns={[item.customer, item.holder]}
                hint={item.step.needsYou ? item.step.title : undefined}
              />
            ))}
          </div>
        ) : group === 'action' && !status && !action && !keyword ? (
          <EmptyState icon="task_alt" title="Không có phiếu nào chờ bạn">
            <Button variant="outline" className="mt-2" onClick={() => filter({ nhom: 'all' })}>
              Xem tất cả phiếu
            </Button>
          </EmptyState>
        ) : (
          <EmptyState icon="search_off" title="Không có phiếu nào khớp">
            <Button variant="outline" className="mt-2" onClick={() => setParams({ nhom: 'all' }, { replace: true })}>
              Xem tất cả phiếu
            </Button>
          </EmptyState>
        )}
      </div>
    </>
  )
}
