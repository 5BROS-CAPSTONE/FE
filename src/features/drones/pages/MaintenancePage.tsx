import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import Button from '@/components/ui/Button'
import EmptyState from '@/components/ui/EmptyState'
import PageHeading from '@/components/ui/PageHeading'
import ListFilters from '@/features/fleet/components/ListFilters'
import { maintenanceProblem } from '@/features/fleet/fleetRules'
import { maintenanceState } from '@/features/fleet/labels'
import { fleetPaths } from '@/features/fleet/paths'
import { useFleetWork } from '@/features/fleet/useFleetWork'
import { useListParams } from '@/features/fleet/useListParams'
import TicketNotFound from '@/features/requests/pages/TicketNotFound'
import { useReducedMotion } from '@/hooks/useMotion'
import type { MaintenanceResult, MaintenanceTicket } from '@/types'
import MaintenanceResultForm from '../components/MaintenanceResultForm'
import MaintenanceSheet from '../components/MaintenanceSheet'
import MaintenanceStartForm from '../components/MaintenanceStartForm'
import RepairCalendar from '../components/RepairCalendar'
import RepairStage from '../components/RepairStage'

const states: { value: string; result: MaintenanceResult | null }[] = [
  { value: 'dang-bao-tri', result: null },
  { value: 'hoan-thanh', result: 'DONE' },
  { value: 'chua-hoan-thanh', result: 'NOT_DONE' },
]

