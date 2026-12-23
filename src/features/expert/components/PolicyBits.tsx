import { Badge } from '@/components/ui/Badge'
import Notice from '@/components/ui/Notice'
import Panel from '@/components/ui/Panel'
import { formatMoment } from '@/features/requests/dates'
import type { OverrideCase } from '@/features/requests/types'
import { ruleKindLabels, scoreText } from '../policyRules'
import type { PolicyChange, RuleKind, ThresholdSet } from '../policyTypes'

export const RuleKindBadge = ({ kind }: { kind: RuleKind }) => (
  <Badge tone={kind === 'HARD' ? 'danger' : 'warning'}>{ruleKindLabels[kind]}</Badge>
)

export const OnBadge = ({ on, labels = ['Đang bật', 'Đang tắt'] }: { on: boolean; labels?: [string, string] }) => (
  <Badge tone={on ? 'success' : 'muted'}>{labels[on ? 0 : 1]}</Badge>
)

/** Ba đoạn của thang điểm; `labelled` thêm chú thích để không phải đoán theo màu. */
export function ScoreScale({
  degraded,
  fly,
  labelled,
}: Pick<ThresholdSet, 'degraded' | 'fly'> & { labelled?: boolean }) {
  const text = `Dưới ${scoreText(degraded)} không bay, từ ${scoreText(degraded)} có điều kiện, từ ${scoreText(fly)} bay`
  return (
    <div>
      <div className="score-scale" role="img" aria-label={text}>
        {[degraded, fly - degraded, 1 - fly].map((part, index) => (
          <i key={index} style={{ width: `${part * 100}%` }} />
        ))}
      </div>
      {labelled && (
        <dl className="mt-3 grid gap-2 text-body-sm sm:grid-cols-3">
          {[
            ['Không bay', `dưới ${scoreText(degraded)}`],
            ['Bay có điều kiện', `${scoreText(degraded)} đến dưới ${scoreText(fly)}`],
            ['Có thể bay', `từ ${scoreText(fly)}`],
          ].map(([label, range]) => (
            <div key={label}>
              <dt className="font-semibold">{label}</dt>
              <dd className="text-on-surface-variant">{range}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  )
}

export function PolicyHistory({ changes, className }: { changes: PolicyChange[]; className?: string }) {
  return (
    <Panel title="Lịch sử thay đổi" className={className} aside={changes.length > 0 && `${changes.length} lần`}>
      {changes.length ? (
        <ul className="divide-y divide-outline-variant">
          {changes.map((change, index) => (
            <li key={index} className="px-5 py-4">
              <strong className="block font-semibold">
                {change.title} · v{change.version}
              </strong>
              <span className="block text-body-sm">{change.text}</span>
              {change.reason && <span className="block text-body-sm">Lý do: {change.reason}</span>}
              <small className="block text-body-sm text-on-surface-variant">
                {change.actor} · {formatMoment(change.at)}
              </small>
            </li>
          ))}
        </ul>
      ) : (
        <p className="p-5 text-body-sm text-on-surface-variant">Chưa thay đổi lần nào.</p>
      )}
    </Panel>
  )
}

/** Nhắc nội dung đề xuất khi mở màn sửa từ một trường hợp rà soát. */
export function ProposalNotice({ item }: { item: OverrideCase | undefined }) {
  if (!item?.review) return null
  return (
    <Notice title={`Đề xuất từ ${item.code}`}>
      {item.review.proposal} ({item.review.actor}). Lưu xong, đề xuất này được đánh dấu đã xử lý.
    </Notice>
  )
}
