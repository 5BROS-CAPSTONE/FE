import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import Button from '@/components/ui/Button'
import EmptyState from '@/components/ui/EmptyState'
import { inputClass } from '@/components/ui/inputClass'
import PageHeading from '@/components/ui/PageHeading'
import { fieldName } from '@/features/manager/common'
import { LogBadge } from '@/features/manager/components/LogRow'
import { useDroneResources } from '@/features/manager/useDroneResources'
import TicketNotFound from '@/features/requests/pages/TicketNotFound'
import { useRequests } from '@/features/requests/requestsContext'
import FlightView, { type FlightDraft } from '../components/FlightView'
import { dayName } from '../flightClock'
import { flightGroupLabels, flightItems, flightStages, stageOf, type FlightGroup } from '../operatorItems'
import { operatorPaths } from '../paths'
import { useNow } from '../useNow'

const groups = Object.keys(flightGroupLabels) as FlightGroup[]

/** Cả tab trong một màn: hàng chuyến bay ở trên, chuyến đang chọn ở dưới. */
export default function OperatorFlightsPage() {
  const { data, userName } = useRequests()
  const drones = useDroneResources()
  const navigate = useNavigate()
  const { code, number } = useParams()
  const [params] = useSearchParams()
  const [drafts, setDrafts] = useState<Record<string, FlightDraft>>({})
  const strip = useRef<HTMLUListElement>(null)
  const now = useNow()
  const group = groups.find((value) => value === params.get('nhom')) ?? ''
  const day = params.get('ngay') ?? ''
  const all = flightItems(data, userName, now)
  const items = all.filter((item) => (!group || item.group === group) && (!day || item.log.date === day))
  const current = all.find(({ ticket, log }) => ticket.code === code && String(log.number) === number)
  const search = new URLSearchParams(Object.entries({ nhom: group, ngay: day }).filter(([, value]) => value)).toString()

  // Trượt riêng hàng chuyến bay tới chuyến đang chọn, không kéo cả trang.
  useEffect(() => {
    const box = strip.current
    const item = box?.querySelector<HTMLElement>('[data-current]')
    if (box && item) box.scrollLeft = item.offsetLeft - (box.clientWidth - item.offsetWidth) / 2
  }, [current?.key, search])

  if (code && !current)
    return (
      <TicketNotFound backTo={operatorPaths.flights} title="Không tìm thấy chuyến bay" text="Không có chuyến bay này" />
    )
  // Ghi chuyến đầu tiên lên địa chỉ, để làm xong việc thì vẫn đứng ở chuyến đó dù thứ tự đổi.
  if (!code && items.length)
    return (
      <Navigate to={{ pathname: operatorPaths.flight(items[0].ticket.code, items[0].log.number), search }} replace />
    )

  /** Đổi bộ lọc thì giữ chuyến đang xem nếu còn khớp, không thì sang chuyến đầu tiên khớp. */
  const filter = (next: { nhom?: string; ngay?: string }) => {
    const [nhom, ngay] = [next.nhom ?? group, next.ngay ?? day]
    const kept = current && (!nhom || current.group === nhom) && (!ngay || current.log.date === ngay)
    navigate(
      {
        pathname: kept ? operatorPaths.flight(current.ticket.code, current.log.number) : operatorPaths.flights,
        search: new URLSearchParams(Object.entries({ nhom, ngay }).filter(([, value]) => value)).toString(),
      },
      { replace: true, preventScrollReset: true },
    )
  }
  return (
    <>
      <PageHeading title="Chuyến bay của tôi" subtitle="Chọn một chuyến để xem kế hoạch và làm từng bước." />
      <section aria-label="Danh sách chuyến bay" className="drone-picker">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div role="group" aria-label="Lọc theo việc" className="ui-chips">
            <button type="button" aria-pressed={!group} onClick={() => filter({ nhom: '' })}>
              Tất cả <span>{all.length}</span>
            </button>
            {groups.map((value) => (
              <button key={value} type="button" aria-pressed={group === value} onClick={() => filter({ nhom: value })}>
                {flightGroupLabels[value]} <span>{all.filter((item) => item.group === value).length}</span>
              </button>
            ))}
          </div>
          <label className="flex items-center gap-3 text-sm">
            <span className="shrink-0">Ngày bay</span>
            <input
              type="date"
              className={inputClass()}
              value={day}
              onChange={(event) => filter({ ngay: event.target.value })}
            />
          </label>
        </div>
        {items.length ? (
          <ul ref={strip} className="drone-strip flight-strip">
            {items.map(({ key, ticket, log, group: kind }) => {
              const stage = log.status === 'CANCELLED' ? 0 : stageOf(ticket, log, now)
              return (
                <li key={key} data-current={key === current?.key || undefined}>
                  <Link
                    preventScrollReset
                    to={{ pathname: operatorPaths.flight(ticket.code, log.number), search }}
                    aria-current={key === current?.key || undefined}
                  >
                    <span>
                      <strong>
                        {dayName(log.date, now)} · {log.start}
                      </strong>
                      <LogBadge ticket={ticket} log={log} />
                    </span>
                    <b>{ticket.title}</b>
                    <small>
                      {drones.find((drone) => drone.id === log.droneId)?.name ?? log.droneId} ·{' '}
                      {fieldName(data, ticket.terms.fieldId)}
                    </small>
                    <i aria-hidden="true">
                      {flightStages.map((name, index) => (
                        <i
                          key={name}
                          data-done={index < stage || undefined}
                          data-now={(kind === 'action' && index === stage) || undefined}
                        />
                      ))}
                    </i>
                  </Link>
                </li>
              )
            })}
          </ul>
        ) : (
          <EmptyState
            icon="event_busy"
            title={group || day ? 'Không có chuyến bay nào khớp' : 'Bạn chưa được giao chuyến nào'}
          >
            {(group || day) && (
              <Button variant="outline" className="mt-2" onClick={() => filter({ nhom: '', ngay: '' })}>
                Xem tất cả chuyến bay
              </Button>
            )}
          </EmptyState>
        )}
      </section>
      {current && (
        <FlightView
          key={current.key}
          ticket={current.ticket}
          log={current.log}
          draft={drafts[current.key] ?? {}}
          onDraft={(draft) => setDrafts((all) => ({ ...all, [current.key]: draft }))}
        />
      )}
    </>
  )
}
