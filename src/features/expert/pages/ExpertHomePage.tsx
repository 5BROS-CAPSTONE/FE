import { Link } from 'react-router-dom'
import EmptyState from '@/components/ui/EmptyState'
import Icon from '@/components/ui/Icon'
import Panel from '@/components/ui/Panel'
import { Donut, Gauge } from '@/components/ui/RingCharts'
import Segmented from '@/components/ui/Segmented'
import DayColumns from '@/features/manager/components/DayColumns'
import { LiveState, OverviewTile } from '@/features/manager/components/OverviewParts'
import RankBars from '@/features/manager/components/RankBars'
import { staffPaths } from '@/features/manager/paths'
import { dssDecisions, dssLabels, openProposals } from '@/features/manager/reports'
import { useNow } from '@/features/operator/useNow'
import { formatDay, formatMoment, vnDate } from '@/features/requests/dates'
import { missionTypeLabels } from '@/features/requests/labels'
import { useRequests } from '@/features/requests/requestsContext'
import type { DssDecision, MissionType } from '@/features/requests/types'
import { useUrlChoice } from '@/hooks/useUrlFilter'
import { sampleAssessments } from '@/mocks/policy'
import { useFleet } from '@/store/fleetContext'
import { DecisionLegend, DecisionRows, ScoreHistogram } from '../components/DecisionCharts'
import { expertItems } from '../expertItems'
import { assess, countDecisions, ruleHits, scoreBins, weeklyDecisions } from '../expertOverview'
import { awaitsOpinion, expertTickets } from '../expertTickets'
import { expertPaths } from '../paths'
import { activeActions, ruleKindLabels } from '../policyRules'

const maxRows = 4
const maxRules = 5

const tones = { FLY: 'green', DEGRADED: 'amber', NO_FLY: 'red' } as const satisfies Record<DssDecision, string>

type Weeks = '4' | '8' | '12'
const ranges: { value: Weeks; label: string }[] = [
  { value: '4', label: '4 tuần' },
  { value: '8', label: '8 tuần' },
  { value: '12', label: '12 tuần' },
]
type Group = 'loai' | 'dong'
const groupings: { value: Group; label: string }[] = [
  { value: 'loai', label: 'Nhiệm vụ' },
  { value: 'dong', label: 'Dòng drone' },
]

