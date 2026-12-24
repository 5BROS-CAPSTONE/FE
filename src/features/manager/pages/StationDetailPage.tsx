import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Badge } from '@/components/ui/Badge'
import Button from '@/components/ui/Button'
import DataTable from '@/components/ui/DataTable'
import EmptyState from '@/components/ui/EmptyState'
import PageHeading from '@/components/ui/PageHeading'
import Panel from '@/components/ui/Panel'
import Tabs from '@/components/ui/Tabs'
import { FactRows } from '@/features/requests/components/TicketParts'
import { formatMoment } from '@/features/requests/dates'
import TicketNotFound from '@/features/requests/pages/TicketNotFound'
import { useRequests } from '@/features/requests/requestsContext'
import type { Station } from '@/features/requests/types'
import { fieldName } from '../common'
import { LogBadge } from '../components/LogRow'
import StationDialogs, { type StationDialog } from '../components/StationDialogs'
import StationMap from '../components/StationMap'
import { staffPaths } from '../paths'
import { distanceKm, slotText } from '../planning'
import { droneLock, dronesAt, pointUseLabels, stationLogs, stationRole } from '../stationRules'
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
  const { data } = useRequests()
  const navigate = useNavigate()
  const drones = useDroneResources()
  const [tab, setTab] = useState<Tab>('points')
  const [dialog, setDialog] = useState<StationDialog | null>(null)
  const ids = dronesAt(data, station.id)
  const here = drones.filter((drone) => ids.includes(drone.id))
  const logs = stationLogs(data, station.id)
  return (
    <>
      <PageHeading
        crumbs={[{ label: 'Trạm drone', to: '/tram-drone' }, { label: station.id }]}
        title={station.name}
        subtitle={station.address}
        badge={<Badge tone={station.active ? 'success' : 'muted'}>{station.active ? 'Hoạt động' : 'Đã ngưng'}</Badge>}
        actions={
          <>
            <Button variant="outline" icon="edit" onClick={() => navigate(staffPaths.editStation(station.id))}>
              Sửa trạm
            </Button>
            {station.active ? (
              <>
                <Button variant="outline" icon="swap_horiz" onClick={() => setDialog('assign')}>
                  Gán / gỡ drone
                </Button>
                <Button variant="danger-outline" onClick={() => setDialog('deactivate')}>
                  Ngưng trạm
                </Button>
              </>
            ) : (
              <Button icon="restart_alt" onClick={() => setDialog('reopen')}>
                Mở lại trạm
              </Button>
            )}
          </>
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
                  { value: 'plans', label: 'Kế hoạch sắp tới', count: logs.length },
                  { value: 'history', label: 'Lịch sử' },
                ]}
              />
              <div role="tabpanel" aria-label="Nội dung phần đang chọn">
                {tab === 'points' && (
                  <div className="rounded-lg border border-outline-variant">
                    <DataTable
                      label="Điểm hạ cánh"
                      rows={station.points}
                      keyOf={(point) => point.code}
                      columns={[
                        { label: 'Mã', cell: (point) => point.code },
                        { label: 'Tên', cell: (point) => point.name },
                        {
                          label: 'Vĩ độ, kinh độ',
                          cell: (point) => (
                            <>
                              {point.position[1]}, {point.position[0]}
                              <small>
                                Cách trạm {Math.round(distanceKm(point.position, station.position) * 1000)} m
                              </small>
                            </>
                          ),
                        },
                        { label: 'Loại', cell: (point) => pointUseLabels[point.use] },
                        {
                          label: 'Trạng thái',
                          cell: (point) => (
                            <Badge tone={point.active ? 'success' : 'muted'}>
                              {point.active ? 'Hoạt động' : 'Đã ngưng'}
                            </Badge>
                          ),
                        },
                      ]}
                    />
                  </div>
                )}
                {tab === 'drones' &&
                  (here.length ? (
                    <div className="rounded-lg border border-outline-variant">
                      <DataTable
                        label="Drone tại trạm"
                        rows={here}
                        keyOf={(drone) => drone.id}
                        columns={[
                          {
                            label: 'Drone',
                            cell: (drone) => (
                              <>
                                {drone.name}
                                <small>{drone.serial}</small>
                              </>
                            ),
                          },
                          { label: 'UAV Profile', cell: (drone) => drone.model },
                          {
                            label: 'Trạng thái',
                            cell: (drone) => droneLock(data, drone.id) || drone.problem || 'Sẵn sàng',
                          },
                          {
                            label: 'Ngày gán',
                            cell: (drone) => {
                              const move = data.droneMoves?.find((item) => item.droneId === drone.id)
                              return move?.to === station.id ? formatMoment(move.at) : '—'
                            },
                          },
                        ]}
                      />
                    </div>
                  ) : (
                    <EmptyState icon="flight" title="Trạm chưa có drone nào" />
                  ))}
                {tab === 'plans' &&
                  (logs.length ? (
                    <div className="rounded-lg border border-outline-variant">
                      <DataTable
                        label="Chuyến sắp tới"
                        rows={logs}
                        keyOf={({ ticket, log }) => `${ticket.code}-${log.number}`}
                        columns={[
                          {
                            label: 'Nhiệm vụ',
                            cell: ({ ticket, log }) => (
                              <>
                                <Link to={staffPaths.log(ticket.code, log.number)}>{ticket.title}</Link>
                                <small>
                                  {ticket.code} · Chuyến {log.number}
                                </small>
                              </>
                            ),
                          },
                          { label: 'Cánh đồng', cell: ({ ticket }) => fieldName(data, ticket.terms.fieldId) },
                          { label: 'Ngày bay', cell: ({ log }) => slotText(log) },
                          { label: 'Vai trò của trạm', cell: ({ log }) => stationRole(log, station.id) },
                          {
                            label: 'Drone',
                            cell: ({ log }) => drones.find((drone) => drone.id === log.droneId)?.name ?? log.droneId,
                          },
                          { label: 'Trạng thái', cell: ({ ticket, log }) => <LogBadge ticket={ticket} log={log} /> },
                        ]}
                      />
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
                ['Địa chỉ', station.address],
                ['Vĩ độ', String(station.position[1])],
                ['Kinh độ', String(station.position[0])],
                ['Bán kính phục vụ', `${station.radiusKm} km`],
                ['Drone / sức chứa', `${ids.length}/${station.capacity}`],
                ['Cổng sạc', String(station.chargePorts)],
                ['Giờ hoạt động', station.hours],
                ['Người phụ trách', station.contact],
                ['Điện thoại', station.phone],
                ['Tạo lúc', station.history.length && formatMoment(station.history[station.history.length - 1].at)],
              ]}
            />
            {station.note && <p className="mt-4 text-body-sm text-on-surface-variant">{station.note}</p>}
          </div>
        </Panel>
      </div>
      <StationDialogs open={dialog} station={station} onClose={() => setDialog(null)} />
    </>
  )
}
