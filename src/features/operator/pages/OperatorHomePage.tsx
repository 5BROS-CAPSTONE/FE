import { Link, useNavigate } from 'react-router-dom'
import Button from '@/components/ui/Button'
import EmptyState from '@/components/ui/EmptyState'
import Icon from '@/components/ui/Icon'
import Panel from '@/components/ui/Panel'
import { Donut } from '@/components/ui/RingCharts'
import Segmented from '@/components/ui/Segmented'
import ChartLegend from '@/components/ui/ChartLegend'
import { fieldName } from '@/features/manager/common'
import DayColumns from '@/features/manager/components/DayColumns'
import { LogBadge } from '@/features/manager/components/LogRow'
import { LiveState, OverviewTile } from '@/features/manager/components/OverviewParts'
import RankBars from '@/features/manager/components/RankBars'
import { useDroneResources } from '@/features/manager/useDroneResources'
import { formatArea } from '@/features/operations/geometry'
import FlightList from '@/features/requests/components/FlightList'
import { formatMoment, vnDate } from '@/features/requests/dates'
import { flightStatusLabels, flightStatusTones } from '@/features/requests/labels'
import { useRequests } from '@/features/requests/requestsContext'
import { useUrlChoice } from '@/hooks/useUrlFilter'
import FlightClock from '../components/FlightClock'
import FlightRoute from '../components/FlightRoute'
import { FlightAgenda, PlanBars } from '../components/OverviewCharts'
import { spell } from '../flightClock'
import { flightItems, stageOf } from '../operatorItems'
import {
  areaByType,
  countEndings,
  endedFlights,
  endings,
  flightAgenda,
  planAndActual,
  weeklyEndings,
} from '../operatorOverview'
import { operatorPaths } from '../paths'
import { useNow } from '../useNow'

const maxRecent = 3
const maxBars = 5

type Weeks = '4' | '8' | '12'
const ranges: { value: Weeks; label: string }[] = [
  { value: '4', label: '4 tuần' },
  { value: '8', label: '8 tuần' },
  { value: '12', label: '12 tuần' },
]

