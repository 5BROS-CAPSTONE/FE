import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '@/auth/authContext'
import Button from '@/components/ui/Button'
import EmptyState from '@/components/ui/EmptyState'
import { Select } from '@/components/ui/FormFields'
import PageHeading from '@/components/ui/PageHeading'
import { DroneBadge } from '@/features/fleet/components/FleetBadges'
import { FleetRow, FleetRows } from '@/features/fleet/components/FleetRow'
import ListFilters from '@/features/fleet/components/ListFilters'
import { attachedTo, batteryCount, profileLabel } from '@/features/fleet/fleetRules'
import { flightText } from '@/features/fleet/flightImpact'
import { droneStatusLabels, unavailableLabels } from '@/features/fleet/labels'
import { fleetPaths } from '@/features/fleet/paths'
import { useFleetWork } from '@/features/fleet/useFleetWork'
import { useListParams } from '@/features/fleet/useListParams'
import type { Drone, DroneStatus } from '@/types'
import DroneActionDialog, { type DroneAction } from '../components/DroneActionDialog'
import { useDroneMenu } from '../useDroneMenu'

const noStation = 'none'

export default function DroneListPage() {
  const navigate = useNavigate()
  const { can } = useAuth()
  const { fleet, requests, drones, held, getProfile } = useFleetWork()
  const { get, set, clear } = useListParams()
  const [pending, setPending] = useState<{ drone: Drone; action: DroneAction } | null>(null)
  const menuOf = useDroneMenu((drone, action) => setPending({ drone, action }))
  const [status, profileId, stationId, search] = [get('tinhTrang'), get('profile'), get('tram'), get('tim')]
  const keyword = search.trim().toLowerCase()
  const matching = drones.filter(
    (drone) =>
      (!profileId || drone.profileId === profileId) &&
      (!stationId || (requests.droneStations[drone.id] ?? noStation) === stationId) &&
      `${drone.name} ${drone.serial}`.toLowerCase().includes(keyword),
  )
  const rows = matching.filter((drone) => !status || drone.status === status)
  const stationName = (id: string | null | undefined) =>
    id ? (requests.stations.find((station) => station.id === id)?.name ?? id) : 'Chưa gán trạm'
  /** Giải thích nhãn trạng thái: đang bay chuyến nào, giữ cho chuyến nào, vì sao chưa dùng được. */
  const noteOf = (drone: Drone) => {
    if (drone.status === 'unavailable')
      return drone.unavailableKind === 'OTHER'
        ? (drone.unavailableReason ?? '')
        : unavailableLabels[drone.unavailableKind ?? 'OTHER']
    const flights = held(drone.id)
    const flight = flights.find(({ log }) => log.status === 'IN_FLIGHT') ?? flights[0]
    if (!flight) return ''
    if (flight.log.status === 'IN_FLIGHT') return `Nhiệm vụ ${flight.ticket.code}`
    return `Giữ cho ${flightText(flight)}${flights.length > 1 ? ` và ${flights.length - 1} chuyến khác` : ''}`
  }
  return (
    <>
      <PageHeading
        title="Danh sách drone"
        subtitle="Từng chiếc drone của đội, đang ở đâu và có bay được không."
        actions={
          can('drone:create') && (
            <Button icon="add" onClick={() => navigate(fleetPaths.newDrone)}>
              Thêm drone
            </Button>
          )
        }
      />
      <ListFilters
        label="Lọc theo trạng thái"
        chips={[
          { value: '' as const, label: 'Tất cả', count: matching.length },
          ...(Object.keys(droneStatusLabels) as DroneStatus[]).map((value) => ({
            value,
            label: droneStatusLabels[value],
            count: matching.filter((drone) => drone.status === value).length,
          })),
        ]}
        value={status}
        onChip={(value) => set('tinhTrang', value)}
        search={search}
        placeholder="Tìm theo tên hoặc serial"
        onSearch={(value) => set('tim', value)}
      >
        <div className="grid grid-cols-2 gap-3 sm:w-96">
          <Select
            id="drone-profile"
            label="Dòng drone"
            value={profileId}
            onChange={(value) => set('profile', value)}
            placeholder="Mọi dòng drone"
            options={fleet.profiles.map((profile) => ({ value: profile.id, label: profile.model }))}
          />
          <Select
            id="drone-station"
            label="Trạm gốc"
            value={stationId}
            onChange={(value) => set('tram', value)}
            placeholder="Mọi trạm"
            options={[
              ...requests.stations.map((station) => ({ value: station.id, label: station.name })),
              { value: noStation, label: 'Chưa gán trạm' },
            ]}
          />
        </div>
      </ListFilters>
      {rows.length ? (
        <FleetRows head={['Drone', 'Trạm gốc', 'Pin đang gắn', 'Trạng thái']}>
          {rows.map((drone) => {
            const profile = getProfile(drone.profileId)
            return (
              <FleetRow
                key={drone.id}
                to={fleetPaths.drone(drone.id)}
                icon="flight"
                title={drone.name}
                detail={`${profile ? profileLabel(profile) : 'Chưa rõ dòng'} · ${drone.serial}`}
                brief={`${stationName(requests.droneStations[drone.id])} · ${batteryCount(fleet, drone)} pin`}
                field={stationName(requests.droneStations[drone.id])}
                fact={
                  <>
                    {batteryCount(fleet, drone)} pin
                    <small>
                      {attachedTo(fleet, drone.id)
                        .map((battery) => battery.code)
                        .join(', ')}
                    </small>
                  </>
                }
                status={<DroneBadge drone={drone} />}
                statusNote={noteOf(drone)}
                menu={menuOf(drone)}
              />
            )
          })}
        </FleetRows>
      ) : (
        <EmptyState icon="search_off" title="Không có drone nào khớp">
          <Button variant="outline" className="mt-2" onClick={clear}>
            Xem tất cả drone
          </Button>
        </EmptyState>
      )}
      {pending && <DroneActionDialog drone={pending.drone} action={pending.action} onClose={() => setPending(null)} />}
    </>
  )
}
