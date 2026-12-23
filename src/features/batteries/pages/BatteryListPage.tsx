import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Button from '@/components/ui/Button'
import EmptyState from '@/components/ui/EmptyState'
import { Select } from '@/components/ui/FormFields'
import PageHeading from '@/components/ui/PageHeading'
import BlockedDialog from '@/features/fleet/components/BlockedDialog'
import { BatteryBadge } from '@/features/fleet/components/FleetBadges'
import { FleetRow, FleetRows } from '@/features/fleet/components/FleetRow'
import ListFilters from '@/features/fleet/components/ListFilters'
import { batteryStatus, currentSoh, editBatteryProblem, isSohExpired, sohMaxAgeDays } from '@/features/fleet/fleetRules'
import { batteryStatusLabels } from '@/features/fleet/labels'
import { fleetPaths } from '@/features/fleet/paths'
import { useFleetWork } from '@/features/fleet/useFleetWork'
import { useListParams } from '@/features/fleet/useListParams'
import { formatDay } from '@/features/requests/dates'
import type { Battery, BatteryStatus } from '@/types'
import RetireBatteryDialog from '../components/RetireBatteryDialog'

const expired = 'can-do'

export default function BatteryListPage() {
  const navigate = useNavigate()
  const { fleet, flying, getProfile, getDrone } = useFleetWork()
  const { get, set, clear } = useListParams()
  const [dialog, setDialog] = useState<{ kind: 'retire' | 'edit'; battery: Battery } | null>(null)
  const [state, profileId, search] = [get('tinhTrang'), get('dong'), get('tim')]
  const keyword = search.trim().toLowerCase()
  const needsReading = (battery: Battery) => !battery.retiredAt && isSohExpired(battery, new Date())
  const matching = fleet.batteries.filter(
    (battery) =>
      (!profileId || battery.profileId === profileId) &&
      `${battery.code} ${battery.droneId ? getDrone(battery.droneId)?.name : ''}`.toLowerCase().includes(keyword),
  )
  const rows = matching.filter(
    (battery) => !state || (state === expired ? needsReading(battery) : batteryStatus(battery) === state),
  )
  const close = () => setDialog(null)
  return (
    <>
      <PageHeading
        title="Pin"
        subtitle="Pin của đội drone, đang gắn ở đâu và sức khỏe pin (SoH) còn bao nhiêu."
        actions={
          <>
            <Button variant="outline" icon="monitor_heart" onClick={() => navigate(fleetPaths.soh())}>
              Cập nhật SoH
            </Button>
            <Button icon="add" onClick={() => navigate(fleetPaths.newBattery)}>
              Thêm pin
            </Button>
          </>
        }
      />
      <ListFilters
        label="Lọc theo tình trạng"
        chips={[
          { value: '' as const, label: 'Tất cả', count: matching.length },
          ...(Object.keys(batteryStatusLabels) as BatteryStatus[]).map((value) => ({
            value: value as string,
            label: batteryStatusLabels[value],
            count: matching.filter((battery) => batteryStatus(battery) === value).length,
          })),
          { value: expired, label: 'Cần đo lại SoH', count: matching.filter(needsReading).length },
        ]}
        value={state}
        onChip={(value) => set('tinhTrang', value)}
        search={search}
        placeholder="Tìm theo mã pin hoặc drone"
        onSearch={(value) => set('tim', value)}
      >
        <div className="sm:w-52">
          <Select
            id="battery-profile"
            label="Dòng drone"
            value={profileId}
            onChange={(value) => set('dong', value)}
            placeholder="Mọi dòng drone"
            options={fleet.profiles.map((profile) => ({ value: profile.id, label: profile.model }))}
          />
        </div>
      </ListFilters>
      {rows.length ? (
        <FleetRows head={['Pin', 'Drone đang gắn', 'SoH', 'Trạng thái']}>
          {rows.map((battery) => {
            const soh = currentSoh(battery)
            const drone = battery.droneId && getDrone(battery.droneId)
            return (
              <FleetRow
                key={battery.code}
                to={fleetPaths.battery(battery.code)}
                icon="battery_full"
                title={battery.code}
                detail={`${getProfile(battery.profileId)?.model} · ${battery.capacityAh} Ah`}
                brief={`${drone ? drone.name : 'Không gắn'} · SoH ${soh.value}%`}
                field={drone ? drone.name : '—'}
                fact={
                  <>
                    {soh.value}%<small>{formatDay(soh.date)}</small>
                  </>
                }
                status={<BatteryBadge battery={battery} />}
                statusNote={needsReading(battery) ? `SoH đo quá ${sohMaxAgeDays} ngày, cần đo lại` : undefined}
                menu={
                  battery.retiredAt
                    ? undefined
                    : [
                        { label: 'Cập nhật SoH', onClick: () => navigate(fleetPaths.soh(battery.code)) },
                        {
                          label: 'Sửa thông tin',
                          onClick: () =>
                            editBatteryProblem(fleet, battery, flying)
                              ? setDialog({ kind: 'edit', battery })
                              : navigate(fleetPaths.editBattery(battery.code)),
                        },
                        {
                          label: 'Ngưng sử dụng',
                          danger: true,
                          onClick: () => setDialog({ kind: 'retire', battery }),
                        },
                      ]
                }
              />
            )
          })}
        </FleetRows>
      ) : (
        <EmptyState icon="search_off" title="Không có pin nào khớp">
          <Button variant="outline" className="mt-2" onClick={clear}>
            Xem tất cả pin
          </Button>
        </EmptyState>
      )}
      {dialog?.kind === 'retire' && <RetireBatteryDialog battery={dialog.battery} onClose={close} />}
      {dialog?.kind === 'edit' && (
        <BlockedDialog title={`Chưa sửa ${dialog.battery.code} được`} onClose={close}>
          {editBatteryProblem(fleet, dialog.battery, flying)}
        </BlockedDialog>
      )}
    </>
  )
}
