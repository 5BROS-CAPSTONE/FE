import { Link, useSearchParams } from 'react-router-dom'
import { Badge } from '@/components/ui/Badge'
import EmptyState from '@/components/ui/EmptyState'
import Icon from '@/components/ui/Icon'
import Notice from '@/components/ui/Notice'
import PageHeading from '@/components/ui/PageHeading'
import { formatDay } from '@/features/requests/dates'
import { missionTypeLabels } from '@/features/requests/labels'
import { useRequests } from '@/features/requests/requestsContext'
import { staffPaths } from '../paths'
import { conclusionLabels, dssLabels, openProposals } from '../reports'

export default function OverridesPage() {
  const { data } = useRequests()
  const [params, setParams] = useSearchParams()
  const proposals = openProposals(data)
  const groups = [
    { value: '', label: 'Chưa rà soát', cases: data.overrides.filter((item) => !item.review) },
    { value: 'de-xuat', label: 'Có đề xuất chờ Expert', cases: proposals },
    { value: 'da-ra-soat', label: 'Đã rà soát', cases: data.overrides.filter((item) => item.review) },
  ]
  const { value: group, cases } = groups.find((item) => item.value === params.get('nhom')) ?? groups[0]
  return (
    <>
      <PageHeading
        title="Rà soát override"
        subtitle="Các lần quyết định khác khuyến nghị của DSS, hoặc bị luật cứng chặn."
      />
      <Notice>
        Đây là số liệu mẫu. Kết luận không tự đổi chính sách: nếu nghi luật hoặc ngưỡng chưa đúng, đề xuất được gửi cho
        Expert xem và sửa.
      </Notice>
      <div role="group" aria-label="Lọc theo tình trạng" className="ui-chips mb-4">
        {groups.map((item) => (
          <button
            key={item.value}
            type="button"
            aria-pressed={group === item.value}
            onClick={() => setParams(item.value ? { nhom: item.value } : {}, { replace: true })}
          >
            {item.label} <span>{item.cases.length}</span>
          </button>
        ))}
      </div>
      <div className="operation-panel overflow-hidden bg-surface-container-lowest">
        {cases.length ? (
          <div className="ticket-rows ticket-rows--staff">
            <div className="ticket-row-head" aria-hidden="true">
              <span>Trường hợp</span>
              <span>DSS khuyến nghị</span>
              <span>Thực tế</span>
              <span>Kết luận</span>
            </div>
            {cases.map((item) => (
              <Link key={item.code} to={staffPaths.override(item.code)} className="ticket-row">
                <span className="ticket-row-icon">
                  <Icon name={item.kind === 'BLOCK' ? 'block' : 'rule'} size={20} />
                </span>
                <span className="ticket-row-main">
                  <strong>
                    {missionTypeLabels[item.type]} · {item.fieldName}
                  </strong>
                  <small>
                    {item.code} · {formatDay(item.day)}
                  </small>
                </span>
                <span className="ticket-row-fact ticket-row-field">{dssLabels[item.recommended]}</span>
                <span className="ticket-row-fact">{item.decided}</span>
                <span className="ticket-row-status">
                  <Badge tone={item.review ? 'success' : 'warning'}>
                    {item.review ? conclusionLabels[item.review.conclusion] : 'Chưa rà soát'}
                  </Badge>
                </span>
                <Icon name="chevron_right" size={20} className="ticket-row-arrow" />
              </Link>
            ))}
          </div>
        ) : (
          <EmptyState
            icon="task_alt"
            title={group ? 'Chưa có trường hợp nào ở mục này' : 'Đã rà soát hết các trường hợp'}
          />
        )}
      </div>
    </>
  )
}
