import { useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '@/auth/authContext'
import { Badge } from '@/components/ui/Badge'
import Button from '@/components/ui/Button'
import EmptyState from '@/components/ui/EmptyState'
import Icon from '@/components/ui/Icon'
import Skeleton from '@/components/ui/Skeleton'
import { DroneBadge } from '@/features/fleet/components/FleetBadges'
import { compareProfiles } from '@/features/fleet/fleetOrder'
import { activeDrones } from '@/features/fleet/fleetRules'
import { fleetPaths } from '@/features/fleet/paths'
import { useFleetWork } from '@/features/fleet/useFleetWork'
import { formatDay } from '@/features/requests/dates'
import TicketNotFound from '@/features/requests/pages/TicketNotFound'
import type { UavProfile } from '@/types'
import ProfileVersions from '../components/ProfileVersions'
import ProfileWorkspace from '../components/ProfileWorkspace'
import RetireProfileDialog from '../components/RetireProfileDialog'
import { CapabilityTags, TempRange, WeightBar } from '../components/SpecVisuals'
import { numericFields, specText, type NumericKey } from '../profileFields'

const headline: [NumericKey, string][] = [
  ['maxPayloadKg', 'weight'],
  ['maxWindMs', 'air'],
  ['maxFlightTimeMin', 'timer'],
  ['maxSpeedMs', 'speed'],
]

export default function UavProfilePage() {
  const { id } = useParams()
  const { fleet, refreshing, getProfile } = useFleetWork()
  if (!id) {
    const first = fleet.profiles.toSorted(compareProfiles)[0]
    if (first) return <Navigate to={fleetPaths.profile(first.id)} replace />
    return (
      <ProfileWorkspace>
        <EmptyState icon="precision_manufacturing" title="Chưa có UAV Profile nào" />
      </ProfileWorkspace>
    )
  }
  const profile = getProfile(id)
  if (!profile && !refreshing)
    return (
      <TicketNotFound backTo={fleetPaths.profiles} title="Không tìm thấy UAV Profile" text="Không có profile này" />
    )
  return (
    <ProfileWorkspace current={id}>
      {profile ? <ProfileSheet key={id} profile={profile} /> : <Skeleton>Đang tải UAV Profile</Skeleton>}
    </ProfileWorkspace>
  )
}

function ProfileSheet({ profile }: { profile: UavProfile }) {
  const navigate = useNavigate()
  const { can } = useAuth()
  const { fleet, refreshing } = useFleetWork()
  const [retiring, setRetiring] = useState(false)
  const active = profile.status === 'active'
  const using = activeDrones(fleet, profile.id)
  return (
    <article className="profile-sheet" aria-label={profile.model}>
      <header>
        <div>
          <h2>{profile.model}</h2>
          <Badge tone={active ? 'success' : 'muted'}>{active ? 'Đang hoạt động' : 'Ngưng sử dụng'}</Badge>
          <p>
            {profile.manufacturer} · phiên bản v{profile.version}
          </p>
        </div>
        {active && can('uav-profile:retire') && (
          <Button variant="danger-outline" onClick={() => setRetiring(true)}>
            Ngưng sử dụng
          </Button>
        )}
        {active && can('uav-profile:update') && (
          <Button icon="edit" onClick={() => navigate(fleetPaths.editProfile(profile.id))}>
            Chỉnh sửa
          </Button>
        )}
      </header>
      <dl className="profile-headline">
        {headline.map(([key, icon]) => (
          <div key={key}>
            <dt>
              <Icon name={icon} size={18} />
              {numericFields[key].label}
            </dt>
            <dd>{specText(profile, key)}</dd>
          </div>
        ))}
      </dl>
      <section className="profile-row">
        <h3>Khối lượng</h3>
        <WeightBar {...profile} />
      </section>
      <section className="profile-row">
        <h3>Pin</h3>
        <dl className="profile-facts">
          {(['batteriesPerDrone', 'batteryCapacityAh', 'batteryEnergyWh'] as const).map((key) => (
            <div key={key}>
              <dt>{numericFields[key].label}</dt>
              <dd>{specText(profile, key)}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section className="profile-row">
        <h3>Nhiệt độ</h3>
        <TempRange {...profile} />
      </section>
      <section className="profile-row">
        <h3>Năng lực</h3>
        <CapabilityTags items={profile.capabilities} />
      </section>
      <section className="profile-row">
        <h3>Nguồn</h3>
        <p className="profile-source">
          {profile.sourceUrl ? (
            <a href={profile.sourceUrl} target="_blank" rel="noreferrer">
              {profile.sourceUrl}
            </a>
          ) : (
            'Chưa ghi link nguồn thông số.'
          )}
          {profile.sourceDate && ` Truy cập ngày ${formatDay(profile.sourceDate)}.`}
        </p>
      </section>
      {refreshing ? (
        <div className="profile-blocks">
          <Skeleton rows={2}>Đang tải drone đang dùng</Skeleton>
          <Skeleton rows={2}>Đang tải lịch sử phiên bản</Skeleton>
        </div>
      ) : (
        <div className="profile-blocks">
          <section className="profile-block">
            <h3>{using.length} drone đang dùng</h3>
            <ul>
              {using.map((drone) => (
                <li key={drone.id}>
                  <div>
                    {can('drone:read') ? <Link to={fleetPaths.drone(drone.id)}>{drone.name}</Link> : drone.name}
                    <small>{drone.serial}</small>
                  </div>
                  <DroneBadge drone={drone} />
                </li>
              ))}
            </ul>
            {!using.length && <p>Chưa có drone nào thuộc dòng này.</p>}
          </section>
          <ProfileVersions profile={profile} />
        </div>
      )}
      {retiring && <RetireProfileDialog profile={profile} onClose={() => setRetiring(false)} />}
    </article>
  )
}
