import { useEffect, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useUrlChoice } from '@/hooks/useUrlFilter'
import { useAuth } from '@/auth/authContext'
import EmptyState from '@/components/ui/EmptyState'
import Icon from '@/components/ui/Icon'
import Panel from '@/components/ui/Panel'
import Segmented from '@/components/ui/Segmented'
import { fleetPaths } from '@/features/fleet/paths'
import { useFleetWork } from '@/features/fleet/useFleetWork'
import { useNow } from '@/features/operator/useNow'
import FlightList from '@/features/requests/components/FlightList'
import TicketRow from '@/features/requests/components/TicketRow'
import { vnDate } from '@/features/requests/dates'
import { flightStatusLabels, flightStatusTones } from '@/features/requests/labels'
import { useRequests } from '@/features/requests/requestsContext'
import HomeWeather from '@/features/weather/HomeWeather'
import { staffWeatherPath } from '@/features/weather/paths'
import { useFleet } from '@/store/fleetContext'
import { fieldName } from '../common'
import DayColumns from '../components/DayColumns'
import RankBars from '../components/RankBars'
import SplitBar from '../components/SplitBar'
import {
  answerTimes,
  bookedFields,
  bookedShifts,
  dailyTickets,
  droneSplit,
  openByHolder,
  openBySteps,
  requestKinds,
  sentChange,
  sentOutcome,
  waitingByDay,
} from '../overview'
import { staffPaths } from '../paths'
import { allLogs } from '../planning'
import { staffItems } from '../staffItems'

const maxRows = 5
const fleetEveryMs = 30_000

type Range = '7' | '14' | '30'
const ranges: { value: Range; label: string }[] = [
  { value: '7', label: '7 ngày' },
  { value: '14', label: '14 ngày' },
  { value: '30', label: '30 ngày' },
]

/** Máy chủ chỉ báo tin về phiếu, nên đội drone phải tự hỏi lại. Tab đang ẩn thì thôi. */
function useFreshFleet() {
  const { reload } = useFleet()
  useEffect(() => {
    if (!reload) return
    const refresh = () => {
      if (document.visibilityState === 'visible') void reload()
    }
    const timer = window.setInterval(refresh, fleetEveryMs)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [reload])
}

function LiveState() {
  const { live } = useRequests()
  if (!live) return null
  const time = new Date(live.at).toLocaleTimeString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })
  return (
    <span className="overview-live" data-connected={live.connected}>
      <i aria-hidden="true" />
      {live.connected ? 'Đang cập nhật trực tiếp' : 'Đang nối lại'} · số liệu lúc {time}
    </span>
  )
}

interface TileProps {
  label: string
  value: string | number
  note: string
  icon: string
  to: string
  tone?: 'main' | 'warning'
}

function Tile({ label, value, note, icon, to, tone }: TileProps) {
  return (
    <Link to={to} className="overview-tile" data-tone={tone}>
      <span className="overview-tile-icon">
        <Icon name={icon} size={22} />
      </span>
      <span>
        <span>{label}</span>
        {/* Đổi key để số mới hiện ra có chuyển động. */}
        <strong key={value}>{value}</strong>
      </span>
      <small>{note}</small>
    </Link>
  )
}

function changeText(change: number, days: number) {
  if (!change) return `Bằng ${days} ngày trước đó`
  return `${change > 0 ? 'Nhiều hơn' : 'Ít hơn'} ${days} ngày trước đó ${Math.abs(change)} phiếu`
}

const decimal = (value: number) => value.toLocaleString('vi-VN', { maximumFractionDigits: 1 })

