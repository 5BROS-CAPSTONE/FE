import { Link } from 'react-router-dom'
import EmptyState from '@/components/ui/EmptyState'
import Icon from '@/components/ui/Icon'
import MetricCard from '@/components/ui/MetricCard'
import Panel from '@/components/ui/Panel'
import { staffPaths } from '@/features/manager/paths'
import { dssLabels, openProposals } from '@/features/manager/reports'
import ActionCard from '@/features/requests/components/ActionCard'
import { formatDay, formatMoment } from '@/features/requests/dates'
import { missionTypeLabels } from '@/features/requests/labels'
import { useRequests } from '@/features/requests/requestsContext'
import { expertItems } from '../expertItems'
import { awaitsOpinion, expertTickets } from '../expertTickets'
import { expertPaths } from '../paths'

const maxCards = 6
const maxRows = 4

export default function ExpertHomePage() {
  const { data, userName } = useRequests()
  const { rules, changes } = data.policy
  const items = expertItems(data, userName)
  const waiting = expertTickets(data, userName).filter((ticket) => awaitsOpinion(ticket, userName)).length
  const cases = data.overrides.toSorted((a, b) => Number(!!a.review) - Number(!!b.review) || b.day.localeCompare(a.day))
  const pathOf = (kind: string, code: string) =>
    kind === 'rule' ? expertPaths.rule(code) : kind === 'threshold' ? expertPaths.threshold(code) : expertPaths.actions
  return (
    <>
      <section className="customer-hero">
        <img src="/images/terraces-detail.webp" alt="" />
        <div className="min-w-0">
          <h1>Xin chào, {userName}</h1>
          <p>{items.length ? `Có ${items.length} việc cần bạn xử lý.` : 'Không có việc nào đang chờ bạn.'}</p>
        </div>
        <Link to={expertPaths.rules} className="site-button site-button--lime">
          <Icon name="shield" size={20} />
          Luật an toàn
        </Link>
      </section>
      <section className="home-metrics" aria-label="Số liệu nhanh">
        <MetricCard label="Phiếu chờ ý kiến" value={waiting} to={`${expertPaths.tickets}?nhom=cho`} />
        <MetricCard
          label="Chưa rà soát"
          value={cases.filter((item) => !item.review).length}
          to={staffPaths.overrides}
        />
        <MetricCard
          label="Đề xuất chưa trả lời"
          value={openProposals(data).length}
          to={`${staffPaths.overrides}?nhom=de-xuat`}
        />
        <MetricCard
          label="Luật đang bật"
          value={`${rules.filter((rule) => rule.enabled).length}/${rules.length}`}
          to={expertPaths.rules}
        />
      </section>
      <section className="mb-8" aria-labelledby="home-action-title">
        <h2 id="home-action-title" className="mb-3 text-title-lg">
          Cần tôi làm
        </h2>
        {items.length ? (
          <div className="grid gap-4 md:grid-cols-2 md:[&>:last-child:nth-child(odd)]:col-span-2">
            {items.slice(0, maxCards).map((item) => (
              <ActionCard key={item.code} item={item} />
            ))}
          </div>
        ) : (
          <EmptyState icon="task_alt" title="Không có việc nào đang chờ bạn" />
        )}
      </section>
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="Chính sách vừa thay đổi" className="h-full">
          <ul className="divide-y divide-outline-variant">
            {changes.slice(0, maxRows).map((change, index) => (
              <li key={index}>
                <Link to={pathOf(change.kind, change.code)} className="block px-5 py-4 hover:bg-surface-container-low">
                  <strong className="block font-semibold">
                    {change.title} · {change.code}
                  </strong>
                  <span className="block text-body-sm">{change.text}</span>
                  <small className="block text-body-sm text-on-surface-variant">
                    {change.actor} · {formatMoment(change.at)}
                  </small>
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel title="Rà soát override" className="h-full" aside={<Link to={staffPaths.overrides}>Xem tất cả</Link>}>
          <ul className="divide-y divide-outline-variant">
            {cases.slice(0, maxRows).map((item) => (
              <li key={item.code}>
                <Link to={staffPaths.override(item.code)} className="block px-5 py-4 hover:bg-surface-container-low">
                  <strong className="block font-semibold">
                    {missionTypeLabels[item.type]} · {item.fieldName}
                  </strong>
                  <span className="block text-body-sm">
                    DSS: {dssLabels[item.recommended]}. Thực tế: {item.decided}.
                  </span>
                  <small className="block text-body-sm text-on-surface-variant">
                    {item.code} · {formatDay(item.day)}
                  </small>
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </>
  )
}
