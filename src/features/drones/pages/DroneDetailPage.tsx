import { useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '@/auth/authContext'
import Button from '@/components/ui/Button'
import DataTable from '@/components/ui/DataTable'
import EmptyState from '@/components/ui/EmptyState'
import Notice from '@/components/ui/Notice'
import PageHeading from '@/components/ui/PageHeading'
import Panel from '@/components/ui/Panel'
import Tabs from '@/components/ui/Tabs'
import { DroneBadge, SohValue } from '@/features/fleet/components/FleetBadges'
import {
  attachedTo,
  batteryCount,
  freeSlots,
  maintenanceProblem,
  openTicket,
  profileLabel,
} from '@/features/fleet/fleetRules'
import { droneStatusLabels } from '@/features/fleet/labels'
import { fleetPaths } from '@/features/fleet/paths'
import { useFleetWork } from '@/features/fleet/useFleetWork'
import { useListParams } from '@/features/fleet/useListParams'
import { LogBadge } from '@/features/manager/components/LogRow'
import { staffPaths } from '@/features/manager/paths'
import { slotText } from '@/features/manager/planning'
import { Facts } from '@/features/requests/components/TicketParts'
import { formatMoment } from '@/features/requests/dates'
import TicketNotFound from '@/features/requests/pages/TicketNotFound'
import type { Drone } from '@/types'
import BatterySet from '../components/BatterySet'
import MaintenanceTable from '../components/MaintenanceTable'
import DroneActionDialog, { type DroneAction } from '../components/DroneActionDialog'

const tabs = ['chung', 'pin', 'bao-tri', 'lich-su'] as const
type Tab = (typeof tabs)[number]

export default function DroneDetailPage() {
  const { id = '' } = useParams()
  const { getDrone } = useFleetWork()
  const drone = getDrone(id)
  if (!drone)
    return <TicketNotFound backTo={fleetPaths.drones} title="Không tìm thấy drone" text="Không có drone này" />
  return <DroneDetail key={id} drone={drone} />
}

function DroneDetail({ drone }: { drone: Drone }) {
  const navigate = useNavigate()
  const { can, session } = useAuth()
  const { fleet, flying, getProfile, held, remote } = useFleetWork()
  const { get, set } = useListParams()
  const [action, setAction] = useState<DroneAction | null>(null)
  const tab: Tab = tabs.find((item) => item === get('muc')) ?? 'chung'
  const profile = getProfile(drone.profileId)
  const editable = can('drone:update') && drone.status !== 'retired'
  const batteryEditable = can('battery:update') && drone.status !== 'retired'
  const manager = !!session?.user.roles.includes('MANAGER')
  const flights = held(drone.id)
  const batteries = attachedTo(fleet, drone.id)
  const tickets = fleet.maintenance.filter((ticket) => ticket.droneId === drone.id)
  const open = openTicket(fleet, drone.id)
  const missing = freeSlots(fleet, drone).length
  const viewerHint =
    open || drone.unavailableKind === 'MAINTENANCE'
      ? 'Drone chưa thể dùng cho nhiệm vụ. Vui lòng chờ Kỹ thuật viên ghi kết quả bảo trì.'
      : missing
        ? `Drone còn thiếu ${missing} pin. Vui lòng chờ Kỹ thuật viên gắn pin và mở lại drone.`
        : 'Drone chưa thể dùng cho nhiệm vụ cho đến khi Kỹ thuật viên mở lại.'
  const startMaintenance = () =>
    maintenanceProblem(fleet, drone, flying) ? setAction('maintenance') : navigate(fleetPaths.newMaintenance(drone.id))
  return (
    <>
      <PageHeading
        crumbs={[{ label: 'Danh sách drone', to: '/drones' }, { label: drone.name }]}
        title={drone.name}
        subtitle={profile && `Drone vật lý thuộc dòng ${profile.manufacturer} ${profile.model}`}
        badge={<DroneBadge drone={drone} detailed />}
        actions={
          editable && (
            <>
              <Button variant="outline" icon="edit" onClick={() => navigate(fleetPaths.editDrone(drone.id))}>
                Chỉnh sửa
              </Button>
              {drone.status !== 'unavailable' && (
                <Button variant="outline" icon="pause_circle" onClick={() => setAction('unavailable')}>
                  Chuyển Không khả dụng
                </Button>
              )}
              <Button variant="danger-outline" icon="block" onClick={() => setAction('retire')}>
                Ngưng sử dụng
              </Button>
            </>
          )
        }
      />
      <NextStep
        drone={drone}
        editable={editable}
        actions={
          open ? (
            <Button
              icon="assignment_turned_in"
              onClick={() => navigate(fleetPaths.maintenanceResult(drone.id, open.id))}
            >
              Ghi kết quả bảo trì
            </Button>
          ) : missing ? (
            batteryEditable && (
              <Button icon="battery_charging_full" onClick={() => set('muc', 'pin')}>
                Đi tới gắn pin
              </Button>
            )
          ) : (
            <Button icon="play_arrow" onClick={() => setAction('reopen')}>
              Mở lại drone
            </Button>
          )
        }
        next={
          !editable
            ? viewerHint
            : open
              ? 'Xong việc thì ghi kết quả, drone đủ pin sẽ tự về Sẵn sàng.'
              : missing
                ? batteryEditable
                  ? `Còn thiếu ${missing} pin. Gắn đủ pin rồi mở lại drone.`
                  : `Còn thiếu ${missing} pin. Bạn không có quyền gắn pin, hãy nhờ người phụ trách pin.`
                : 'Pin đã đủ. Xử lý xong thì mở lại để Manager chọn được drone.'
        }
      />
      <Tabs
        label="Các phần của drone"
        value={tab}
        onChange={(value) => set('muc', value)}
        tabs={[
          { value: 'chung', label: 'Thông tin chung' },
          { value: 'pin', label: 'Bộ pin', count: batteries.length },
          { value: 'bao-tri', label: 'Lịch sử bảo trì', count: tickets.length },
          { value: 'lich-su', label: 'Lịch sử trạng thái', count: drone.history.length },
        ]}
      />
      <div role="tabpanel" aria-label="Nội dung phần đang chọn" className="space-y-5">
        {tab === 'chung' && (
          <>
            <Panel title="Thông tin drone">
              <div className="p-5">
                <Facts
                  columns={3}
                  items={[
                    ['Serial', drone.serial],
                    [
                      'UAV Profile',
                      profile && (
                        <Link to={fleetPaths.profile(profile.id)} className="text-primary underline">
                          {profileLabel(profile)}
                        </Link>
                      ),
                    ],
                    ['Ngày thêm', formatMoment(drone.addedAt)],
                  ]}
                />
              </div>
            </Panel>
            <Panel title="Bộ pin" aside={`${batteryCount(fleet, drone)} pin theo UAV Profile`}>
              {batteries.length ? (
                <DataTable
                  label="Pin đang gắn"
                  rows={batteries}
                  keyOf={(battery) => battery.code}
                  columns={[
                    {
                      label: 'Mã pin',
                      cell: ({ code }) =>
                        can('battery:read') ? <Link to={fleetPaths.battery(code)}>{code}</Link> : code,
                    },
                    { label: 'Dòng drone', cell: (battery) => getProfile(battery.profileId)?.model },
                    { label: 'Dung lượng danh định', cell: (battery) => `${battery.capacityAh} Ah` },
                    { label: 'Vị trí lắp', cell: (battery) => battery.slot },
                    { label: 'Ngày gắn', cell: (battery) => battery.attachedAt && formatMoment(battery.attachedAt) },
                    { label: 'SoH hiện hành', cell: (battery) => <SohValue battery={battery} /> },
                  ]}
                />
              ) : (
                <p className="p-5 text-body-sm text-on-surface-variant">Drone chưa gắn pin nào.</p>
              )}
            </Panel>
            <Panel title="Nhiệm vụ đang giữ chỗ" aside={`${drone.reservations?.length ?? flights.length} nhiệm vụ`}>
              {remote ? (
                <ul className="p-5">
                  {drone.reservations?.length ? (
                    drone.reservations.map((r) => (
                      <li key={r.recordId}>
                        {r.ticketCode} · Lần {r.attemptNo} · {formatMoment(r.startsAt)} – {formatMoment(r.endsAt)} ·{' '}
                        {r.status}
                      </li>
                    ))
                  ) : (
                    <li>Chưa có nhiệm vụ giữ chỗ.</li>
                  )}
                </ul>
              ) : flights.length ? (
                <DataTable
                  label="Nhiệm vụ đang giữ chỗ"
                  rows={flights}
                  keyOf={({ ticket, log }) => `${ticket.code}-${log.number}`}
                  columns={[
                    {
                      label: 'Nhiệm vụ',
                      cell: ({ ticket, log }) => (
                        <>
                          {manager ? (
                            <Link to={staffPaths.log(ticket.code, log.number)}>{ticket.code}</Link>
                          ) : (
                            <strong className="font-semibold">{ticket.code}</strong>
                          )}
                          <small>{ticket.title}</small>
                        </>
                      ),
                    },
                    { label: 'Lần bay', cell: ({ log }) => `Lần ${log.number}` },
                    { label: 'Thời gian', cell: ({ log }) => slotText(log) },
                    { label: 'Trạng thái', cell: ({ ticket, log }) => <LogBadge ticket={ticket} log={log} /> },
                  ]}
                />
              ) : (
                <p className="p-5 text-body-sm text-on-surface-variant">Chưa có nhiệm vụ nào đang giữ chỗ drone này.</p>
              )}
            </Panel>
          </>
        )}
        {tab === 'pin' && (
          <BatterySet drone={drone} editable={batteryEditable} onUnavailable={() => setAction('unavailable')} />
        )}
        {tab === 'bao-tri' && (
          <>
            {editable && !open && (
              <div className="flex justify-end">
                <Button icon="build" onClick={startMaintenance}>
                  Bắt đầu bảo trì
                </Button>
              </div>
            )}
            <Panel title="Danh sách phiếu bảo trì" aside={`${tickets.length} phiếu`}>
              {tickets.length ? (
                <MaintenanceTable tickets={tickets} editable={editable} />
              ) : (
                <EmptyState icon="build" title="Chưa có phiếu bảo trì nào" />
              )}
            </Panel>
          </>
        )}
        {tab === 'lich-su' && <History drone={drone} />}
      </div>
      {action && <DroneActionDialog drone={drone} action={action} onClose={() => setAction(null)} />}
    </>
  )
}

/** Drone chưa bay được thì nói vì sao và làm gì tiếp, thay vì để người dùng tự tìm. */
function NextStep({
  drone,
  editable,
  next,
  actions,
}: {
  drone: Drone
  editable: boolean
  next: string
  actions: ReactNode
}) {
  if (drone.status !== 'unavailable') return null
  return (
    <Notice tone="warning" title={drone.unavailableReason ?? 'Không khả dụng'}>
      <span className="mt-1 flex flex-wrap items-center justify-between gap-3">
        <span>{next}</span>
        {editable && actions}
      </span>
    </Notice>
  )
}

function History({ drone }: { drone: Drone }) {
  const changes = drone.changes.toSorted((a, b) => b.at.localeCompare(a.at))
  return (
    <>
      <Panel title="Lịch sử trạng thái" aside={`${drone.history.length} bản ghi`}>
        <DataTable
          label="Lịch sử trạng thái"
          rows={drone.history}
          keyOf={(item, index) => `${item.at}-${index}`}
          columns={[
            { label: 'Thời điểm', cell: (item) => formatMoment(item.at) },
            {
              label: 'Từ → Sang',
              cell: (item) =>
                `${item.from === 'new' ? 'Thêm mới' : droneStatusLabels[item.from]} → ${droneStatusLabels[item.to]}`,
            },
            { label: 'Lý do', cell: (item) => item.reason || '—' },
            { label: 'Người thực hiện', cell: (item) => item.by },
          ]}
        />
      </Panel>
      <Panel title="Lịch sử thay đổi thông tin" aside={`${changes.length} bản ghi`}>
        {changes.length ? (
          <DataTable
            label="Lịch sử thay đổi thông tin"
            rows={changes}
            keyOf={(item, index) => `${item.at}-${index}`}
            columns={[
              { label: 'Thời điểm', cell: (item) => formatMoment(item.at) },
              { label: 'Trường', cell: (item) => item.field },
              { label: 'Cũ → Mới', cell: (item) => `${item.from} → ${item.to}` },
              { label: 'Người thực hiện', cell: (item) => item.by },
            ]}
          />
        ) : (
          <p className="p-5 text-body-sm text-on-surface-variant">Chưa thay đổi lần nào.</p>
        )}
      </Panel>
    </>
  )
}
