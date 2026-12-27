import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '@/auth/authContext'
import Button from '@/components/ui/Button'
import DataTable from '@/components/ui/DataTable'
import Notice from '@/components/ui/Notice'
import PageHeading from '@/components/ui/PageHeading'
import Panel from '@/components/ui/Panel'
import BlockedDialog from '@/features/fleet/components/BlockedDialog'
import { BatteryBadge, SohValue } from '@/features/fleet/components/FleetBadges'
import { currentSoh, editBatteryProblem, isSohExpired, sohMaxAgeDays } from '@/features/fleet/fleetRules'
import { sohSourceLabels } from '@/features/fleet/labels'
import { fleetPaths } from '@/features/fleet/paths'
import { useFleetWork } from '@/features/fleet/useFleetWork'
import { Facts } from '@/features/requests/components/TicketParts'
import { formatDay, formatMoment } from '@/features/requests/dates'
import TicketNotFound from '@/features/requests/pages/TicketNotFound'
import RetireBatteryDialog from '../components/RetireBatteryDialog'

export default function BatteryDetailPage() {
  const { code } = useParams()
  const navigate = useNavigate()
  const { can } = useAuth()
  const { fleet, flying, getDrone, getProfile } = useFleetWork()
  const [dialog, setDialog] = useState<'retire' | 'edit' | null>(null)
  const battery = fleet.batteries.find((item) => item.code === code)
  if (!battery)
    return <TicketNotFound backTo={fleetPaths.batteries} title="Không tìm thấy pin" text="Không có pin này" />
  const drone = battery.droneId ? getDrone(battery.droneId) : undefined
  const problem = editBatteryProblem(fleet, battery, flying)
  return (
    <>
      <PageHeading
        crumbs={[{ label: 'Pin', to: '/pin' }, { label: battery.code }]}
        title={battery.code}
        subtitle={`Pin ${battery.capacityAh} Ah cho dòng ${getProfile(battery.profileId)?.model}`}
        badge={<BatteryBadge battery={battery} />}
        actions={
          can('battery:update') &&
          !battery.retired &&
          !battery.retiredAt && (
            <>
              <Button
                variant="outline"
                icon="edit"
                onClick={() => (problem ? setDialog('edit') : navigate(fleetPaths.editBattery(battery.code)))}
              >
                Chỉnh sửa
              </Button>
              <Button variant="danger-outline" icon="block" onClick={() => setDialog('retire')}>
                Ngưng sử dụng
              </Button>
              <Button icon="monitor_heart" onClick={() => navigate(fleetPaths.soh(battery.code))}>
                Cập nhật SoH
              </Button>
            </>
          )
        }
      />
      {!battery.retired && !battery.retiredAt && isSohExpired(battery, new Date()) && (
        <Notice tone="warning" title="SoH quá hạn">
          Lần đo gần nhất là {formatDay(currentSoh(battery).date)}, quá {sohMaxAgeDays} ngày. Đo lại để đánh giá chuyến
          bay cho đúng.
        </Notice>
      )}
      <div className="space-y-5">
        <Panel title="Thông tin pin">
          <div className="p-5">
            <Facts
              columns={4}
              items={[
                ['Mã pin', battery.code],
                ['Dòng drone', getProfile(battery.profileId)?.model],
                ['Dung lượng danh định', `${battery.capacityAh} Ah`],
                ['Trạng thái', <BatteryBadge battery={battery} />],
                [
                  'Drone đang gắn',
                  drone && (
                    <Link to={fleetPaths.drone(drone.id, 'pin')} className="text-primary underline">
                      {drone.name} · vị trí {battery.slot}
                    </Link>
                  ),
                ],
                ['SoH hiện hành', <SohValue battery={battery} />],
                ['Ngày thêm', formatMoment(battery.addedAt)],
                ['Người thêm', battery.addedBy],
                ...(battery.retired || battery.retiredAt
                  ? [
                      ['Ngày ngưng', battery.retiredAt ? formatMoment(battery.retiredAt) : 'Chưa có ngày'] as [
                        string,
                        string,
                      ],
                    ]
                  : []),
              ]}
            />
          </div>
        </Panel>
        <Panel title="Lịch sử SoH" aside={`${battery.soh.length} bản đo`}>
          <DataTable
            label="Lịch sử SoH"
            rows={battery.soh}
            keyOf={(_, index) => String(index)}
            columns={[
              { label: 'Ngày đo', cell: (reading) => formatDay(reading.date) },
              { label: 'SoH (%)', cell: (reading) => <strong className="font-semibold">{reading.value}%</strong> },
              { label: 'Nguồn', cell: (reading) => sohSourceLabels[reading.source] },
              { label: 'Người nhập', cell: (reading) => reading.by },
            ]}
          />
        </Panel>
        <Panel title="Lịch sử gắn" aside={`${battery.mounts.length} lần gắn`}>
          {battery.mounts.length ? (
            <DataTable
              label="Lịch sử gắn"
              rows={battery.mounts}
              keyOf={(_, index) => String(index)}
              columns={[
                {
                  label: 'Drone',
                  cell: ({ droneId }) => (
                    <Link to={fleetPaths.drone(droneId, 'pin')}>{getDrone(droneId)?.name ?? droneId}</Link>
                  ),
                },
                { label: 'Vị trí lắp', cell: (mount) => mount.slot },
                { label: 'Ngày gắn', cell: (mount) => formatMoment(mount.from) },
                { label: 'Ngày tháo', cell: (mount) => (mount.to ? formatMoment(mount.to) : 'Đang gắn') },
                { label: 'Người gắn / tháo', cell: (mount) => `${mount.by} / ${mount.removedBy || '—'}` },
                { label: 'Lý do', cell: (mount) => mount.reason || '—' },
              ]}
            />
          ) : (
            <p className="p-5 text-body-sm text-on-surface-variant">Pin chưa gắn vào drone nào.</p>
          )}
        </Panel>
      </div>
      {dialog === 'retire' && <RetireBatteryDialog battery={battery} onClose={() => setDialog(null)} />}
      {dialog === 'edit' && (
        <BlockedDialog title={`Không thể sửa pin ${battery.code}`} onClose={() => setDialog(null)}>
          {problem}
        </BlockedDialog>
      )}
    </>
  )
}
