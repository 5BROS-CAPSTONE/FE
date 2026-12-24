import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '@/auth/authContext'
import { Badge } from '@/components/ui/Badge'
import Button from '@/components/ui/Button'
import PageHeading from '@/components/ui/PageHeading'
import Panel from '@/components/ui/Panel'
import { DroneBadge } from '@/features/fleet/components/FleetBadges'
import { activeDrones } from '@/features/fleet/fleetRules'
import { fleetPaths } from '@/features/fleet/paths'
import { useFleetWork } from '@/features/fleet/useFleetWork'
import TicketNotFound from '@/features/requests/pages/TicketNotFound'
import ProfileVersions from '../components/ProfileVersions'
import RetireProfileDialog from '../components/RetireProfileDialog'
import SpecFacts from '../components/SpecFacts'

export default function UavProfileDetailPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const { can } = useAuth()
  const { fleet, getProfile } = useFleetWork()
  const [retiring, setRetiring] = useState(false)
  const profile = getProfile(id)
  if (!profile)
    return (
      <TicketNotFound backTo={fleetPaths.profiles} title="Không tìm thấy UAV Profile" text="Không có profile này" />
    )
  const active = profile.status === 'active'
  const editable = active && can('uav-profile:update')
  const retirable = active && can('uav-profile:retire')
  const using = activeDrones(fleet, id)
  return (
    <>
      <PageHeading
        crumbs={[{ label: 'UAV Profile', to: '/uav-profiles' }, { label: profile.model }]}
        title={profile.model}
        subtitle={`${profile.manufacturer} · phiên bản v${profile.version}`}
        badge={<Badge tone={active ? 'success' : 'muted'}>{active ? 'Đang hoạt động' : 'Ngưng sử dụng'}</Badge>}
        actions={
          editable && (
            <Button icon="edit" onClick={() => navigate(fleetPaths.editProfile(id))}>
              Chỉnh sửa
            </Button>
          )
        }
      />
      <div className="ticket-layout">
        <div className="min-w-0 space-y-5">
          <Panel title="Thông số hiện hành" icon="tune" aside={`Phiên bản v${profile.version}`}>
            <div className="p-5">
              <SpecFacts specs={profile} />
            </div>
          </Panel>
          <ProfileVersions profile={profile} />
        </div>
        <div className="space-y-5">
          <Panel title="Drone đang dùng" icon="flight_takeoff" aside={`${using.length} drone`}>
            <ul className="divide-y divide-outline-variant">
              {using.map((drone) => (
                <li key={drone.id} className="flex items-center justify-between gap-3 px-5 py-3 text-body-md">
                  <div className="min-w-0">
                    {can('drone:read') ? (
                      <Link to={fleetPaths.drone(drone.id)} className="font-medium text-primary underline">
                        {drone.name}
                      </Link>
                    ) : (
                      drone.name
                    )}
                    <small className="block text-body-sm text-on-surface-variant">{drone.serial}</small>
                  </div>
                  <DroneBadge drone={drone} />
                </li>
              ))}
              {!using.length && <li className="p-5 text-body-sm text-on-surface-variant">Chưa có drone nào.</li>}
            </ul>
            {retirable && (
              <div className="border-t border-outline-variant p-5">
                <Button variant="danger-outline" className="w-full" onClick={() => setRetiring(true)}>
                  Ngưng sử dụng
                </Button>
              </div>
            )}
          </Panel>
        </div>
      </div>
      {retiring && <RetireProfileDialog profile={profile} onClose={() => setRetiring(false)} />}
    </>
  )
}
