import type { CSSProperties, ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '@/auth/authContext'
import Button from '@/components/ui/Button'
import EmptyState from '@/components/ui/EmptyState'
import { Select } from '@/components/ui/FormFields'
import PageHeading from '@/components/ui/PageHeading'
import ListFilters from '@/features/fleet/components/ListFilters'
import { batteryStatus, currentSoh } from '@/features/fleet/fleetRules'
import { batteryStatusLabels } from '@/features/fleet/labels'
import { fleetPaths } from '@/features/fleet/paths'
import { useFleetWork } from '@/features/fleet/useFleetWork'
import { useListParams } from '@/features/fleet/useListParams'
import type { Battery, BatteryStatus } from '@/types'
import { expiredFilter, needsReading, useBatteryFilter } from '../batteryFilter'

interface BatteryWorkspaceProps {
  current?: string
  /** Đang nhập dở thì khoá lưới, để không lỡ tay mất phần đã nhập. */
  editing?: boolean
  /** Khung bên phải; không có thì lưới chiếm cả màn. */
  children?: ReactNode
}

const statuses = Object.keys(batteryStatusLabels) as BatteryStatus[]
const order = (battery: Battery) => (needsReading(battery) ? -1 : statuses.indexOf(batteryStatus(battery)))

/** Cả đội pin trên một lưới, mức đầy theo SoH. Bấm một pin thì khung chi tiết mở bên phải. */
export default function BatteryWorkspace({ current, editing = false, children }: BatteryWorkspaceProps) {
  const navigate = useNavigate()
  const { can } = useAuth()
  const { fleet, getDrone, getProfile } = useFleetWork()
  const { set, clear } = useListParams()
  const { state, profileId, search, query, matching, rows } = useBatteryFilter()
  const content = (battery: Battery) => {
    const soh = currentSoh(battery)?.value
    const status = batteryStatus(battery)
    return (
      <>
        <span className="pin-body" data-low={(soh ?? 0) < 65 || undefined}>
          <i aria-hidden="true" style={{ height: `${soh ?? 0}%` }} />
          <b>{soh == null ? '—' : `${soh}%`}</b>
        </span>
        <strong>{battery.code}</strong>
        <small>
          {battery.droneId
            ? `${getDrone(battery.droneId)?.name ?? 'Đang gắn'} · vị trí ${battery.slot}`
            : batteryStatusLabels[status]}
        </small>
        <small>{getProfile(battery.profileId)?.model}</small>
        {needsReading(battery) && <em>Cần đo lại</em>}
      </>
    )
  }
  const chips = [
    { value: '', label: 'Tất cả', count: matching.length },
    { value: expiredFilter, label: 'SoH quá hạn', count: matching.filter(needsReading).length },
    ...statuses.map((status) => ({
      value: status as string,
      label: batteryStatusLabels[status],
      count: matching.filter((battery) => batteryStatus(battery) === status).length,
    })),
  ]
  return (
    <>
      <PageHeading
        title="Pin"
        back={editing ? (current ? fleetPaths.battery(current) : fleetPaths.batteries) : undefined}
        subtitle="Mức đầy của mỗi cục pin là sức khỏe pin (SoH). Bấm vào một pin để xem chi tiết."
        actions={
          !editing && (
            <>
              {can('battery:update') && (
                <Button variant="outline" icon="upload_file" onClick={() => navigate(fleetPaths.soh())}>
                  Cập nhật SoH
                </Button>
              )}
              {can('battery:create') && (
                <Button icon="add" onClick={() => navigate(fleetPaths.newBattery)}>
                  Thêm pin
                </Button>
              )}
            </>
          )
        }
      />
      <div className="pin-board" data-open={!!children || undefined}>
        <section aria-label="Danh sách pin" data-locked={editing || undefined}>
          {editing ? (
            <p>Lưu hoặc hủy để xem pin khác.</p>
          ) : (
            <ListFilters
              label="Lọc theo tình trạng"
              chips={children ? undefined : chips}
              value={state}
              onChip={(value) => set('tinhTrang', value)}
              search={search}
              placeholder="Tìm mã pin hoặc drone"
              onSearch={(value) => set('tim', value)}
            >
              <div className={children ? 'grid w-full grid-cols-2 gap-3' : 'sm:w-44'}>
                {children && (
                  <Select
                    id="battery-state"
                    label="Lọc tình trạng"
                    value={state}
                    onChange={(value) => set('tinhTrang', value)}
                    options={chips.map((chip) => ({ value: chip.value, label: `${chip.label} (${chip.count})` }))}
                  />
                )}
                <Select
                  id="battery-model"
                  label="Lọc dòng drone"
                  value={profileId}
                  onChange={(value) => set('dong', value)}
                  placeholder="Mọi dòng drone"
                  options={fleet.profiles.map((profile) => ({ value: profile.id, label: profile.model }))}
                />
              </div>
            </ListFilters>
          )}
          {rows.length ? (
            <ul className="pin-grid">
              {rows
                .toSorted((a, b) => order(a) - order(b))
                .map((battery, index) => (
                  <li
                    key={battery.code}
                    data-current={battery.code === current || undefined}
                    data-expired={needsReading(battery) || undefined}
                    data-off={batteryStatus(battery) === 'retired' || undefined}
                    style={{ '--order': Math.min(index, 12) } as CSSProperties}
                  >
                    {editing ? (
                      <div>{content(battery)}</div>
                    ) : (
                      <Link
                        preventScrollReset
                        to={{ pathname: fleetPaths.battery(battery.code), search: query }}
                        aria-current={battery.code === current || undefined}
                      >
                        {content(battery)}
                      </Link>
                    )}
                  </li>
                ))}
            </ul>
          ) : (
            <EmptyState icon="battery_charging_full" title={query ? 'Không có pin nào khớp' : 'Chưa có pin nào'}>
              {query && !editing && (
                <Button variant="outline" className="mt-2" onClick={clear}>
                  Xem tất cả pin
                </Button>
              )}
            </EmptyState>
          )}
        </section>
        {children}
      </div>
    </>
  )
}