export default function OperatorHomePage() {
  const navigate = useNavigate()
  const { data, userName } = useRequests()
  const drones = useDroneResources()
  const now = useNow()
  const [range, setRange] = useUrlChoice<Weeks>(
    'tuan',
    ranges.map((item) => item.value),
    '8',
  )
  const droneName = (id: string) => drones.find((drone) => drone.id === id)?.name ?? id
  const items = flightItems(data, userName, now)
  const action = items.filter((item) => item.group === 'action')
  const waiting = items.filter((item) => item.group === 'waiting')
  const done = items.filter((item) => item.group === 'done')
  const next = action[0] ?? waiting[0]
  const agenda = flightAgenda(items, now)

  const weeks = Number(range)
  const ended = endedFlights(items, now, weeks)
  const counts = countEndings(ended)
  const areas = areaByType(ended)
  const plans = planAndActual(ended)
  const minutes = plans.reduce((sum, { actual }) => sum + actual, 0)
  const incidents = ended
    .flatMap((item) => (item.log.incidents ?? []).map((incident) => ({ item, incident })))
    .toSorted((a, b) => b.incident.at.localeCompare(a.incident.at))

  return (
    <div className="overview">
      <header className="overview-head">
        <div className="min-w-0">
          <h1>Xin chào, {userName}</h1>
          <p>{action.length ? `Bạn có ${action.length} chuyến cần xử lý.` : 'Không có chuyến nào đang chờ bạn.'}</p>
        </div>
        <LiveState />
      </header>

      <Panel title={next ? 'Chuyến tiếp theo' : 'Chuyến bay'}>
        {next ? (
          <div className="next-flight">
            <div>
              <div>
                <h3>{next.title}</h3>
                <LogBadge ticket={next.ticket} log={next.log} />
                <p>
                  {next.code} · {next.log.start}–{next.log.end} · {droneName(next.log.droneId)} ·{' '}
                  {fieldName(data, next.ticket.terms.fieldId)}
                </p>
              </div>
              <FlightClock log={next.log} />
            </div>
            <FlightRoute log={next.log} stage={stageOf(next.ticket, next.log, now)} />
            <div>
              <p>
                <strong>{next.step.title}</strong>
                {next.step.detail}
              </p>
              <Button
                icon="arrow_forward"
                variant={next.step.needsYou ? 'primary' : 'outline'}
                onClick={() => navigate(next.step.to)}
              >
                {next.step.cta ?? 'Xem chuyến bay'}
              </Button>
            </div>
          </div>
        ) : (
          <EmptyState icon="event_available" title="Bạn chưa có chuyến nào sắp tới" />
        )}
      </Panel>

      <section className="overview-tiles" aria-label="Số liệu nhanh">
        <OverviewTile
          tone="main"
          icon="assignment"
          label="Cần tôi làm"
          value={action.length}
          note={action.length ? 'Chuyến đang đợi bạn xử lý' : 'Không có chuyến nào đợi bạn'}
          to={`${operatorPaths.flights}?nhom=action`}
        />
        <OverviewTile
          icon="schedule"
          label="Sắp bay và đang chờ"
          value={waiting.length}
          note="Đã lên lịch hoặc chờ Manager"
          to={`${operatorPaths.flights}?nhom=waiting`}
        />
        <OverviewTile
          icon="task_alt"
          label="Đã kết thúc"
          value={done.length}
          note="Tất cả chuyến đã xong của bạn"
          to={`${operatorPaths.flights}?nhom=done`}
        />
      </section>

      <div className="overview-row">
        <Panel title="Lịch bay 7 ngày tới" className="h-full">
          {agenda.count ? (
            <>
              <FlightAgenda agenda={agenda} now={now} droneName={droneName} />
              <ChartLegend
                items={[
                  { tone: 'amber', label: 'Cần tôi làm' },
                  { tone: 'green', label: 'Sắp bay và đang chờ' },
                  { tone: 'blue', label: 'Đang bay' },
                ]}
              />
            </>
          ) : (
            <p className="overview-empty">Chưa có chuyến nào trong 7 ngày tới.</p>
          )}
        </Panel>
        <Panel title="Cần tôi làm" className="h-full">
          {action.length ? (
            <ul className="attention-list">
              {action.map((item) => (
                <li key={item.key}>
                  <Link to={item.step.to}>
                    <Icon name={item.icon} size={22} />
                    <span>
                      <strong>{item.step.title}</strong>
                      <small>
                        {item.title} · {item.code}
                      </small>
                    </span>
                    <Icon name="chevron_right" size={20} />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState icon="task_alt" title="Không có chuyến nào đang chờ bạn" />
          )}
        </Panel>
      </div>

      <div className="overview-section">
        <div>
          <h2>Kết quả bay của tôi</h2>
          <p>
            {ended.length
              ? `Đã bay ${spell(minutes)}, làm ${formatArea(areas.reduce((sum, { areaHa }) => sum + areaHa, 0))} ha.`
              : 'Chưa có chuyến nào kết thúc trong khoảng này.'}
          </p>
        </div>
        <Segmented name="operator-range" label="Khoảng thời gian" options={ranges} value={range} onChange={setRange} />
      </div>
      <div className="overview-row">
        <Panel title="Chuyến bay theo tuần">
          <DayColumns
            stacked
            weekly
            label="Chuyến bay theo tuần"
            days={weeklyEndings(ended, now, weeks)}
            series={endings.map(({ label, tone }) => ({ name: label, tone }))}
            today={vnDate(now)}
          />
        </Panel>
        <Panel title="Chuyến kết thúc thế nào">
          <Donut
            label="Chuyến kết thúc thế nào"
            unit="chuyến"
            parts={endings.map(({ label, tone }, index) => ({ label, tone, count: counts[index] }))}
          />
        </Panel>
      </div>
      <div className="overview-row overview-row--halves">
        <Panel title="Diện tích đã làm" className="h-full">
          {areas.length ? (
            <RankBars
              label="Diện tích đã làm"
              items={areas.map(({ label, areaHa, flights }) => ({
                label,
                value: areaHa,
                text: `${formatArea(areaHa)} ha`,
                note: `${flights} chuyến`,
              }))}
            />
          ) : (
            <p className="overview-empty">Chưa có chuyến nào ghi diện tích.</p>
          )}
        </Panel>
        <Panel title="Thời gian bay so với kế hoạch" className="h-full">
          {plans.length ? (
            <PlanBars rows={plans.slice(0, maxBars)} />
          ) : (
            <p className="overview-empty">Chưa có chuyến nào ghi thời gian bay.</p>
          )}
        </Panel>
      </div>
      <div className="overview-row overview-row--halves">
        <Panel
          title="Đã kết thúc gần đây"
          className="h-full"
          aside={<Link to={`${operatorPaths.flights}?nhom=done`}>Xem tất cả</Link>}
        >
          {done.length ? (
            <FlightList
              flights={done.slice(0, maxRecent).map(({ ticket, log, title, step }) => ({
                code: ticket.code,
                title,
                date: log.date,
                shift: `${log.start}–${log.end} · ${droneName(log.droneId)}`,
                fieldName: fieldName(data, ticket.terms.fieldId),
                state: { label: flightStatusLabels[log.status], tone: flightStatusTones[log.status] },
                to: step.to,
              }))}
            />
          ) : (
            <p className="overview-empty">Bạn chưa bay chuyến nào.</p>
          )}
        </Panel>
        <Panel title="Sự cố đã báo" className="h-full">
          {incidents.length ? (
            <ul className="attention-list">
              {incidents.slice(0, maxRecent).map(({ item, incident }) => (
                <li key={`${item.key}-${incident.at}`}>
                  <Link to={item.step.to}>
                    <Icon name={incident.severe ? 'error' : 'warning'} size={22} />
                    <span>
                      <strong>
                        {incident.type} · {incident.severe ? 'Nghiêm trọng' : 'Nhẹ'}
                      </strong>
                      <small>{incident.details}</small>
                      <small>
                        {item.code} · {formatMoment(incident.at)}
                      </small>
                    </span>
                    <Icon name="chevron_right" size={20} />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState icon="verified_user" title={`Không có sự cố nào trong ${weeks} tuần`} />
          )}
        </Panel>
      </div>
    </div>
  )
}
