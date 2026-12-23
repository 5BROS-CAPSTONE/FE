import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { Badge } from '@/components/ui/Badge'
import Button from '@/components/ui/Button'
import { Field, Select } from '@/components/ui/FormFields'
import { inputClass } from '@/components/ui/inputClass'
import Notice from '@/components/ui/Notice'
import PageHeading from '@/components/ui/PageHeading'
import Panel from '@/components/ui/Panel'
import { FactRows, Facts } from '@/features/requests/components/TicketParts'
import { formatDay, formatMoment } from '@/features/requests/dates'
import { missionTypeLabels } from '@/features/requests/labels'
import TicketNotFound from '@/features/requests/pages/TicketNotFound'
import { useRequests } from '@/features/requests/requestsContext'
import type { OverrideCase, ReviewConclusion } from '@/features/requests/types'
import { staffPaths } from '../paths'
import { conclusionLabels, dssLabels, needsProposal, reviewOverride, type ReviewInput } from '../reports'

export default function OverrideReviewPage() {
  const { code } = useParams()
  const { data } = useRequests()
  const item = data.overrides.find((entry) => entry.code === code)
  if (!item) return <TicketNotFound backTo={staffPaths.overrides} text="Không có trường hợp này" />
  return <OverrideReview key={item.code} item={item} />
}

function OverrideReview({ item }: { item: OverrideCase }) {
  const { review } = item
  return (
    <>
      <PageHeading
        crumbs={[{ label: 'Rà soát override', to: '/ra-soat-override' }, { label: item.code }]}
        title={`${missionTypeLabels[item.type]} · ${item.fieldName}`}
        subtitle={`Ngày ${formatDay(item.day)} · Số liệu mẫu`}
        badge={<Badge tone={review ? 'success' : 'warning'}>{review ? 'Đã rà soát' : 'Chưa rà soát'}</Badge>}
      />
      <div className="ticket-layout">
        <div className="min-w-0 space-y-5">
          <Panel title="Khuyến nghị và quyết định">
            <div className="p-5">
              <Facts
                items={[
                  ['DSS khuyến nghị', `${dssLabels[item.recommended]} (điểm ${item.score})`],
                  ['Quyết định', item.decided],
                  ['Lý do', item.reason],
                  ['Kết quả thực tế', item.outcome],
                ]}
              />
            </div>
          </Panel>
          <Panel title="Các luật đã kiểm tra">
            <ul className="divide-y divide-outline-variant">
              {item.rules.map((rule) => (
                <li key={rule.code} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                  <span className="min-w-0">
                    <strong className="block font-semibold">{rule.name}</strong>
                    <small className="text-body-sm text-on-surface-variant">{rule.detail}</small>
                  </span>
                  <Badge tone={rule.passed ? 'success' : 'danger'}>{rule.passed ? 'Đạt' : 'Không đạt'}</Badge>
                </li>
              ))}
            </ul>
          </Panel>
          {review ? (
            <Panel title="Kết luận rà soát">
              <div className="p-5">
                <Facts
                  items={[
                    ['Kết luận', conclusionLabels[review.conclusion]],
                    ['Ghi chú', review.note],
                    ...(review.rule
                      ? ([
                          ['Luật liên quan', item.rules.find((rule) => rule.code === review.rule)?.name ?? review.rule],
                          ['Đề xuất', review.proposal],
                        ] as [string, string][])
                      : []),
                    ['Người rà soát', `${review.actor} · ${formatMoment(review.at)}`],
                  ]}
                />
              </div>
            </Panel>
          ) : (
            <ReviewForm item={item} />
          )}
        </div>
        <Panel title="Số liệu lúc đánh giá">
          <div className="p-5">
            <FactRows items={item.inputs} />
          </div>
        </Panel>
      </div>
    </>
  )
}

function ReviewForm({ item }: { item: OverrideCase }) {
  const { run } = useRequests()
  const [input, setInput] = useState<ReviewInput>({ conclusion: null, note: '', rule: '', proposal: '' })
  const [problem, setProblem] = useState('')
  const change = (patch: Partial<ReviewInput>) => {
    setInput((current) => ({ ...current, ...patch }))
    setProblem('')
  }
  return (
    <Panel title="Kết luận của bạn">
      <form
        className="space-y-5 p-5"
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          const result = run((draft, actor) => reviewOverride(draft, actor, item.code, input), 'Đã lưu kết luận.')
          if (!result.ok) setProblem(result.error)
        }}
      >
        {problem && (
          <Notice tone="error" alert className="">
            {problem}
          </Notice>
        )}
        <Field label="Kết luận" htmlFor="review-conclusion" required>
          <Select
            id="review-conclusion"
            value={input.conclusion ?? ''}
            placeholder="Chọn kết luận"
            options={Object.entries(conclusionLabels).map(([value, label]) => ({ value, label }))}
            onChange={(value) => change({ conclusion: (value || null) as ReviewConclusion | null })}
          />
        </Field>
        {needsProposal(input.conclusion) && (
          <>
            <Field label="Luật liên quan" htmlFor="review-rule" required>
              <Select
                id="review-rule"
                value={input.rule}
                placeholder="Chọn luật"
                options={item.rules.map((rule) => ({ value: rule.code, label: rule.name }))}
                onChange={(rule) => change({ rule })}
              />
            </Field>
            <Field label="Đề xuất chỉnh" htmlFor="review-proposal" required>
              <textarea
                id="review-proposal"
                className={inputClass()}
                maxLength={1000}
                value={input.proposal}
                onChange={(event) => change({ proposal: event.target.value })}
              />
            </Field>
          </>
        )}
        <Field label="Ghi chú rà soát" htmlFor="review-note" required>
          <textarea
            id="review-note"
            className={inputClass()}
            maxLength={1000}
            value={input.note}
            onChange={(event) => change({ note: event.target.value })}
          />
        </Field>
        <Button type="submit" icon="save">
          Lưu kết luận
        </Button>
      </form>
    </Panel>
  )
}
