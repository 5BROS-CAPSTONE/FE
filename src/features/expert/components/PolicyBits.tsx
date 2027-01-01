import { Badge } from '@/components/ui/Badge'
import Notice from '@/components/ui/Notice'
import Panel from '@/components/ui/Panel'
import { dssLabels } from '@/features/manager/reports'
import { formatMoment } from '@/features/requests/dates'
import type { DssDecision, OverrideCase } from '@/features/requests/types'
import { ruleKindLabels, scoreText } from '../policyRules'
import type { PolicyChange, RuleKind, ThresholdSet } from '../policyTypes'

export const RuleKindBadge = ({ kind }: { kind: RuleKind }) => (
  <Badge tone={kind === 'HARD' ? 'danger' : 'warning'}>{ruleKindLabels[kind]}</Badge>
)

export const OnBadge = ({ on, labels = ['Đang bật', 'Đang tắt'] }: { on: boolean; labels?: [string, string] }) => (
  <Badge tone={on ? 'success' : 'muted'}>{labels[on ? 0 : 1]}</Badge>
)

/** Thang điểm 0 đến 1 chia ba vùng; có `score` thì hiện thêm con trỏ ở điểm đó. */
export function ScoreScale({ degraded, fly, score }: Pick<ThresholdSet, 'degraded' | 'fly'> & { score?: number }) {
  const zones = [
    { decision: 'NO_FLY', from: 0, to: degraded },
    { decision: 'DEGRADED', from: degraded, to: fly },
    { decision: 'FLY', from: fly, to: 1 },
  ] as const
  const text = `Dưới ${scoreText(degraded)} không bay, từ ${scoreText(degraded)} có điều kiện, từ ${scoreText(fly)} bay`
  return (
    <div className="score-bar">
      <div role="img" aria-label={text}>
        {zones.map(({ decision, from, to }) => (
          <i
            key={decision}
            data-decision={decision}
            style={{ left: `${from * 100}%`, width: `${(to - from) * 100}%` }}
          />
        ))}
        {score !== undefined && <b style={{ left: `${score * 100}%` }} />}
      </div>
      <p aria-hidden="true">
        <span>0</span>
        {[degraded, fly].map((mark, index) => (
          <strong key={index} style={{ left: `${mark * 100}%` }}>
            {scoreText(mark)}
          </strong>
        ))}
        <span>1</span>
      </p>
    </div>
  )
}

/** Kết quả của DSS: chấm màu kèm chữ. */
export const DecisionTag = ({ decision }: { decision: DssDecision }) => (
  // Đổi key để kết quả mới hiện ra có chuyển động.
  <span key={decision} className="decision-tag" data-decision={decision}>
    {dssLabels[decision]}
  </span>
)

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
