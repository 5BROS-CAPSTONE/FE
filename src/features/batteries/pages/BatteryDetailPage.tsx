import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import Button from '@/components/ui/Button'
import Notice from '@/components/ui/Notice'
import PageHeading from '@/components/ui/PageHeading'
import Panel from '@/components/ui/Panel'
import BlockedDialog from '@/features/fleet/components/BlockedDialog'
import { BatteryBadge } from '@/features/fleet/components/FleetBadges'
import { currentSoh, editBatteryProblem, isSohExpired, sohMaxAgeDays } from '@/features/fleet/fleetRules'
import { sohSourceLabels } from '@/features/fleet/labels'
import { fleetPaths } from '@/features/fleet/paths'
import { useFleetWork } from '@/features/fleet/useFleetWork'
import { FactRows } from '@/features/requests/components/TicketParts'
import { formatDay, formatMoment } from '@/features/requests/dates'
import TicketNotFound from '@/features/requests/pages/TicketNotFound'
import RetireBatteryDialog from '../components/RetireBatteryDialog'

export default function BatteryDetailPage() {
  const { code } = useParams()
  const navigate = useNavigate()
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
          !battery.retiredAt && (
            <>
              <Button
                variant="outline"
                icon="edit"
                onClick={() => (problem ? setDialog('edit') : navigate(fleetPaths.editBattery(battery.code)))}
              >
                Sửa thông tin
              </Button>
              <Button icon="monitor_heart" onClick={() => navigate(fleetPaths.soh(battery.code))}>
                Cập nhật SoH
              </Button>
            </>
          )
        }
      />
      {!battery.retiredAt && isSohExpired(battery, new Date()) && (
        <Notice tone="warning" title="SoH đã cũ">
          Lần đo gần nhất là {formatDay(currentSoh(battery).date)}, quá {sohMaxAgeDays} ngày. Đo lại để đánh giá chuyến
          bay cho đúng.
        </Notice>
      )}
      <div className="ticket-layout">
        <div className="min-w-0 space-y-5">
          <Panel title="Lịch sử SoH" aside={`${battery.soh.length} lần đo`}>
            <ul className="divide-y divide-outline-variant">
              {battery.soh.map((reading, index) => (
                <li key={index} className="flex items-center justify-between gap-4 px-5 py-3">
                  <span className="min-w-0">
                    <strong className="block font-semibold">{formatDay(reading.date)}</strong>
                    <small className="text-body-sm text-on-surface-variant">
                      {sohSourceLabels[reading.source]} · {reading.by}
                    </small>
                  </span>
                  <span className="text-title-lg">{reading.value}%</span>
                </li>
              ))}
            </ul>
          </Panel>
          <Panel title="Lịch sử gắn">
            {battery.mounts.length ? (
              <ul className="divide-y divide-outline-variant">
                {battery.mounts.map((mount, index) => (
                  <li key={index} className="px-5 py-3">
                    <strong className="block font-semibold">
                      {getDrone(mount.droneId)?.name ?? mount.droneId}, vị trí {mount.slot}
                    </strong>
                    <small className="block text-body-sm text-on-surface-variant">
                      Gắn {formatMoment(mount.from)} · {mount.by}
                    </small>
                    <small className="block text-body-sm text-on-surface-variant">
                      {mount.to
                        ? `Tháo ${formatMoment(mount.to)} · ${mount.removedBy}${mount.reason ? ` · ${mount.reason}` : ''}`
                        : 'Đang gắn'}
                    </small>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="p-5 text-body-sm text-on-surface-variant">Pin chưa gắn vào drone nào.</p>
            )}
          </Panel>
        </div>
        <Panel title="Thông tin pin">
          <div className="p-5">
            <FactRows
              items={[
                ['Dòng drone', getProfile(battery.profileId)?.model],
                ['Dung lượng', `${battery.capacityAh} Ah`],
                ['SoH hiện hành', `${currentSoh(battery).value}%`],
                [
                  'Drone đang gắn',
                  drone && (
                    <Link to={fleetPaths.drone(drone.id, 'pin')} className="text-primary underline">
                      {drone.name}, vị trí {battery.slot}
                    </Link>
                  ),
                ],
                ['Ngày thêm', formatMoment(battery.addedAt)],
                ['Người thêm', battery.addedBy],
                ...(battery.retiredAt ? [['Ngày ngưng', formatMoment(battery.retiredAt)] as [string, string]] : []),
              ]}
            />
          </div>
          {!battery.retiredAt && (
            <div className="border-t border-outline-variant p-5">
              <Button variant="danger-outline" className="w-full" onClick={() => setDialog('retire')}>
                Ngưng sử dụng
              </Button>
            </div>
          )}
        </Panel>
      </div>
      {dialog === 'retire' && <RetireBatteryDialog battery={battery} onClose={() => setDialog(null)} />}
      {dialog === 'edit' && (
        <BlockedDialog title={`Chưa sửa ${battery.code} được`} onClose={() => setDialog(null)}>
          {problem}
        </BlockedDialog>
      )}
    </>
  )
}
