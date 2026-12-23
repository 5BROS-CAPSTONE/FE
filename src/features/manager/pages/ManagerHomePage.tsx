import { Link } from 'react-router-dom'
import EmptyState from '@/components/ui/EmptyState'
import Icon from '@/components/ui/Icon'
import MetricCard from '@/components/ui/MetricCard'
import Panel from '@/components/ui/Panel'
import ActionCard from '@/features/requests/components/ActionCard'
import FlightList from '@/features/requests/components/FlightList'
import TicketRow from '@/features/requests/components/TicketRow'
import { vnDate } from '@/features/requests/dates'
import { flightStatusLabels, flightStatusTones } from '@/features/requests/labels'
import { useRequests } from '@/features/requests/requestsContext'
import { fieldName } from '../common'
import { staffPaths } from '../paths'
import { allLogs } from '../planning'
import { staffItems } from '../staffItems'

const maxCards = 6
const maxRows = 4

export default function ManagerHomePage() {
  const { data, userName } = useRequests()
  const items = staffItems(data, userName)
  const action = items.filter((item) => item.group === 'action')
  const waiting = items.filter((item) => item.group === 'waiting')
  const today = vnDate(new Date())
  const flights = allLogs(data)
    .filter(({ log }) => log.status === 'IN_FLIGHT' || (log.status === 'PLANNED' && log.date >= today))
    .toSorted((a, b) => `${a.log.date} ${a.log.start}`.localeCompare(`${b.log.date} ${b.log.start}`))
  const flying = flights.filter(({ log }) => log.status === 'IN_FLIGHT').length
  return (
    <>
      <section className="customer-hero">
        <img src="/images/terraces-detail.webp" alt="" />
        <div className="min-w-0">
          <h1>Xin chào, {userName}</h1>
          <p>{action.length ? `Bạn có ${action.length} việc cần xử lý.` : 'Không có phiếu nào đang chờ bạn.'}</p>
        </div>
        <Link to={staffPaths.planning} className="site-button site-button--lime">
          <Icon name="calendar_month" size={20} />
          Lịch và kế hoạch bay
        </Link>
      </section>
      <section className="home-metrics" aria-label="Số liệu nhanh">
        <MetricCard label="Cần tôi xử lý" value={action.length} to="#home-action" />
        <MetricCard label="Đang theo dõi" value={waiting.length} to="#home-working" />
        <MetricCard label="Chuyến sắp bay" value={flights.length - flying} to={staffPaths.planning} />
        <MetricCard label="Đang bay" value={flying} to={`${staffPaths.logs}?trangThai=IN_FLIGHT`} />
      </section>
      <section id="home-action" className="mb-8" aria-labelledby="home-action-title">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 id="home-action-title" className="text-title-lg">
            Cần tôi xử lý
          </h2>
          {action.length > maxCards && (
            <span className="text-body-sm text-on-surface-variant">
              Mới nhất {maxCards}/{action.length} ·{' '}
              <Link to={staffPaths.missionTickets} className="font-semibold text-primary underline underline-offset-4">
                Phiếu nhiệm vụ
              </Link>{' '}
              ·{' '}
              <Link to={staffPaths.fieldTickets} className="font-semibold text-primary underline underline-offset-4">
                Phiếu cánh đồng
              </Link>
            </span>
          )}
        </div>
        {action.length ? (
          <div className="grid gap-4 md:grid-cols-2">
            {action.slice(0, maxCards).map((item) => (
              <ActionCard key={item.code} item={item} />
            ))}
          </div>
        ) : (
          <EmptyState icon="task_alt" title="Không có việc nào đang chờ bạn" />
        )}
      </section>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div id="home-working" className="min-w-0">
          <Panel
            title="Đang theo dõi"
            className="h-full"
            aside={<Link to={`${staffPaths.missionTickets}?nhom=waiting`}>Xem tất cả</Link>}
          >
            {waiting.length ? (
              <div className="ticket-rows">
                {waiting.slice(0, maxRows).map((item) => (
                  <TicketRow key={item.code} item={item} compact />
                ))}
              </div>
            ) : (
              <p className="p-5 text-sm text-on-surface-variant">Không có phiếu nào đang chờ khách hoặc chờ bay.</p>
            )}
          </Panel>
        </div>
        <Panel title="Lịch bay" className="h-full" aside={<Link to={staffPaths.planning}>Xem lịch</Link>}>
          {flights.length ? (
            <FlightList
              flights={flights.slice(0, 3).map(({ ticket, log }) => ({
                code: ticket.code,
                title: ticket.title,
                date: log.date,
                shift: `${log.start}–${log.end} · ${log.operator}`,
                fieldName: fieldName(data, ticket.terms.fieldId),
                state: { label: flightStatusLabels[log.status], tone: flightStatusTones[log.status] },
                to: staffPaths.log(ticket.code, log.number),
              }))}
            />
          ) : (
            <p className="p-5 text-sm text-on-surface-variant">Chưa có chuyến bay nào từ hôm nay trở đi.</p>
          )}
        </Panel>
      </div>
    </>
  )
}
