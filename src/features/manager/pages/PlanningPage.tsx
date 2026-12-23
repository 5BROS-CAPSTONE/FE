import { Link, useSearchParams } from 'react-router-dom'
import EmptyState from '@/components/ui/EmptyState'
import PageHeading from '@/components/ui/PageHeading'
import Panel from '@/components/ui/Panel'
import ActionCard from '@/features/requests/components/ActionCard'
import { formatDay, vnDate } from '@/features/requests/dates'
import { useRequests } from '@/features/requests/requestsContext'
import { ticketStatusLabels } from '@/features/requests/labels'
import LogRow from '../components/LogRow'
import { managerMissionActions } from '../missionRules'
import { staffPaths } from '../paths'
import { allLogs } from '../planning'
import { staffItems } from '../staffItems'
import { useDroneResources } from '../useDroneResources'

const weekdays = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy']
const dayTitle = (date: string, today: string) =>
  `${date === today ? 'Hôm nay' : weekdays[new Date(`${date}T00:00:00Z`).getUTCDay()]}, ${formatDay(date)}`

/** Lịch bay theo ngày, phía trên là các phiếu còn thiếu lịch. */
export default function PlanningPage() {
  const { data, userName } = useRequests()
  const drones = useDroneResources()
  const [params, setParams] = useSearchParams()
  const now = new Date()
  const today = vnDate(now)
  const active = allLogs(data)
    .filter(({ log }) => log.status === 'PLANNED' || log.status === 'IN_FLIGHT')
    .toSorted((a, b) => `${a.log.date} ${a.log.start}`.localeCompare(`${b.log.date} ${b.log.start}`))
  const days = [...new Set(active.map(({ log }) => log.date))]
  const day = days.find((value) => value === params.get('ngay')) ?? ''
  const toPlan = staffItems(data, userName, 'mission').filter((item) => {
    const ticket = data.missionTickets.find((entry) => entry.code === item.code)!
    return managerMissionActions(ticket, userName).plan && item.step.to.startsWith(staffPaths.planning)
  })
  const droneName = (id: string) => drones.find((drone) => drone.id === id)?.name ?? id
  return (
    <>
      <PageHeading
        title="Lập kế hoạch bay"
        subtitle="Xếp lịch cho phiếu đã tiếp nhận và theo dõi các chuyến sắp bay."
      />
      <section className="mb-8" aria-labelledby="to-plan">
        <h2 id="to-plan" className="mb-3 text-title-lg">
          Cần lập kế hoạch
        </h2>
        {toPlan.length ? (
          <div className="grid gap-4 md:grid-cols-2">
            {toPlan.map((item) => (
              <ActionCard key={item.code} item={item} />
            ))}
          </div>
        ) : (
          <Panel title="Không còn phiếu nào thiếu lịch">
            <p className="p-5 text-sm text-on-surface-variant">
              Phiếu xuất hiện ở đây sau khi bạn tiếp nhận và phiếu ở trạng thái “{ticketStatusLabels.IN_PROGRESS}”. Xem{' '}
              <Link to={staffPaths.missionTickets} className="font-semibold text-primary underline">
                phiếu nhiệm vụ
              </Link>
              .
            </p>
          </Panel>
        )}
      </section>
      <section aria-labelledby="timetable">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 id="timetable" className="text-title-lg">
            Lịch bay
          </h2>
          {days.length > 1 && (
            <div role="group" aria-label="Lọc theo ngày" className="ui-chips">
              <button type="button" aria-pressed={!day} onClick={() => setParams({}, { replace: true })}>
                Mọi ngày
              </button>
              {days.map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={day === value}
                  onClick={() => setParams({ ngay: value }, { replace: true })}
                >
                  {value === today ? 'Hôm nay' : formatDay(value).slice(0, 5)}
                </button>
              ))}
            </div>
          )}
        </div>
        {days.length ? (
          <div className="space-y-5">
            {days
              .filter((value) => !day || value === day)
              .map((value) => {
                const logs = active.filter(({ log }) => log.date === value)
                return (
                  <Panel key={value} title={dayTitle(value, today)} aside={`${logs.length} chuyến`}>
                    <div className="ticket-rows ticket-rows--staff">
                      {logs.map(({ ticket, log }) => (
                        <LogRow
                          key={`${ticket.code}-${log.number}`}
                          ticket={ticket}
                          log={log}
                          droneName={droneName(log.droneId)}
                        />
                      ))}
                    </div>
                  </Panel>
                )
              })}
          </div>
        ) : (
          <EmptyState icon="calendar_month" title="Chưa có chuyến bay nào trong lịch" />
        )}
      </section>
    </>
  )
}
