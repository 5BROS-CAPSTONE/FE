import type { ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '@/auth/authContext'
import Button from '@/components/ui/Button'
import Icon from '@/components/ui/Icon'
import { inputClass } from '@/components/ui/inputClass'
import PageHeading from '@/components/ui/PageHeading'
import { compareProfiles } from '@/features/fleet/fleetOrder'
import { activeDrones } from '@/features/fleet/fleetRules'
import { fleetPaths } from '@/features/fleet/paths'
import { useFleetWork } from '@/features/fleet/useFleetWork'
import { useListParams } from '@/features/fleet/useListParams'
import type { UavProfile } from '@/types'

interface ProfileWorkspaceProps {
  current?: string
  /** Đang nhập dở thì khoá danh sách, để không lỡ tay mất phần đã nhập. */
  editing?: boolean
  children: ReactNode
}

/** Một màn cho UAV Profile: chọn dòng drone bên trái, xem hoặc sửa ngay bên phải. */
export default function ProfileWorkspace({ current, editing = false, children }: ProfileWorkspaceProps) {
  const navigate = useNavigate()
  const { can } = useAuth()
  const { fleet } = useFleetWork()
  const { get, set } = useListParams()
  const search = get('tim')
  const matching = fleet.profiles
    .filter((profile) => `${profile.manufacturer} ${profile.model}`.toLowerCase().includes(search.trim().toLowerCase()))
    .sort(compareProfiles)
  const groups = [
    { title: '', items: matching.filter((profile) => profile.status === 'active') },
    { title: 'Ngưng sử dụng', items: matching.filter((profile) => profile.status === 'retired') },
  ].filter(({ items }) => items.length)
  const content = (profile: UavProfile) => (
    <>
      <strong>{profile.model}</strong>
      <small>
        {profile.manufacturer} · {profile.maxPayloadKg} kg ·{' '}
        {profile.activeDroneCount ?? activeDrones(fleet, profile.id).length} drone
      </small>
    </>
  )
  return (
    <>
      <PageHeading
        title="UAV Profile"
        back={editing ? (current ? fleetPaths.profile(current) : fleetPaths.profiles) : undefined}
        subtitle="Thông số từng dòng drone, dùng cho luật an toàn và ước tính năng lượng."
        actions={
          !editing &&
          can('uav-profile:create') && (
            <Button icon="add" onClick={() => navigate(fleetPaths.newProfile)}>
              Tạo UAV Profile
            </Button>
          )
        }
      />
      <div className="profile-workspace">
        <nav className="profile-picker" aria-label="Các dòng drone" data-locked={editing || undefined}>
          {editing ? (
            <p>Lưu hoặc hủy để xem dòng khác.</p>
          ) : (
            <div className="relative">
              <Icon
                name="search"
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-secondary"
              />
              <input
                type="search"
                aria-label="Tìm hãng hoặc model"
                placeholder="Tìm hãng hoặc model"
                className={`${inputClass()} pl-10`}
                value={search}
                onChange={(event) => set('tim', event.target.value)}
              />
            </div>
          )}
          {groups.map(({ title, items }) => (
            <div key={title}>
              {title && <h2>{title}</h2>}
              <ul>
                {items.map((profile) => (
                  <li key={profile.id} data-current={profile.id === current || undefined}>
                    {editing ? (
                      <div>{content(profile)}</div>
                    ) : (
                      <Link
                        preventScrollReset
                        to={{
                          pathname: fleetPaths.profile(profile.id),
                          search: search && `?${new URLSearchParams({ tim: search })}`,
                        }}
                        aria-current={profile.id === current || undefined}
                      >
                        {content(profile)}
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {!matching.length && <p>{search ? 'Không có dòng nào khớp.' : 'Chưa có dòng drone nào.'}</p>}
        </nav>
        {children}
      </div>
    </>
  )
}
