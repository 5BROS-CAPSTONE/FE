import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '@/auth/authContext'
import { Badge } from '@/components/ui/Badge'
import Button from '@/components/ui/Button'
import ChoiceCards from '@/components/ui/ChoiceCards'
import DataTable from '@/components/ui/DataTable'
import { Field, Select } from '@/components/ui/FormFields'
import { inputClass } from '@/components/ui/inputClass'
import Notice from '@/components/ui/Notice'
import PageHeading from '@/components/ui/PageHeading'
import Panel from '@/components/ui/Panel'
import { FactRows, Facts, ReasonDialog } from '@/features/requests/components/TicketParts'
import { formatDay, formatMoment } from '@/features/requests/dates'
import { missionTypeLabels } from '@/features/requests/labels'
import { expertPaths } from '@/features/expert/paths'
import TicketNotFound from '@/features/requests/pages/TicketNotFound'
import { useRequests } from '@/features/requests/requestsContext'
import { problemOf } from '@/features/requests/ticketRules'
import type { OverrideCase } from '@/features/requests/types'
import { staffPaths } from '../paths'
import {
  answerProposal,
  conclusionLabels,
  dssLabels,
  needsProposal,
  reviewOverride,
  type ReviewInput,
} from '../reports'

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
                  ['Bộ ngưỡng đã dùng', `${item.threshold.code}, v${item.threshold.version}`],
                  ['Quyết định của Manager', item.decided],
                  ['Lý do của Manager', item.reason],
                  ['Kết quả bay', item.outcome],
                  ['Nhãn thực tế', item.label ?? 'Chưa có nhãn'],
                ]}
              />
            </div>
          </Panel>
          <Panel title="Các luật đã kiểm tra">
            <DataTable
              label="Các luật đã kiểm tra"
              rows={item.rules}
              keyOf={(rule) => rule.code}
              columns={[
                {
                  label: 'Luật',
                  cell: (rule) => (
                    <>
                      {rule.name}
                      <small>{rule.code}</small>
                    </>
                  ),
                },
                {
                  label: 'Kết quả',
                  cell: (rule) => (
                    <Badge tone={rule.passed ? 'success' : 'danger'}>{rule.passed ? 'Đạt' : 'Vi phạm'}</Badge>
                  ),
                },
                { label: 'Chi tiết', cell: (rule) => rule.detail },
              ]}
            />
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
                        ] as [string, string][])
                      : []),
                    ...(review.threshold ? ([['Bộ ngưỡng liên quan', review.threshold]] as [string, string][]) : []),
                    ...(review.proposal ? ([['Đề xuất', review.proposal]] as [string, string][]) : []),
                    ['Người rà soát', `${review.actor} · ${formatMoment(review.at)}`],
                  ]}
                />
              </div>
              {review.proposal && <ProposalAnswer item={item} review={review} />}
            </Panel>
          ) : (
            <ReviewForm item={item} />
          )}
        </div>
        <aside className="space-y-5">
          <Panel title="Số liệu lúc đánh giá">
            <div className="p-5">
              <FactRows items={item.inputs} />
            </div>
          </Panel>
          <OtherCases current={item.code} />
        </aside>
      </div>
    </>
  )
}

