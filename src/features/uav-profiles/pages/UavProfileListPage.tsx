import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '@/auth/authContext'
import { Badge } from '@/components/ui/Badge'
import Button from '@/components/ui/Button'
import EmptyState from '@/components/ui/EmptyState'
import PageHeading from '@/components/ui/PageHeading'
import { FleetRow, FleetRows } from '@/features/fleet/components/FleetRow'
import ListFilters from '@/features/fleet/components/ListFilters'
import { activeDrones } from '@/features/fleet/fleetRules'
import { fleetPaths } from '@/features/fleet/paths'
import { useFleetWork } from '@/features/fleet/useFleetWork'
import { useListParams } from '@/features/fleet/useListParams'
import type { UavProfile } from '@/types'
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
  const state = get('tinhTrang')
  const search = get('tim')
  const matching = fleet.profiles.filter((profile) =>
    `${profile.manufacturer} ${profile.model}`.toLowerCase().includes(search.trim().toLowerCase()),
  )
  const rows = matching.filter((profile) => !state || profile.status === state)
  return (
    <>
      <PageHeading
        title="UAV Profile"
        subtitle="Thông số của từng dòng drone, dùng để tính năng lượng và kiểm tra an toàn bay."
        actions={
          can('uav-profile:create') && (
            <Button icon="add" onClick={() => navigate(fleetPaths.newProfile)}>
              Tạo UAV Profile
            </Button>
          )
        }
      />
      <ListFilters
        label="Lọc theo trạng thái"
        chips={states.map((item) => ({
          ...item,
          count: matching.filter((profile) => !item.value || profile.status === item.value).length,
        }))}
        value={state}
        onChip={(value) => set('tinhTrang', value)}
        search={search}
        placeholder="Tìm theo hãng hoặc model"
        onSearch={(value) => set('tim', value)}
      />
      {rows.length ? (
        <FleetRows head={['Dòng drone', 'Giới hạn', 'Đang dùng', 'Trạng thái']}>
          {rows.map((profile) => (
            <FleetRow
              key={profile.id}
              to={fleetPaths.profile(profile.id)}
              icon="precision_manufacturing"
              title={profile.model}
              detail={`${profile.manufacturer} · phiên bản v${profile.version}`}
              brief={`Tải ${profile.maxPayloadKg} kg · ${activeDrones(fleet, profile.id).length} drone`}
              field={
                <>
                  Tải {profile.maxPayloadKg} kg<small>Gió đến {profile.maxWindMs} m/s</small>
                </>
              }
              fact={
                <>
                  {activeDrones(fleet, profile.id).length} drone<small>{profile.batteriesPerDrone} pin mỗi drone</small>
                </>
              }
              status={
                <Badge tone={profile.status === 'active' ? 'success' : 'muted'}>
                  {profile.status === 'active' ? 'Đang hoạt động' : 'Ngưng sử dụng'}
                </Badge>
              }
              menu={
                can('uav-profile:update') && profile.status === 'active'
                  ? [
                      { label: 'Sửa thông số', onClick: () => navigate(fleetPaths.editProfile(profile.id)) },
                      ...(can('drone:read')
                        ? [
                            {
                              label: 'Xem drone đang dùng',
                              onClick: () => navigate(`${fleetPaths.drones}?profile=${profile.id}`),
                            },
                          ]
                        : []),
                      { label: 'Ngưng sử dụng', danger: true, onClick: () => setRetiring(profile) },
                    ]
                  : undefined
              }
            />
          ))}
        </FleetRows>
      ) : (
        <EmptyState icon="search_off" title="Không có UAV Profile nào khớp">
          <Button variant="outline" className="mt-2" onClick={clear}>
            Xem tất cả
          </Button>
        </EmptyState>
      )}
      {retiring && <RetireProfileDialog profile={retiring} onClose={() => setRetiring(null)} />}
    </>
  )
}
