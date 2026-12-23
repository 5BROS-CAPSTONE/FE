import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Badge } from '@/components/ui/Badge'
import Button from '@/components/ui/Button'
import EmptyState from '@/components/ui/EmptyState'
import { Field, Select } from '@/components/ui/FormFields'
import Notice from '@/components/ui/Notice'
import PageHeading from '@/components/ui/PageHeading'
import Panel from '@/components/ui/Panel'
import Tabs from '@/components/ui/Tabs'
import { ConfirmDialog, FactRows, ReasonDialog } from '@/features/requests/components/TicketParts'
import { formatMoment } from '@/features/requests/dates'
import TicketNotFound from '@/features/requests/pages/TicketNotFound'
import { useRequests } from '@/features/requests/requestsContext'
import { problemOf } from '@/features/requests/ticketRules'
import type { Station } from '@/features/requests/types'
import ActionDialog from '../components/ActionDialog'
import LogRow from '../components/LogRow'
import StationMap from '../components/StationMap'
import { staffPaths } from '../paths'
import { distanceKm, type DroneResource } from '../planning'
import {
  deactivateStation,
  dronesAt,
  moveDrone,
  plansNeedingDrone,
  pointUseLabels,
  reopenStation,
  stationLogs,
} from '../stationRules'
import { useDroneResources } from '../useDroneResources'

type Tab = 'points' | 'drones' | 'plans' | 'history'

export default function StationDetailPage() {
  const { id } = useParams()
  const { data } = useRequests()
  const station = data.stations.find((item) => item.id === id)
  if (!station) return <TicketNotFound backTo={staffPaths.stations} text="Không có trạm này" />
  return <StationDetail key={station.id} station={station} />
}

