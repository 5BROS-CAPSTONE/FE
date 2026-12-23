import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '@/auth/authContext'
import Button from '@/components/ui/Button'
import DataTable, { RowActions } from '@/components/ui/DataTable'
import EmptyState from '@/components/ui/EmptyState'
import { Select } from '@/components/ui/FormFields'
import MetricCard from '@/components/ui/MetricCard'
import PageHeading from '@/components/ui/PageHeading'
import { DroneBadge } from '@/features/fleet/components/FleetBadges'
import ListFilters from '@/features/fleet/components/ListFilters'
import { batteryCount, profileLabel } from '@/features/fleet/fleetRules'
import { formatDay } from '@/features/requests/dates'
import { droneStatusLabels, unavailableLabels } from '@/features/fleet/labels'
import { fleetPaths } from '@/features/fleet/paths'
import { useFleetWork } from '@/features/fleet/useFleetWork'
import { useListParams } from '@/features/fleet/useListParams'
import { staffPaths } from '@/features/manager/paths'
import { flightStatusLabels } from '@/features/requests/labels'
import type { Drone, DroneStatus } from '@/types'
import DroneActionDialog, { type DroneAction } from '../components/DroneActionDialog'
import { useDroneMenu } from '../useDroneMenu'

const noStation = 'none'
const statuses = Object.keys(droneStatusLabels) as DroneStatus[]

export default function DroneListPage() {
  const navigate = useNavigate()
  const { can, session } = useAuth()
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
  const manager = !!session?.user.roles.includes('MANAGER')
  const editable = (drone: Drone) => can('drone:update') && drone.status !== 'retired'
  return (
    <>
      <PageHeading
        title="Danh sách drone"
        subtitle="Quản lý từng drone vật lý thuộc các UAV Profile."
        actions={
          can('drone:create') && (
            <Button icon="add" onClick={() => navigate(fleetPaths.newDrone)}>
              Thêm drone
            </Button>
          )
        }
      />
      <section className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Số drone theo trạng thái">
        {statuses.map((value) => (
          <MetricCard
            key={value}
            label={droneStatusLabels[value]}
            value={matching.filter((drone) => drone.status === value).length}
            selected={status === value}
            onClick={() => set('tinhTrang', status === value ? '' : value)}
          />
        ))}
      </section>
      <ListFilters search={search} placeholder="Tìm tên hoặc serial..." onSearch={(value) => set('tim', value)}>
        <div className="grid gap-3 sm:grid-cols-3">
          <Select
            id="drone-status"
            label="Trạng thái"
            value={status}
            onChange={(value) => set('tinhTrang', value)}
            placeholder="Trạng thái: Tất cả"
            options={statuses.map((value) => ({ value, label: droneStatusLabels[value] }))}
          />
          <Select
            id="drone-profile"
            label="UAV Profile"
            value={profileId}
            onChange={(value) => set('profile', value)}
            placeholder="UAV Profile: Tất cả"
            options={fleet.profiles.map((profile) => ({ value: profile.id, label: profile.model }))}
          />
          <Select
            id="drone-station"
            label="Trạm gốc"
            value={stationId}
            onChange={(value) => set('tram', value)}
            placeholder="Trạm gốc: Tất cả"
            options={[
              ...requests.stations.map((station) => ({ value: station.id, label: station.name })),
              { value: noStation, label: 'Chưa gán trạm' },
            ]}
          />
        </div>
        <Button variant="outline" icon="restart_alt" onClick={clear}>
          Đặt lại bộ lọc
        </Button>
      </ListFilters>
      {rows.length ? (
        <div className="operation-panel overflow-hidden bg-surface-container-lowest">
          <DataTable
            label="Danh sách drone"
            unit="drone"
            resetKey={[status, profileId, stationId, search].join('|')}
            rows={rows}
            keyOf={(drone) => drone.id}
            columns={[
              { label: 'Tên drone', cell: (drone) => <Link to={fleetPaths.drone(drone.id)}>{drone.name}</Link> },
              { label: 'Serial', cell: (drone) => drone.serial },
              {
                label: 'UAV Profile',
                cell: (drone) => {
                  const profile = getProfile(drone.profileId)
                  return profile ? profileLabel(profile) : '—'
                },
              },
              {
                label: 'Trạm gốc',
                cell: (drone) => {
                  const station = requests.stations.find((item) => item.id === requests.droneStations[drone.id])
                  if (!station) return 'Chưa gán'
                  return (
                    <>
                      {manager ? <Link to={staffPaths.station(station.id)}>{station.name}</Link> : station.name}
                      <small>{station.id}</small>
                    </>
                  )
                },
              },
              { label: 'Pin đang gắn', cell: (drone) => batteryCount(fleet, drone) },
              {
                label: 'Trạng thái',
                cell: (drone) => (
                  <>
                    <DroneBadge drone={drone} />
                    {drone.status === 'unavailable' && (
                      <small>
                        {drone.unavailableKind === 'OTHER'
                          ? drone.unavailableReason
                          : unavailableLabels[drone.unavailableKind ?? 'OTHER']}
                      </small>
                    )}
                  </>
                ),
              },
              {
                label: 'Nhiệm vụ đang giữ chỗ',
                cell: (drone) => {
                  const flights = held(drone.id)
                  if (!flights.length) return '—'
                  const { ticket, log } = flights[0]
                  return (
                    <>
                      <span className="whitespace-nowrap">
                        {ticket.code} · Lần {log.number}
                      </span>
                      <small>
                        {formatDay(log.date)}, {log.start} · {flightStatusLabels[log.status]}
                      </small>
                      {flights.length > 1 && (
                        <small>
                          <Link to={fleetPaths.drone(drone.id)}>và {flights.length - 1} nhiệm vụ khác</Link>
                        </small>
                      )}
                    </>
                  )
                },
              },
              {
                label: 'Thao tác',
                cell: (drone) => (
                  <RowActions
                    name={drone.name}
                    view={fleetPaths.drone(drone.id)}
                    onEdit={editable(drone) ? () => navigate(fleetPaths.editDrone(drone.id)) : undefined}
                    menu={menuOf(drone)}
                  />
                ),
              },
            ]}
          />
        </div>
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
