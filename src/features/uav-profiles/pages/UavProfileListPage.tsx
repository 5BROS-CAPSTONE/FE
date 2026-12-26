import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '@/auth/authContext'
import { Badge } from '@/components/ui/Badge'
import Button from '@/components/ui/Button'
import DataTable, { RowActions } from '@/components/ui/DataTable'
import EmptyState from '@/components/ui/EmptyState'
import Icon from '@/components/ui/Icon'
import MetricCard from '@/components/ui/MetricCard'
import PageHeading from '@/components/ui/PageHeading'
import ListFilters from '@/features/fleet/components/ListFilters'
import { activeDrones } from '@/features/fleet/fleetRules'
import { fleetPaths } from '@/features/fleet/paths'
import { useFleetWork } from '@/features/fleet/useFleetWork'
import { useListParams } from '@/features/fleet/useListParams'
import type { UavProfile } from '@/types'
import ProfileSpecDialog from '../components/ProfileSpecDialog'
import RetireProfileDialog from '../components/RetireProfileDialog'

const states = [
  { value: '', label: 'Tất cả' },
  { value: 'active', label: 'Đang hoạt động' },
  { value: 'retired', label: 'Ngưng sử dụng' },
] as const

export default function UavProfileListPage() {
  const navigate = useNavigate()
  const { can } = useAuth()
  const { fleet } = useFleetWork()
  const { get, set, clear } = useListParams()
  const [retiring, setRetiring] = useState<UavProfile | null>(null)
  const [viewing, setViewing] = useState<UavProfile | null>(null)
  const state = get('tinhTrang')
  const search = get('tim')
  const matching = fleet.profiles.filter((profile) =>
    `${profile.manufacturer} ${profile.model}`.toLowerCase().includes(search.trim().toLowerCase()),
  )
  const rows = matching.filter((profile) => !state || profile.status === state)
  const using = (profile: UavProfile) => profile.activeDroneCount ?? activeDrones(fleet, profile.id).length
  return (
    <>
      <PageHeading
        title="UAV Profile"
        subtitle="Hồ sơ thông số theo dòng drone, dùng cho luật an toàn và ước tính năng lượng."
        actions={
          can('uav-profile:create') && (
            <Button icon="add" onClick={() => navigate(fleetPaths.newProfile)}>
              Tạo UAV Profile
            </Button>
          )
        }
      />
      <section className="mb-4 grid gap-3 sm:grid-cols-2" aria-label="Số liệu nhanh">
        <MetricCard
          icon="layers"
          label="Tổng số UAV Profile"
          value={fleet.profiles.length}
          note={`${fleet.profiles.filter((profile) => profile.status === 'active').length} đang hoạt động`}
        />
        <MetricCard
          icon="flight_takeoff"
          label="Drone đang dùng các profile"
          value={fleet.profiles.reduce((total, profile) => total + using(profile), 0)}
          note="Tổng thiết bị gán profile, không tính drone đã ngưng"
        />
      </section>
      <ListFilters
        label="Lọc theo trạng thái"
        chips={states.map((item) => ({
          ...item,
          count: matching.filter((profile) => !item.value || profile.status === item.value).length,
        }))}
        value={state}
        onChip={(value) => set('tinhTrang', value)}
        search={search}
        placeholder="Tìm kiếm theo hãng hoặc model (ví dụ: Agras T20P, T25...)"
        onSearch={(value) => set('tim', value)}
      />
      {rows.length ? (
        <div className="operation-panel overflow-hidden bg-surface-container-lowest">
          <DataTable
            label="Danh sách UAV Profile"
            unit="hồ sơ"
            resetKey={`${state}|${search}`}
            rows={rows}
            keyOf={(profile) => profile.id}
            columns={[
              {
                label: 'Tên model',
                cell: (profile) => (
                  <span className="flex items-center gap-3 whitespace-nowrap">
                    <span className="ui-icon-tile ui-icon-tile--small">
                      <Icon name="precision_manufacturing" size={18} />
                    </span>
                    <Link to={fleetPaths.profile(profile.id)}>{profile.model}</Link>
                  </span>
                ),
              },
              { label: 'Hãng', cell: (profile) => profile.manufacturer },
              { label: 'Phiên bản', cell: (profile) => <Badge>v{profile.version}</Badge> },
              { label: 'Tải trọng tối đa', cell: (profile) => `${profile.maxPayloadKg} kg` },
              { label: 'Gió tối đa', cell: (profile) => `${profile.maxWindMs} m/s` },
              {
                label: 'Số pin / drone',
                cell: (profile) => (
                  <span className="inline-flex items-center gap-1 whitespace-nowrap">
                    <Icon name="battery_5_bar" size={16} className="text-primary" />
                    {profile.batteriesPerDrone} pin
                  </span>
                ),
              },
              {
                label: 'Số drone đang dùng',
                cell: (profile) =>
                  using(profile) && can('drone:read') ? (
                    <Link to={`${fleetPaths.drones}?profile=${profile.id}`}>
                      <Badge tone="info">{using(profile)} drone</Badge>
                    </Link>
                  ) : (
                    <Badge>{using(profile)} drone</Badge>
                  ),
              },
              {
                label: 'Trạng thái',
                cell: ({ status }) => (
                  <Badge tone={status === 'active' ? 'success' : 'muted'}>
                    {status === 'active' ? 'Đang hoạt động' : 'Ngưng sử dụng'}
                  </Badge>
                ),
              },
              {
                label: 'Thao tác',
                cell: (profile) => {
                  const active = profile.status === 'active'
                  return (
                    <RowActions
                      name={profile.model}
                      onView={() => setViewing(profile)}
                      onEdit={
                        active && can('uav-profile:update')
                          ? () => navigate(fleetPaths.editProfile(profile.id))
                          : undefined
                      }
                      onRetire={active && can('uav-profile:retire') ? () => setRetiring(profile) : undefined}
                    />
                  )
                },
              },
            ]}
          />
        </div>
      ) : (
        <EmptyState icon="search_off" title="Không có UAV Profile nào khớp">
          <Button variant="outline" className="mt-2" onClick={clear}>
            Xem tất cả
          </Button>
        </EmptyState>
      )}
      {viewing && (
        <ProfileSpecDialog
          profile={viewing}
          version={viewing.versions[0]}
          onClose={() => setViewing(null)}
          onOpen={() => navigate(fleetPaths.profile(viewing.id))}
        />
      )}
      {retiring && <RetireProfileDialog profile={retiring} onClose={() => setRetiring(null)} />}
    </>
  )
}