function StationDetail({ station }: { station: Station }) {
  const { data, run } = useRequests()
  const navigate = useNavigate()
  const drones = useDroneResources()
  const [tab, setTab] = useState<Tab>('points')
  const [dialog, setDialog] = useState<'assign' | 'deactivate' | 'reopen' | null>(null)
  const [moving, setMoving] = useState<DroneResource | null>(null)
  const ids = dronesAt(data, station.id)
  const here = drones.filter((drone) => ids.includes(drone.id))
  const logs = stationLogs(data, station.id)
  const flying = logs.filter(({ log }) => log.status === 'IN_FLIGHT')
  const planned = logs.filter(({ log }) => log.status === 'PLANNED')
  const close = () => setDialog(null)
  return (
    <>
      <PageHeading
        crumbs={[{ label: 'Trạm drone', to: '/tram-drone' }, { label: station.id }]}
        title={station.name}
        subtitle={station.address}
        badge={<Badge tone={station.active ? 'success' : 'muted'}>{station.active ? 'Hoạt động' : 'Đã ngưng'}</Badge>}
        actions={
          <Button variant="outline" icon="edit" onClick={() => navigate(staffPaths.editStation(station.id))}>
            Sửa trạm
          </Button>
        }
      />
      <div className="ticket-layout">
        <div className="min-w-0 space-y-5">
          <Panel title="Vị trí trạm và điểm hạ cánh">
            <div className="p-4">
              <StationMap
                title={`Bản đồ ${station.name}`}
                closeUp
                stations={[{ ...station, label: station.name }]}
                points={station.points.map((point) => ({ ...point, id: point.code, label: point.code }))}
              />
            </div>
          </Panel>
          <Panel title="Chi tiết trạm">
            <div className="p-5">
              <Tabs
                label="Các phần của trạm"
                value={tab}
                onChange={setTab}
                tabs={[
                  { value: 'points', label: 'Điểm hạ cánh', count: station.points.length },
                  { value: 'drones', label: 'Drone', count: here.length },
                  { value: 'plans', label: 'Chuyến sắp tới', count: logs.length },
                  { value: 'history', label: 'Lịch sử' },
                ]}
              />
              <div role="tabpanel" aria-label="Nội dung phần đang chọn">
                {tab === 'points' && (
                  <ul className="divide-y divide-outline-variant">
                    {station.points.map((point) => (
                      <li key={point.code} className="flex flex-wrap items-center justify-between gap-3 py-3">
                        <span className="min-w-0">
                          <strong className="block font-semibold">
                            {point.code} · {point.name}
                          </strong>
                          <small className="text-body-sm text-on-surface-variant">
                            {pointUseLabels[point.use]} · cách trạm{' '}
                            {Math.round(distanceKm(point.position, station.position) * 1000)} m
                          </small>
                        </span>
                        <Badge tone={point.active ? 'success' : 'muted'}>
                          {point.active ? 'Hoạt động' : 'Đã ngưng'}
                        </Badge>
                      </li>
                    ))}
                  </ul>
                )}
                {tab === 'drones' && (
                  <>
                    {here.length ? (
                      <ul className="divide-y divide-outline-variant">
                        {here.map((drone) => (
                          <li key={drone.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                            <span className="min-w-0">
                              <strong className="block font-semibold">{drone.name}</strong>
                              <small className="text-body-sm text-on-surface-variant">
                                {drone.model} · {drone.problem || 'Sẵn sàng'}
                              </small>
                            </span>
                            <Button variant="outline" onClick={() => setMoving(drone)}>
                              Chuyển hoặc gỡ
                            </Button>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <EmptyState icon="flight" title="Trạm chưa có drone nào" />
                    )}
                    {station.active && (
                      <Button variant="outline" icon="add" className="mt-4" onClick={() => setDialog('assign')}>
                        Gán drone vào trạm
                      </Button>
                    )}
                  </>
                )}
                {tab === 'plans' &&
                  (logs.length ? (
                    <div className="ticket-rows ticket-rows--staff -mx-5 -mb-5 border-t border-outline-variant">
                      {logs.map(({ ticket, log }) => (
                        <LogRow
                          key={`${ticket.code}-${log.number}`}
                          ticket={ticket}
                          log={log}
                          droneName={drones.find((drone) => drone.id === log.droneId)?.name ?? log.droneId}
                          showDate
                        />
                      ))}
                    </div>
                  ) : (
                    <EmptyState icon="calendar_month" title="Không có chuyến bay nào sắp dùng trạm này" />
                  ))}
                {tab === 'history' && (
                  <ol className="ticket-timeline" aria-label="Lịch sử trạm">
                    {station.history.map((entry, index) => (
                      <li key={index}>
                        {entry.text}
                        <small>
                          {entry.actor} · {formatMoment(entry.at)}
                        </small>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            </div>
          </Panel>
        </div>
        <Panel title="Thông tin trạm">
          <div className="p-5">
            <FactRows
              items={[
                ['Mã trạm', station.id],
                ['Tọa độ', `${station.position[1]}, ${station.position[0]}`],
                ['Bán kính phục vụ', `${station.radiusKm} km`],
                ['Drone / sức chứa', `${ids.length}/${station.capacity}`],
                ['Cổng sạc', String(station.chargePorts)],
                ['Giờ hoạt động', station.hours],
                ['Người phụ trách', station.contact],
                ['Điện thoại', station.phone],
              ]}
            />
            {station.note && <p className="mt-4 text-body-sm text-on-surface-variant">{station.note}</p>}
          </div>
          <div className="border-t border-outline-variant p-5">
            {station.active ? (
              <Button variant="danger-outline" className="w-full" onClick={() => setDialog('deactivate')}>
                Ngưng trạm
              </Button>
            ) : (
              <Button variant="outline" icon="restart_alt" className="w-full" onClick={() => setDialog('reopen')}>
                Mở lại trạm
              </Button>
            )}
          </div>
        </Panel>
      </div>
      {dialog === 'assign' && <AssignDialog station={station} drones={drones} onClose={close} />}
      {moving && <MoveDialog station={station} drone={moving} onClose={() => setMoving(null)} />}
      {dialog === 'deactivate' && (
        <ReasonDialog
          title={`Ngưng ${station.name}?`}
          description={
            flying.length
              ? `Nhiệm vụ ${flying[0].ticket.code} đang bay và dùng trạm này nên chưa ngưng được.`
              : planned.length
                ? `${planned.length} chuyến chưa bay dùng trạm này sẽ cần lập lại kế hoạch: ${planned.map(({ ticket }) => ticket.code).join(', ')}.`
                : 'Trạm đã ngưng không chọn được khi lập kế hoạch. Có thể mở lại sau.'
          }
          label="Lý do ngưng"
          confirm="Ngưng trạm"
          danger
          onClose={close}
          onConfirm={(text) =>
            problemOf(run((draft, actor) => deactivateStation(draft, actor, station.id, text), 'Đã ngưng trạm.'))
          }
        />
      )}
      {dialog === 'reopen' && (
        <ConfirmDialog
          title={`Mở lại ${station.name}?`}
          description="Trạm sẽ chọn được khi lập kế hoạch bay."
          confirm="Mở lại"
          onClose={close}
          onConfirm={() => problemOf(run((draft, actor) => reopenStation(draft, actor, station.id), 'Đã mở lại trạm.'))}
        />
      )}
    </>
  )
}

function PlanWarning({ droneId }: { droneId: string }) {
  const { data } = useRequests()
  const plans = plansNeedingDrone(data, droneId)
  if (!plans.length) return null
  return (
    <Notice tone="warning" className="">
      Chuyến bay {plans.map(({ ticket }) => ticket.code).join(', ')} đang lấy drone này từ trạm hiện tại và sẽ cần chọn
      lại drone.
    </Notice>
  )
}

function AssignDialog({
  station,
  drones,
  onClose,
}: {
  station: Station
  drones: DroneResource[]
  onClose: () => void
}) {
  const { data, run } = useRequests()
  const [droneId, setDroneId] = useState('')
  const drone = drones.find((item) => item.id === droneId)
  const placeOf = (id: string) => {
    const at = data.droneStations[id]
    return at ? `đang ở ${data.stations.find((item) => item.id === at)?.name ?? at}` : 'chưa có trạm'
  }
  return (
    <ActionDialog
      title={`Gán drone vào ${station.name}`}
      description={`Đang có ${dronesAt(data, station.id).length}/${station.capacity} drone.`}
      confirm="Gán drone"
      onClose={onClose}
      onConfirm={() =>
        drone
          ? problemOf(
              run((draft, actor) => moveDrone(draft, actor, drone, station.id), `Đã gán ${drone.name} vào trạm.`),
            )
          : 'Vui lòng chọn drone'
      }
    >
      <Field label="Drone" htmlFor="assign-drone" required>
        <Select
          id="assign-drone"
          value={droneId}
          placeholder="Chọn drone"
          options={drones
            .filter((item) => data.droneStations[item.id] !== station.id)
            .map((item) => ({ value: item.id, label: `${item.name} · ${item.model} · ${placeOf(item.id)}` }))}
          onChange={setDroneId}
        />
      </Field>
      {drone && <PlanWarning droneId={drone.id} />}
    </ActionDialog>
  )
}

function MoveDialog({ station, drone, onClose }: { station: Station; drone: DroneResource; onClose: () => void }) {
  const { data, run } = useRequests()
  const [target, setTarget] = useState('')
  return (
    <ActionDialog
      title={`Chuyển hoặc gỡ ${drone.name}`}
      description={`Đang ở ${station.name}.`}
      confirm={target ? 'Chuyển trạm' : 'Gỡ khỏi trạm'}
      onClose={onClose}
      onConfirm={() =>
        problemOf(
          run(
            (draft, actor) => moveDrone(draft, actor, drone, target || null),
            target ? `Đã chuyển ${drone.name}.` : `Đã gỡ ${drone.name} khỏi trạm.`,
          ),
        )
      }
    >
      <Field label="Chuyển tới" htmlFor="move-station">
        <Select
          id="move-station"
          value={target}
          placeholder="Không chuyển, chỉ gỡ khỏi trạm"
          options={data.stations
            .filter((item) => item.active && item.id !== station.id)
            .map((item) => ({
              value: item.id,
              label: `${item.name} · ${dronesAt(data, item.id).length}/${item.capacity} drone`,
            }))}
          onChange={setTarget}
        />
      </Field>
      <PlanWarning droneId={drone.id} />
    </ActionDialog>
  )
}
