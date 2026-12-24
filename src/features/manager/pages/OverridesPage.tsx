import { Link, useSearchParams } from 'react-router-dom'
import { Badge } from '@/components/ui/Badge'
import DataTable from '@/components/ui/DataTable'
import EmptyState from '@/components/ui/EmptyState'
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
      {cases.length ? (
        <div className="operation-panel overflow-hidden bg-surface-container-lowest">
          <DataTable
            label="Danh sách trường hợp"
            rows={cases}
            keyOf={(item) => item.code}
            unit="trường hợp"
            resetKey={group}
            columns={[
              {
                label: 'Trường hợp',
                cell: (item) => (
                  <>
                    <Link to={staffPaths.override(item.code)}>
                      {missionTypeLabels[item.type]} · {item.fieldName}
                    </Link>
                    <small>{item.code}</small>
                  </>
                ),
              },
              { label: 'Ngày', cell: (item) => formatDay(item.day) },
              {
                label: 'Loại',
                cell: (item) => (
                  <Badge tone={item.kind === 'BLOCK' ? 'danger' : 'warning'}>
                    {item.kind === 'BLOCK' ? 'Bị chặn' : 'Override'}
                  </Badge>
                ),
              },
              { label: 'DSS khuyến nghị', cell: (item) => dssLabels[item.recommended] },
              { label: 'Quyết định', cell: (item) => item.decided },
              {
                label: 'Kết luận',
                cell: (item) => (item.review ? conclusionLabels[item.review.conclusion] : 'Chưa rà soát'),
              },
              {
                label: 'Thao tác',
                cell: (item) => <Link to={staffPaths.override(item.code)}>{item.review ? 'Xem' : 'Rà soát'}</Link>,
              },
            ]}
          />
        </div>
      ) : (
        <EmptyState
          icon="task_alt"
          title={group ? 'Chưa có trường hợp nào ở mục này' : 'Đã rà soát hết các trường hợp'}
        />
      )}
    </>
  )
}
