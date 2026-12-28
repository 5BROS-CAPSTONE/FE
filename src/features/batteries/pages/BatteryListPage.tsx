import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '@/auth/authContext'
import Button from '@/components/ui/Button'
import DataTable, { RowActions } from '@/components/ui/DataTable'
import EmptyState from '@/components/ui/EmptyState'
import { Select } from '@/components/ui/FormFields'
import PageHeading from '@/components/ui/PageHeading'
import BlockedDialog from '@/features/fleet/components/BlockedDialog'
import { BatteryBadge, SohValue } from '@/features/fleet/components/FleetBadges'
import ListFilters from '@/features/fleet/components/ListFilters'
import { batteryStatus, editBatteryProblem, isSohExpired, sohMaxAgeDays } from '@/features/fleet/fleetRules'
import { batteryStatusLabels } from '@/features/fleet/labels'
import { fleetPaths } from '@/features/fleet/paths'
import { useFleetWork } from '@/features/fleet/useFleetWork'
import { useListParams } from '@/features/fleet/useListParams'
import type { Battery, BatteryStatus } from '@/types'
import RetireBatteryDialog from '../components/RetireBatteryDialog'

const expired = 'can-do'

export default function BatteryListPage() {
  const navigate = useNavigate()
  const { can } = useAuth()
  const editable = (battery: Battery) => can('battery:update') && batteryStatus(battery) !== 'retired'
  const { fleet, flying, getProfile, getDrone } = useFleetWork()
  const { get, set, clear } = useListParams()
  const [dialog, setDialog] = useState<{ kind: 'retire' | 'edit'; battery: Battery } | null>(null)
  const [state, profileId, search] = [get('tinhTrang'), get('dong'), get('tim')]
  const keyword = search.trim().toLowerCase()
  const needsReading = (battery: Battery) => !battery.retired && !battery.retiredAt && isSohExpired(battery, new Date())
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
            {can('battery:update') && (
              <Button variant="outline" icon="monitor_heart" onClick={() => navigate(fleetPaths.soh())}>
                Cập nhật SoH
              </Button>
            )}
            {can('battery:create') && (
              <Button icon="add" onClick={() => navigate(fleetPaths.newBattery)}>
                Thêm pin
              </Button>
            )}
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
          { value: expired, label: 'SoH quá hạn', count: matching.filter(needsReading).length },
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
        <div className="operation-panel overflow-hidden bg-surface-container-lowest">
          <DataTable
            label="Danh sách pin"
            unit="pin"
            resetKey={[state, profileId, search].join('|')}
            rows={rows}
            keyOf={(battery) => battery.code}
            columns={[
              { label: 'Mã pin', cell: ({ code }) => <Link to={fleetPaths.battery(code)}>{code}</Link> },
              { label: 'Dòng drone', cell: (battery) => getProfile(battery.profileId)?.model },
              { label: 'Dung lượng danh định', cell: (battery) => `${battery.capacityAh} Ah` },
              { label: 'Trạng thái', cell: (battery) => <BatteryBadge battery={battery} /> },
              {
                label: 'Drone đang gắn',
                cell: ({ droneId, slot }) =>
                  droneId ? (
                    <>
                      <Link to={fleetPaths.drone(droneId, 'pin')}>{getDrone(droneId)?.name ?? droneId}</Link>
                      <small>Vị trí {slot}</small>
                    </>
                  ) : (
                    '—'
                  ),
              },
              { label: 'SoH hiện hành', cell: (battery) => <SohValue battery={battery} /> },
              {
                label: 'Thao tác',
                cell: (battery) => (
                  <RowActions
                    name={battery.code}
                    view={fleetPaths.battery(battery.code)}
                    onEdit={
                      !editable(battery)
                        ? undefined
                        : () =>
                            editBatteryProblem(fleet, battery, flying)
                              ? setDialog({ kind: 'edit', battery })
                              : navigate(fleetPaths.editBattery(battery.code))
                    }
                    onRetire={!editable(battery) ? undefined : () => setDialog({ kind: 'retire', battery })}
                  />
                ),
              },
            ]}
          />
          <p className="border-t border-outline-variant px-5 py-3 text-body-sm text-on-surface-variant">
            SoH quá hạn khi bản đo cũ hơn {sohMaxAgeDays} ngày.
          </p>
        </div>
      ) : (
        <EmptyState icon="search_off" title="Không có pin nào khớp">
          <Button variant="outline" className="mt-2" onClick={clear}>
            Xem tất cả pin
          </Button>
        </EmptyState>
      )}
      {dialog?.kind === 'retire' && <RetireBatteryDialog battery={dialog.battery} onClose={close} />}
      {dialog?.kind === 'edit' && (
        <BlockedDialog title={`Không thể sửa pin ${dialog.battery.code}`} onClose={close}>
          {editBatteryProblem(fleet, dialog.battery, flying)}
        </BlockedDialog>
      )}
    </>
  )
}