/** Cả tab Bảo trì trong một màn: lịch ở trên; drone 3D và phiếu đang chọn ở dưới. */
export default function MaintenancePage() {
  const navigate = useNavigate()
  const reduced = useReducedMotion()
  const { fleet, flying, drones, getDrone } = useFleetWork()
  const { get, set } = useListParams()
  const [params] = useSearchParams()
  const view = useRef<HTMLDivElement>(null)
  /** Phiếu đang ghi dở. */
  const [dirty, setDirty] = useState<string | null>(null)
  const [state, search, starting, writing] = [get('tinhTrang'), get('tim'), get('mo'), get('ghi')]
  const opened = writing || get('phieu')

  const keyword = search.trim().toLocaleLowerCase('vi')
  const nameOf = (id: string) => getDrone(id)?.name ?? id
  const matching = fleet.maintenance
    .filter((ticket) => `${ticket.content} ${nameOf(ticket.droneId)}`.toLocaleLowerCase('vi').includes(keyword))
    .toSorted((a, b) => Number(!!a.result) - Number(!!b.result) || b.startDate.localeCompare(a.startDate))
  const chosen = states.find((item) => item.value === state)
  const tickets = matching.filter((ticket) => !chosen || ticket.result === chosen.result)
  const filtered = !!chosen || !!keyword

  const ticket = starting ? undefined : opened ? fleet.maintenance.find((item) => item.id === opened) : tickets[0]
  const drone = getDrone(starting || ticket?.droneId || '')
  // Vào tab là thấy ngay phiếu đang mở kèm ô ghi kết quả, khỏi bấm thêm.
  const recording = !!ticket && !ticket.result && (!!writing || !opened)
  const locked = !!starting || (recording && dirty === ticket.id)

  // Drone đang bảo trì lên đầu, rồi tới lần bảo trì gần nhất, cuối cùng là drone chưa bảo trì lần nào.
  const orderOf = (id: string) => {
    const index = tickets.findIndex((item) => item.droneId === id)
    return index < 0 ? tickets.length : index
  }
  const rows = drones
    .filter(
      (item) =>
        tickets.some(({ droneId }) => droneId === item.id) ||
        (!chosen && item.status !== 'retired' && item.name.toLocaleLowerCase('vi').includes(keyword)),
    )
    .toSorted((a, b) => orderOf(a.id) - orderOf(b.id))

  /** Đổi phiếu đang mở mà vẫn giữ bộ lọc. */
  const pathTo = (path: string) => {
    const next = new URLSearchParams(path.split('?')[1])
    for (const name of ['tinhTrang', 'tim']) if (params.get(name)) next.set(name, params.get(name)!)
    const query = next.toString()
    return fleetPaths.maintenanceList + (query && `?${query}`)
  }
  const go = (path: string, replace = false) => navigate(pathTo(path), { preventScrollReset: true, replace })
  const pathOf = (item: MaintenanceTicket) =>
    pathTo(item.result ? fleetPaths.maintenance(item.id) : fleetPaths.maintenanceResult(item.id))

  // Chọn trên lịch mà phần phiếu đang khuất dưới màn thì cuộn tới, nhất là trên điện thoại.
  const target = starting ? 'mo' : opened
  useEffect(() => {
    const box = view.current
    if (target && box && box.getBoundingClientRect().top > window.innerHeight / 2)
      box.scrollIntoView?.({ behavior: reduced ? 'auto' : 'smooth' })
  }, [target, reduced])

  const problem = starting && drone && maintenanceProblem(fleet, drone, flying)
  if (problem || (starting && starting !== 'chon' && !drone))
    return (
      <TicketNotFound
        backTo={drone ? fleetPaths.drone(drone.id, 'bao-tri') : fleetPaths.maintenanceList}
        title={drone ? 'Chưa bắt đầu bảo trì được' : 'Không tìm thấy drone'}
        text={problem || 'Không có drone này'}
      />
    )
  if (opened && !ticket)
    return (
      <TicketNotFound
        backTo={fleetPaths.maintenanceList}
        title="Không tìm thấy phiếu bảo trì"
        text="Không có phiếu bảo trì này"
      />
    )
  return (
    <>
      <PageHeading
        title="Bảo trì"
        subtitle="Drone đang bảo trì thì không xếp lịch bay được."
        actions={
          !locked && (
            <Button icon="build" onClick={() => go(fleetPaths.newMaintenance())}>
              Bắt đầu bảo trì
            </Button>
          )
        }
      />
      {locked ? (
        <p className="repair-hint">Lưu hoặc hủy phiếu đang ghi để xem phiếu khác.</p>
      ) : (
        <div className="repair-filters">
          <ListFilters
            label="Lọc theo tình trạng"
            chips={[
              { value: '', label: 'Tất cả', count: matching.length },
              ...states.map(({ value, result }) => ({
                value,
                label: maintenanceState({ result }).label,
                count: matching.filter((item) => item.result === result).length,
              })),
            ]}
            value={state}
            onChip={(value) => set('tinhTrang', value)}
            search={search}
            placeholder="Tìm theo nội dung hoặc drone"
            onSearch={(value) => set('tim', value)}
          />
        </div>
      )}
      {rows.length ? (
        <RepairCalendar
          drones={rows}
          tickets={tickets}
          current={ticket}
          droneId={drone?.id}
          locked={locked}
          pathOf={pathOf}
          startPath={(item) =>
            maintenanceProblem(fleet, item, flying) ? null : pathTo(fleetPaths.newMaintenance(item.id))
          }
        />
      ) : (
        <EmptyState icon="search_off" title={filtered ? 'Không có phiếu bảo trì nào khớp' : 'Chưa có drone nào'}>
          {filtered && (
            <Button variant="outline" className="mt-2" onClick={() => navigate(fleetPaths.maintenanceList)}>
              Xem tất cả phiếu
            </Button>
          )}
        </EmptyState>
      )}
      {(starting || ticket) && (
        <div ref={view} className="drone-view repair-view">
          <RepairStage drone={drone} ticket={ticket} />
          {starting ? (
            <MaintenanceStartForm
              drone={drone}
              onDrone={(id) => go(fleetPaths.newMaintenance(id || undefined), true)}
              onClose={() => go(fleetPaths.maintenanceList)}
            />
          ) : (
            ticket &&
            drone && (
              <MaintenanceSheet
                key={ticket.id}
                ticket={ticket}
                droneName={drone.name}
                onWrite={() => go(fleetPaths.maintenanceResult(ticket.id))}
              >
                {recording && (
                  <MaintenanceResultForm
                    drone={drone}
                    ticket={ticket}
                    onDirty={() => setDirty(ticket.id)}
                    onClose={() => {
                      setDirty(null)
                      go(fleetPaths.maintenance(ticket.id))
                    }}
                  />
                )}
              </MaintenanceSheet>
            )
          )}
        </div>
      )}
    </>
  )
}
