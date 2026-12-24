import { Badge } from '@/components/ui/Badge'
import DataTable from '@/components/ui/DataTable'
import { formatDay, formatMoment } from '@/features/requests/dates'
import { changeStatusLabels, shiftLabels } from '@/features/requests/labels'
import type { MissionChange, MissionTerms, MissionTicket } from '@/features/requests/types'

interface ChangeListProps {
  ticket: MissionTicket
  /** Diện tích cả cánh đồng, dùng khi phiếu không ghi diện tích riêng. */
  fieldArea: number
}

/** Các đề xuất thay đổi, mới nhất trước; mỗi đề xuất đặt nội dung trước và sau cạnh nhau. */
export default function ChangeList({ ticket, fieldArea }: ChangeListProps) {
  const rows = (terms: MissionTerms): [string, string][] => [
    ['Ngày bay', formatDay(terms.date)],
    ['Khung giờ', terms.shift ? shiftLabels[terms.shift] : '—'],
    ['Diện tích', `${Number(terms.areaHa || fieldArea).toFixed(1)} ha`],
    ['Nội dung', terms.summary || '—'],
  ]
  const compare = (change: MissionChange) => {
    const after = rows(change.terms)
    return rows(change.previous?.terms ?? ticket.terms).map(([label, before], index) => ({
      label,
      before,
      after: after[index][1],
    }))
  }
  return (
    <ul className="space-y-5">
      {ticket.changes.toReversed().map((change) => {
        const { label, tone } = changeStatusLabels[change.status]
        return (
          <li key={change.version} className="overflow-hidden rounded-lg border border-outline-variant">
            <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
              <strong className="font-semibold">Phiên bản {change.version}</strong>
              <Badge tone={tone}>{change.status === 'PENDING' ? 'Chờ khách xác nhận' : label}</Badge>
            </div>
            <DataTable
              label={`So sánh phiên bản ${change.version}`}
              rows={compare(change)}
              keyOf={(row) => row.label}
              columns={[
                { label: 'Mục', cell: (row) => row.label },
                { label: 'Trước', cell: (row) => row.before },
                {
                  label: 'Đề xuất',
                  cell: (row) =>
                    row.after === row.before ? (
                      <span className="text-on-surface-variant">Giữ nguyên</span>
                    ) : (
                      <strong className="font-semibold">{row.after}</strong>
                    ),
                },
              ]}
            />
            <div className="space-y-1 border-t border-outline-variant px-5 py-3 text-body-sm">
              <p>Lý do: {change.reason}</p>
              {change.reply && <p>Khách phản hồi: {change.reply}</p>}
              <p className="text-on-surface-variant">
                {change.proposedBy} đề xuất lúc {formatMoment(change.proposedAt)}
                {change.respondedAt && `, khách trả lời lúc ${formatMoment(change.respondedAt)}`}
              </p>
            </div>
          </li>
        )
      })}
    </ul>
  )
}
