import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import Icon from '@/components/ui/Icon'
import { maintenanceState } from '@/features/fleet/labels'
import { formatDay, vnDate } from '@/features/requests/dates'
import type { Drone, MaintenanceTicket } from '@/types'
import { calendarRange, repairBars } from '../repairCalendar'

interface RepairCalendarProps {
  drones: Drone[]
  tickets: MaintenanceTicket[]
  current?: MaintenanceTicket
  /** Drone đang xem hoặc đang mở phiếu. */
  droneId?: string
  /** Đang ghi dở thì khóa, khỏi bấm nhầm sang phiếu khác. */
  locked?: boolean
  pathOf: (ticket: MaintenanceTicket) => string
  /** Trả đường dẫn mở phiếu, hoặc null khi drone này chưa bảo trì được. */
  startPath?: (drone: Drone) => string | null
}

/** Lịch bảo trì: mỗi drone một hàng, mỗi lần bảo trì một thanh. */
export default function RepairCalendar({
  drones,
  tickets,
  current,
  droneId,
  locked,
  pathOf,
  startPath,
}: RepairCalendarProps) {
  const today = vnDate(new Date())
  const scroller = useRef<HTMLDivElement>(null)
  const [last, setLast] = useState<number>()
  const { months, earlier, later, at } = calendarRange(tickets, today, current, last)
  const now = at(today)
  // Màn hẹp thì lịch rộng hơn màn: trượt tới phiếu đang chọn, không có thì về phía hôm nay.
  useEffect(() => {
    const box = scroller.current
    const bar = box?.querySelector<HTMLElement>('.repair-bar[data-current]')
    if (!box) return
    const names = box.querySelector<HTMLElement>('.repair-months > span')?.offsetWidth ?? 0
    if (!bar) box.scrollLeft = box.scrollWidth
    else {
      const middle = bar.getBoundingClientRect().left - box.getBoundingClientRect().left + box.scrollLeft
      box.scrollLeft = middle - names - (box.clientWidth - names) / (bar.dataset.label === 'before' ? 1.2 : 6)
    }
  }, [current?.id])
  return (
    <div className="repair-calendar" data-locked={locked || undefined}>
      <div ref={scroller} className="repair-scroll">
        <div className="repair-months">
          <span>
            {(earlier !== null || later !== null) && (
              <>
                <button
                  type="button"
                  aria-label="Các tháng trước"
                  disabled={earlier === null}
                  onClick={() => earlier !== null && setLast(earlier)}
                >
                  <Icon name="chevron_left" />
                </button>
                <button
                  type="button"
                  aria-label="Các tháng sau"
                  disabled={later === null}
                  onClick={() => later !== null && setLast(later)}
                >
                  <Icon name="chevron_right" />
                </button>
              </>
            )}
          </span>
          <ol>
            {months.map((month) => (
              <li key={month}>{month}</li>
            ))}
          </ol>
        </div>
        <ul className="repair-rows" aria-label="Lịch bảo trì theo drone">
          {drones.map((drone) => {
            const mine = tickets.filter((ticket) => ticket.droneId === drone.id)
            const bars = repairBars(mine, today, at)
            const start = !locked && startPath?.(drone)
            return (
              <li key={drone.id} data-current={drone.id === droneId || undefined}>
                <div>
                  <b>{drone.name}</b>
                  {start && (
                    <Link to={start} preventScrollReset aria-label={`Mở phiếu bảo trì cho ${drone.name}`}>
                      <Icon name="add" size={18} />
                    </Link>
                  )}
                </div>
                <div
                  className="repair-track"
                  style={
                    {
                      '--lanes': Math.max(1, ...bars.map((bar) => bar.lane + 1)),
                      '--months': months.length,
                    } as CSSProperties
                  }
                >
                  {now >= 0 && now <= 100 && <i aria-hidden="true" title="Hôm nay" style={{ left: `${now}%` }} />}
                  {!mine.length && <small>Chưa bảo trì lần nào</small>}
                  {bars.map(({ ticket, left, width, lane, label }) => {
                    const props = {
                      className: 'repair-bar',
                      'data-tone': maintenanceState(ticket).tone,
                      'data-label': label,
                      title: `${maintenanceState(ticket).label}: ${formatDay(ticket.startDate)} – ${
                        ticket.endDate ? formatDay(ticket.endDate) : 'nay'
                      }`,
                      style: { left: `${left}%`, width: `${width}%`, '--lane': lane } as CSSProperties,
                    }
                    const active = ticket.id === current?.id
                    return locked ? (
                      <div key={ticket.id} {...props} data-current={active || undefined}>
                        <span>{ticket.content}</span>
                      </div>
                    ) : (
                      <Link
                        key={ticket.id}
                        {...props}
                        to={pathOf(ticket)}
                        preventScrollReset
                        data-current={active || undefined}
                        aria-current={active || undefined}
                      >
                        <span>{ticket.content}</span>
                      </Link>
                    )
                  })}
                </div>
              </li>
            )
          })}
        </ul>
      </div>
    </div>
  )
}