/** Các trường hợp còn lại, để rà soát lần lượt mà không phải quay về danh sách. */
function OtherCases({ current }: { current: string }) {
  const { data } = useRequests()
  const cases = data.overrides.filter((item) => !item.review && item.code !== current)
  if (!cases.length) return null
  return (
    <Panel title="Chưa rà soát" aside={`${cases.length} trường hợp`}>
      <ul className="divide-y divide-outline-variant">
        {cases.map((item) => (
          <li key={item.code}>
            <Link to={staffPaths.override(item.code)} className="block px-5 py-3 hover:bg-surface-container-low">
              <strong className="block font-semibold">
                {item.code} · {formatDay(item.day)}
              </strong>
              <span className="block text-body-sm text-on-surface-variant">
                {dssLabels[item.recommended]} → {item.decided}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </Panel>
  )
}

/** Expert xem đề xuất rồi sửa chính sách hoặc giữ nguyên; người khác chỉ thấy kết quả. */
function ProposalAnswer({ item, review }: { item: OverrideCase; review: NonNullable<OverrideCase['review']> }) {
  const { session } = useAuth()
  const { run } = useRequests()
  const navigate = useNavigate()
  const [declining, setDeclining] = useState(false)
  const { handled } = review
  if (handled)
    return (
      <div className="border-t border-outline-variant p-5">
        <Notice tone={handled.changed ? 'success' : 'info'} className="">
          <strong className="font-semibold">{handled.changed ? 'Đã sửa chính sách' : 'Giữ nguyên chính sách'}:</strong>{' '}
          {handled.note} {handled.actor} · {formatMoment(handled.at)}
        </Notice>
      </div>
    )
  if (!session?.user.roles.includes('EXPERT'))
    return (
      <div className="border-t border-outline-variant p-5">
        <Notice className="">Đề xuất đang chờ Expert xem. Bạn sẽ nhận thông báo khi có trả lời.</Notice>
      </div>
    )
  return (
    <div className="flex flex-wrap gap-3 border-t border-outline-variant p-5">
      <Button
        icon="edit"
        onClick={() =>
          navigate(
            review.conclusion === 'RULE_ISSUE'
              ? expertPaths.editRule(review.rule, item.code)
              : expertPaths.threshold(review.threshold, item.code),
          )
        }
      >
        {review.conclusion === 'RULE_ISSUE' ? `Sửa luật ${review.rule}` : `Sửa bộ ngưỡng ${review.threshold}`}
      </Button>
      <Button variant="outline" onClick={() => setDeclining(true)}>
        Không cần sửa
      </Button>
      {declining && (
        <ReasonDialog
          title="Giữ nguyên chính sách?"
          description="Người đề xuất sẽ nhận được lý do này."
          label="Lý do giữ nguyên"
          confirm="Giữ nguyên"
          onClose={() => setDeclining(false)}
          onConfirm={(text) =>
            problemOf(
              run((draft, actor) => answerProposal(draft, actor, item.code, false, text), 'Đã trả lời đề xuất.'),
            )
          }
        />
      )}
    </div>
  )
}

const conclusionOptions = [
  {
    value: 'REASONABLE',
    label: conclusionLabels.REASONABLE,
    hint: 'Quyết định đúng, không cần sửa gì',
    icon: 'task_alt',
  },
  {
    value: 'RULE_ISSUE',
    label: conclusionLabels.RULE_ISSUE,
    hint: 'Đề xuất Expert xem lại một luật',
    icon: 'rule',
  },
  {
    value: 'THRESHOLD_ISSUE',
    label: conclusionLabels.THRESHOLD_ISSUE,
    hint: 'Đề xuất Expert xem lại bộ ngưỡng',
    icon: 'tune',
  },
  {
    value: 'OPERATOR_ISSUE',
    label: conclusionLabels.OPERATOR_ISSUE,
    hint: 'Luật đúng, thao tác chưa đúng',
    icon: 'person_alert',
  },
] as const satisfies { value: keyof typeof conclusionLabels; label: string; hint: string; icon: string }[]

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
          <ChoiceCards
            name="review-conclusion"
            label="Kết luận"
            value={input.conclusion}
            options={conclusionOptions}
            onChange={(conclusion) => change({ conclusion })}
          />
        </Field>
        {needsProposal(input.conclusion) && (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Luật liên quan" htmlFor="review-rule" required={input.conclusion === 'RULE_ISSUE'}>
                <Select
                  id="review-rule"
                  value={input.rule}
                  placeholder={input.conclusion === 'RULE_ISSUE' ? 'Chọn luật' : 'Không có'}
                  options={item.rules.map((rule) => ({ value: rule.code, label: `${rule.code} · ${rule.name}` }))}
                  onChange={(rule) => change({ rule })}
                />
              </Field>
              <Field
                label="Bộ ngưỡng liên quan"
                htmlFor="review-threshold"
                required={input.conclusion === 'THRESHOLD_ISSUE'}
              >
                <Select
                  id="review-threshold"
                  value={input.conclusion === 'THRESHOLD_ISSUE' ? item.threshold.code : (input.threshold ?? '')}
                  disabled={input.conclusion === 'THRESHOLD_ISSUE'}
                  placeholder="Không có"
                  options={[{ value: item.threshold.code, label: `${item.threshold.code} v${item.threshold.version}` }]}
                  onChange={(threshold) => change({ threshold })}
                />
              </Field>
            </div>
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