export default function ExpertHomePage() {
  const { data, userName } = useRequests()
  const { profiles } = useFleet()
  const now = useNow(60_000)
  const [range, setRange] = useUrlChoice<Weeks>(
    'tuan',
    ranges.map((item) => item.value),
    '8',
  )
  const [grouping, setGrouping] = useUrlChoice<Group>(
    'theo',
    groupings.map((item) => item.value),
    'loai',
  )
  const { policy } = data
  const items = expertItems(data, userName)
  const waiting = expertTickets(data, userName).filter((ticket) => awaitsOpinion(ticket, userName)).length
  const proposals = openProposals(data).length
  const cases = data.overrides.toSorted((a, b) => Number(!!a.review) - Number(!!b.review) || b.day.localeCompare(a.day))
  const reviewed = cases.filter((item) => item.review).length
  const enabled = policy.rules.filter((rule) => rule.enabled)
  const sets = policy.thresholds.filter((set) => set.active).length
  const actions = activeActions(policy).length

  const weeks = Number(range)
  const rows = assess(policy, sampleAssessments(now), profiles, now, weeks)
  const totals = countDecisions(rows)
  const groups =
    grouping === 'loai'
      ? (Object.keys(missionTypeLabels) as MissionType[]).map((type) => ({
          name: missionTypeLabels[type],
          values: countDecisions(rows.filter(({ item }) => item.type === type)),
        }))
      : [...new Set(rows.map(({ item }) => item.profileId))].toSorted().map((id) => ({
          name: profiles.find((profile) => profile.id === id)?.model ?? id,
          values: countDecisions(rows.filter(({ item }) => item.profileId === id)),
        }))
  const pathOf = (kind: string, code: string) =>
    kind === 'rule' ? expertPaths.rule(code) : kind === 'threshold' ? expertPaths.threshold(code) : expertPaths.actions

  return (
    <div className="overview">
      <header className="overview-head">
        <div className="min-w-0">
          <h1>Xin chào, {userName}</h1>
          <p>{items.length ? `Có ${items.length} việc cần bạn xử lý.` : 'Không có việc nào đang chờ bạn.'}</p>
        </div>
        <LiveState />
      </header>

      <section className="overview-tiles" aria-label="Số liệu nhanh">
        <OverviewTile
          tone="main"
          icon="rate_review"
          label="Phiếu chờ ý kiến"
          value={waiting}
          note={waiting ? 'Manager đang đợi bạn trả lời' : 'Không có phiếu nào chờ bạn'}
          to={`${expertPaths.tickets}?nhom=cho`}
        />
        <OverviewTile
          tone={reviewed < cases.length ? 'warning' : undefined}
          icon="fact_check"
          label="Chưa rà soát"
          value={cases.length - reviewed}
          note="Trường hợp cần kết luận"
          to={staffPaths.overrides}
        />
        <OverviewTile
          tone={proposals ? 'warning' : undefined}
          icon="rule"
          label="Đề xuất chưa trả lời"
          value={proposals}
          note="Manager đề nghị sửa luật hoặc ngưỡng"
          to={`${staffPaths.overrides}?nhom=de-xuat`}
        />
        <OverviewTile
          icon="shield"
          label="Luật đang bật"
          value={`${enabled.length}/${policy.rules.length}`}
          note={`${enabled.filter((rule) => rule.kind === 'HARD').length} luật cứng, ${enabled.filter((rule) => rule.kind === 'SOFT').length} luật cảnh báo`}
          to={expertPaths.rules}
        />
        <OverviewTile
          icon="speed"
          label="Bộ ngưỡng đang dùng"
          value={`${sets}/${policy.thresholds.length}`}
          note="Đổi điểm của DSS thành kết quả"
          to={expertPaths.thresholds}
        />
        <OverviewTile
          icon="checklist"
          label="Hành động đang dùng"
          value={`${actions}/${policy.actions.length}`}
          note="Operator chọn khi bay có điều kiện"
          to={expertPaths.actions}
        />
      </section>

      <div className="overview-row">
        <Panel title="Cần tôi làm" className="h-full">
          {items.length ? (
            <ul className="attention-list">
              {items.map((item) => (
                <li key={item.code}>
                  <Link to={item.step.to}>
                    <Icon name={item.icon} size={22} />
                    <span>
                      <strong>{item.title}</strong>
                      <small>
                        {item.code} · {item.step.title}
                      </small>
                    </span>
                    <Icon name="chevron_right" size={20} />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState icon="task_alt" title="Không có việc nào đang chờ bạn" />
          )}
        </Panel>
        <Panel title="Tiến độ rà soát" aside={<Link to={staffPaths.overrides}>Xem tất cả</Link>}>
          {cases.length ? (
            <div className="overview-body">
              <Gauge label="Trường hợp đã rà soát" unit="đã có kết luận" done={reviewed} total={cases.length} />
            </div>
          ) : (
            <p className="overview-empty">Chưa có trường hợp nào cần rà soát.</p>
          )}
        </Panel>
      </div>

      <div className="overview-section">
        <div>
          <h2>Kết quả của DSS</h2>
          <p>Số liệu mẫu, xét theo luật và ngưỡng đang dùng. Chưa phải kết quả của DSS thật.</p>
        </div>
        <Segmented name="expert-range" label="Khoảng thời gian" options={ranges} value={range} onChange={setRange} />
      </div>
      <div className="overview-row">
        <Panel title="Kết quả theo tuần">
          <DayColumns
            stacked
            weekly
            label="Kết quả theo tuần"
            days={weeklyDecisions(rows, now, weeks)}
            series={dssDecisions.map((decision) => ({ name: dssLabels[decision], tone: tones[decision] }))}
            today={vnDate(now)}
          />
        </Panel>
        <Panel title="Tỉ lệ kết quả">
          <Donut
            label="Tỉ lệ kết quả"
            unit="đánh giá"
            parts={dssDecisions.map((decision, index) => ({
              label: dssLabels[decision],
              tone: tones[decision],
              count: totals[index],
            }))}
          />
        </Panel>
      </div>
      <div className="overview-row overview-row--halves">
        <Panel title="Điểm khả thi">
          <ScoreHistogram bins={scoreBins(rows)} />
          <DecisionLegend />
        </Panel>
        <Panel title="Luật bị vi phạm nhiều" aside={<Link to={expertPaths.rules}>Luật an toàn</Link>}>
          {enabled.length ? (
            <RankBars
              label="Luật bị vi phạm nhiều"
              items={ruleHits(policy, rows)
                .slice(0, maxRules)
                .map(({ rule, count }) => ({
                  label: rule.name,
                  value: count,
                  note: `${rule.code} · ${ruleKindLabels[rule.kind]}`,
                }))}
            />
          ) : (
            <p className="overview-empty">Không có luật nào đang bật.</p>
          )}
        </Panel>
      </div>
      <Panel title="So sánh các nhóm">
        <div className="decision-group">
          <Segmented
            name="expert-group"
            label="So sánh theo"
            options={groupings}
            value={grouping}
            onChange={setGrouping}
          />
          <DecisionLegend />
        </div>
        <DecisionRows label="Kết quả theo nhóm" groups={groups} />
      </Panel>

      <div className="overview-section">
        <h2>Gần đây</h2>
      </div>
      <div className="overview-row overview-row--halves">
        <Panel title="Chính sách vừa thay đổi" className="h-full">
          {policy.changes.length ? (
            <ol className="policy-timeline">
              {policy.changes.slice(0, maxRows).map((change, index) => (
                <li key={index}>
                  <Link to={pathOf(change.kind, change.code)}>
                    {change.title} · {change.code}
                  </Link>
                  <span>{change.text}</span>
                  <small>
                    {change.actor} · {formatMoment(change.at)}
                  </small>
                </li>
              ))}
            </ol>
          ) : (
            <p className="overview-empty">Chưa có thay đổi nào.</p>
          )}
        </Panel>
        <Panel title="Rà soát override" className="h-full" aside={<Link to={staffPaths.overrides}>Xem tất cả</Link>}>
          <ul className="attention-list">
            {cases.slice(0, maxRows).map((item) => (
              <li key={item.code}>
                <Link to={staffPaths.override(item.code)}>
                  <i className="decision-dot" data-decision={item.recommended} aria-hidden="true" />
                  <span>
                    <strong>
                      {missionTypeLabels[item.type]} · {item.fieldName}
                    </strong>
                    <small>
                      DSS: {dssLabels[item.recommended]}. Thực tế: {item.decided}.
                    </small>
                    <small>
                      {item.code} · {formatDay(item.day)}
                    </small>
                  </span>
                  <Icon name="chevron_right" size={20} />
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </div>
  )
}
