import { useEffect, useRef, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '@/auth/authContext'
import Button from '@/components/ui/Button'
import EmptyState from '@/components/ui/EmptyState'
import { Select } from '@/components/ui/FormFields'
import PageHeading from '@/components/ui/PageHeading'
import { DroneBadge } from '@/features/fleet/components/FleetBadges'
import ListFilters from '@/features/fleet/components/ListFilters'
import { attachedTo, batteryCount, currentSoh, freeSlots } from '@/features/fleet/fleetRules'
import { droneStatusLabels, unavailableLabels } from '@/features/fleet/labels'
import { fleetPaths } from '@/features/fleet/paths'
import { useFleetWork } from '@/features/fleet/useFleetWork'
import { useListParams } from '@/features/fleet/useListParams'
import type { Drone, DroneStatus } from '@/types'
import { useDroneFilter } from '../useDroneFilter'
import { useDroneFlights } from '../useDroneFlights'

interface DroneWorkspaceProps {
  current?: string
  /** Đang nhập dở thì khoá hàng drone, để không lỡ tay mất phần đã nhập. */
  editing?: boolean
  children?: ReactNode
}

const statuses = Object.keys(droneStatusLabels) as DroneStatus[]

/** Hàng drone ở trên, bên dưới là drone đang chọn: mô hình 3D cùng thông tin. */
export default function DroneWorkspace({ current, editing = false, children }: DroneWorkspaceProps) {
  const navigate = useNavigate()
  const { can } = useAuth()
  const { fleet } = useFleetWork()
  const { set, clear } = useListParams()
  const { status, profileId, search, query, matching, rows } = useDroneFilter()
  const strip = useRef<HTMLUListElement>(null)
  // Chuyển drone bằng mũi tên thì hàng drone tự trượt theo, không kéo cả trang.
  useEffect(() => {
    const box = strip.current
    const item = box?.querySelector<HTMLElement>('[data-current]')
    if (box && item) box.scrollLeft = item.offsetLeft - (box.clientWidth - item.offsetWidth) / 2
  }, [current])
  return (
    <>
      <PageHeading
        title="Danh sách drone"
        back={editing ? (current ? fleetPaths.drone(current) : fleetPaths.drones) : undefined}
        subtitle="Chọn một drone để xem trạng thái, pin và nhiệm vụ."
        actions={
          !editing &&
          can('drone:create') && (
            <Button icon="add" onClick={() => navigate(fleetPaths.newDrone)}>
              Thêm drone
            </Button>
          )
        }
      />
      <section aria-label="Danh sách drone" className="drone-picker" data-locked={editing || undefined}>
        {editing ? (
          <p>Lưu hoặc hủy để xem drone khác.</p>
        ) : (
          <ListFilters search={search} placeholder="Tìm tên hoặc serial" onSearch={(value) => set('tim', value)}>
            <div className="grid grid-cols-2 gap-3 sm:w-96">
              <Select
                id="drone-state"
                label="Lọc trạng thái"
                value={status}
                onChange={(value) => set('tinhTrang', value)}
                placeholder={`Mọi trạng thái (${matching.length})`}
                options={statuses.map((value) => ({
                  value,
                  label: `${droneStatusLabels[value]} (${matching.filter((drone) => drone.status === value).length})`,
                }))}
              />
              <Select
                id="drone-model"
                label="Lọc UAV Profile"
                value={profileId}
                onChange={(value) => set('profile', value)}
                placeholder="Mọi UAV Profile"
                options={fleet.profiles.map((profile) => ({ value: profile.id, label: profile.model }))}
              />
            </div>
            {query && (
              <Button variant="outline" icon="restart_alt" onClick={clear}>
                Đặt lại bộ lọc
              </Button>
            )}
          </ListFilters>
        )}
        {rows.length ? (
          <ul ref={strip} className="drone-strip">
            {rows.map((drone) => (
              <li key={drone.id} data-current={drone.id === current || undefined} data-status={drone.status}>
                {editing ? (
                  <div>
                    <DroneCard drone={drone} />
                  </div>
                ) : (
                  <Link
                    preventScrollReset
                    to={{ pathname: fleetPaths.drone(drone.id), search: query }}
                    aria-current={drone.id === current || undefined}
                  >
                    <DroneCard drone={drone} />
                  </Link>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState icon="search_off" title={query ? 'Không có drone nào khớp' : 'Chưa có drone nào'} />
        )}
      </section>
      {children}
    </>
  )
}

/** Thẻ nhỏ đủ để chọn: tên, trạng thái, pin và việc gần nhất. */
function DroneCard({ drone }: { drone: Drone }) {
  const { fleet, getProfile } = useFleetWork()
  const flights = useDroneFlights()(drone)
  const sohs = attachedTo(fleet, drone.id).flatMap((battery) => currentSoh(battery)?.value ?? [])
  return (
    <>
      <span>
        <strong>{drone.name}</strong>
        <DroneBadge drone={drone} />
      </span>
      {drone.status === 'retired' ? (
        <small>{getProfile(drone.profileId)?.model}</small>
      ) : (
        <>
          <small>
            Pin {getProfile(drone.profileId) ? batteryCount(fleet, drone) : '—'}
            {sohs.length > 0 && ` · ${sohs.map((soh) => `${soh}%`).join(', ')}`}
          </small>
          {drone.status === 'unavailable' ? (
            <em>
              {drone.unavailableKind === 'NO_BATTERY' && !freeSlots(fleet, drone).length
                ? 'Chờ mở lại'
                : drone.unavailableKind === 'OTHER'
                  ? drone.unavailableReason
                  : unavailableLabels[drone.unavailableKind ?? 'OTHER']}
            </em>
          ) : (
            <small>{flights.length ? `${flights[0].code} · Lần ${flights[0].number}` : 'Chưa có nhiệm vụ'}</small>
          )}
        </>
      )}
    </>
  )
}