/** `activity` là phần hoạt động mới nhất, do cổng nhân viên đưa vào vì lấy từ nhật ký. */
export default function ManagerHomePage({ activity }: { activity?: ReactNode }) {
  const { data, userName } = useRequests()
  const { can } = useAuth()
  const { drones } = useFleetWork()
  const now = useNow(60_000)
  const [range, setRange] = useUrlChoice<Range>(
    'ngay',
    ranges.map((item) => item.value),
    '14',
  )
  useFreshFleet()

  const items = staffItems(data, userName)
  const action = items.filter((item) => item.group === 'action')
  const waiting = items.filter((item) => item.group === 'waiting')
  const withCustomer = items.filter(
    (item) => item.group !== 'done' && item.status !== 'DRAFT' && item.holder === 'Khách hàng',
  ).length
  const overdue = items.filter((item) => item.deadline === 'overdue').length
  const near = items.filter((item) => item.deadline === 'near').length

  const today = vnDate(now)
  const days = Number(range)
  const daily = dailyTickets(data, now, days)
  const [sentToday, resolvedToday] = daily.at(-1)!.values
  const outcome = sentOutcome(data, now, days)
  const backlog = waitingByDay(data, now, days)
  const waitingNow = backlog.at(-1)!.values[0]
  const kinds = requestKinds(data, now, days)
  const times = answerTimes(data, now, days)

  const steps = openBySteps(data)
  const open = steps.reduce((sum, step) => sum + step.missions + step.fields, 0)
  const holders = openByHolder(data)
  const seesDrones = can('drone:read')
  const fleet = droneSplit(drones)
  const offDrones = drones.filter((drone) => drone.status === 'unavailable')

  const activeFields = data.fields.filter((field) => field.active)
  const area = activeFields.reduce((sum, field) => sum + field.areaHa, 0)
  // Xem trước thời tiết của ruộng có ca gần nhất.
  const nextFields = bookedFields(data, now)
  const weatherFields = activeFields.toSorted((a, b) => {
    const at = (id: string) => (nextFields.includes(id) ? nextFields.indexOf(id) : Infinity)
    return at(a.id) === at(b.id) ? 0 : at(a.id) - at(b.id)
  })
  const flights = allLogs(data)
    .filter(({ log }) => log.status === 'IN_FLIGHT' || (log.status === 'PLANNED' && log.date >= today))
    .toSorted((a, b) => `${a.log.date} ${a.log.start}`.localeCompare(`${b.log.date} ${b.log.start}`))

  return (
    <div className="overview">
      <header className="overview-head">
        <div className="min-w-0">
          <h1>Xin chào, {userName}</h1>
          <p>
            {now.toLocaleDateString('vi-VN', {
              weekday: 'long',
              day: 'numeric',
              month: 'long',
              year: 'numeric',
              timeZone: 'Asia/Ho_Chi_Minh',
            })}
          </p>
        </div>
        <LiveState />
      </header>

      <section className="overview-tiles" aria-label="Số liệu nhanh">
        <Tile
          tone="main"
          icon="assignment_late"
          label="Cần tôi xử lý"
          value={action.length}
          note={action.length ? 'Phiếu đang chờ bạn' : 'Không có phiếu nào chờ bạn'}
          to="#home-action"
        />
        <Tile
          tone={overdue || near ? 'warning' : undefined}
          icon="schedule"
          label="Sát hoặc quá hạn"
          value={overdue + near}
          note={overdue || near ? `${overdue} quá hạn, ${near} sát hạn` : 'Không có phiếu nào trễ'}
          to={`${staffPaths.missionTickets}?nhom=all`}
        />
        <Tile
          icon="hourglass_top"
          label="Chờ khách"
          value={withCustomer}
          note="Khách cần trả lời hoặc xác nhận"
          to="#home-working"
        />
        <Tile
          icon="inbox"
          label="Phiếu mới hôm nay"
          value={sentToday}
          note={`${resolvedToday} phiếu có kết quả hôm nay`}
          to={`${staffPaths.missionTickets}?nhom=all`}
        />
        {seesDrones && (
          <Tile
            icon="flight"
            label="Drone sẵn sàng"
            value={`${fleet.ready}/${fleet.total}`}
            note={fleet.flying ? `${fleet.flying} đang bay` : 'Chưa có drone nào đang bay'}
            to={fleetPaths.drones}
          />
        )}
        {can('area:read') && (
          <Tile
            icon="crop_free"
            label="Cánh đồng"
            value={activeFields.length}
            note={`${decimal(area)} ha của ${new Set(activeFields.map((field) => field.customerId)).size} khách`}
            to={staffPaths.fields}
          />
        )}
      </section>

      <div className="overview-section">
        <h2>Xu hướng phiếu</h2>
        <Segmented name="overview-range" label="Khoảng ngày" options={ranges} value={range} onChange={setRange} />
      </div>
      <div className="overview-row">
        <Panel title="Phiếu theo ngày" aside={changeText(sentChange(data, now, days), days)}>
          <DayColumns
            label="Phiếu theo ngày"
            days={daily}
            series={[
              { name: 'Khách gửi', tone: 'green' },
              { name: 'Đã có kết quả', tone: 'amber' },
            ]}
            today={today}
          />
        </Panel>
        <Panel title="Phiếu đã gửi giờ ra sao" aside={`${outcome.total} phiếu`}>
          <div className="overview-body">
            <SplitBar
              label="Phiếu đã gửi giờ ra sao"
              parts={[
                { label: 'Đang mở', tone: 'blue', count: outcome.open },
                { label: 'Đã xong', tone: 'green', count: outcome.done },
                { label: 'Từ chối', tone: 'amber', count: outcome.rejected },
                { label: 'Đã hủy', tone: 'gray', count: outcome.cancelled },
              ]}
            />
          </div>
        </Panel>
      </div>
      <div className="overview-row overview-row--thirds">
        <Panel title="Phiếu chờ kết quả" aside="Cuối mỗi ngày">
          <p className="overview-figure">
            <strong>{waitingNow}</strong> phiếu đang chờ
          </p>
          <DayColumns
            line
            label="Phiếu chờ kết quả"
            days={backlog}
            series={[{ name: 'Đang chờ', tone: 'green' }]}
            today={today}
          />
        </Panel>
        <Panel title="Khách yêu cầu gì">
          {kinds.length ? (
            <RankBars label="Khách yêu cầu gì" items={kinds} />
          ) : (
            <p className="overview-empty">Chưa có phiếu nào gửi trong {days} ngày qua.</p>
          )}
        </Panel>
        <Panel title="Bao lâu có kết quả">
          {times.average === null ? (
            <p className="overview-empty">Chưa có phiếu nào có kết quả trong {days} ngày qua.</p>
          ) : (
            <>
              <p className="overview-figure">
                <strong>{decimal(times.average)}</strong> ngày, tính trung bình
              </p>
              <RankBars label="Bao lâu có kết quả" items={times.groups} />
            </>
          )}
        </Panel>
      </div>

      <div className="overview-section">
        <h2>Ngay lúc này</h2>
      </div>
      <div className="overview-row">
        <section id="home-action" className="min-w-0">
          <Panel
            title="Cần tôi xử lý"
            className="h-full"
            aside={
              action.length > maxRows ? (
                <>
                  {maxRows}/{action.length} · <Link to={staffPaths.missionTickets}>Phiếu nhiệm vụ</Link> ·{' '}
                  <Link to={staffPaths.fieldTickets}>Phiếu cánh đồng</Link>
                </>
              ) : undefined
            }
          >
            {action.length ? (
              <div className="ticket-rows">
                {action.slice(0, maxRows).map((item) => (
                  <TicketRow key={item.code} item={item} compact hint={item.step.title} />
                ))}
              </div>
            ) : (
              <EmptyState icon="task_alt" title="Không có việc nào đang chờ bạn" />
            )}
          </Panel>
        </section>
        <Panel title="Phiếu đang mở" aside={`${open} phiếu`}>
          <RankBars
            label="Phiếu đang mở"
            items={steps.map(({ label, missions, fields }) => ({
              label,
              value: missions + fields,
              note: `${missions} nhiệm vụ, ${fields} cánh đồng`,
            }))}
          />
        </Panel>
      </div>
      <div className="overview-row overview-row--thirds">
        <Panel title="Ai đang giữ phiếu">
          {holders.length ? (
            <RankBars label="Ai đang giữ phiếu" items={holders} highlight={userName} />
          ) : (
            <p className="overview-empty">Không có phiếu nào đang mở.</p>
          )}
        </Panel>
        {seesDrones && (
          <Panel title="Đội drone" aside={<Link to={fleetPaths.drones}>Xem tất cả</Link>}>
            {fleet.total ? (
              <div className="overview-body">
                <SplitBar
                  label="Đội drone"
                  parts={[
                    { label: 'Sẵn sàng', tone: 'green', count: fleet.ready },
                    { label: 'Đang bay', tone: 'blue', count: fleet.flying },
                    { label: 'Không dùng được', tone: 'amber', count: fleet.off },
                  ]}
                />
                {offDrones.length > 0 && (
                  <ul className="fleet-off">
                    {offDrones.slice(0, 3).map((drone) => (
                      <li key={drone.id}>
                        <Link to={fleetPaths.drone(drone.id)}>{drone.name}</Link>
                        <small>{drone.unavailableReason ?? 'Chưa ghi lý do'}</small>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ) : (
              <p className="overview-empty">Chưa có drone nào.</p>
            )}
          </Panel>
        )}
        <section id="home-working" className="min-w-0">
          <Panel
            title="Đang theo dõi"
            className="h-full"
            aside={<Link to={`${staffPaths.missionTickets}?nhom=all`}>Xem tất cả</Link>}
          >
            {waiting.length ? (
              <div className="ticket-rows">
                {waiting.slice(0, 3).map((item) => (
                  <TicketRow key={item.code} item={item} compact />
                ))}
              </div>
            ) : (
              <p className="overview-empty">Không có phiếu nào đang chờ khách hoặc chờ bay.</p>
            )}
          </Panel>
        </section>
      </div>

      <div className="overview-section">
        <h2>Sắp tới</h2>
      </div>
      <div className="overview-row">
        <Panel title="Ca khách đặt 7 ngày tới" aside={<Link to={staffPaths.planning}>Lịch và kế hoạch bay</Link>}>
          <DayColumns
            stacked
            label="Ca khách đặt 7 ngày tới"
            days={bookedShifts(data, now)}
            series={[
              { name: 'Ca sáng', tone: 'amber' },
              { name: 'Ca chiều', tone: 'blue' },
            ]}
            today={today}
          />
        </Panel>
        {activity}
      </div>
      {can('weather:read') && <HomeWeather fields={weatherFields} page={staffWeatherPath} />}

      {flights.length > 0 && (
        <Panel title="Lịch bay" aside={<Link to={staffPaths.planning}>Xem lịch</Link>}>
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
        </Panel>
      )}
    </div>
  )
}
