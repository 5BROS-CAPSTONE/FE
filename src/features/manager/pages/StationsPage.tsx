import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Badge } from '@/components/ui/Badge'
import Button from '@/components/ui/Button'
import DataTable, { RowActions } from '@/components/ui/DataTable'
import EmptyState from '@/components/ui/EmptyState'
import MetricCard from '@/components/ui/MetricCard'
import PageHeading from '@/components/ui/PageHeading'
import Panel from '@/components/ui/Panel'
import ListFilters from '@/features/fleet/components/ListFilters'
import { useRequests } from '@/features/requests/requestsContext'
import IntakePanel from '../components/IntakePanel'
import StationDialogs, { type StationDialog } from '../components/StationDialogs'
import StationMap from '../components/StationMap'
import { staffPaths } from '../paths'
import { droneLock, dronesAt } from '../stationRules'
import { useDroneResources } from '../useDroneResources'

const states = [
  { value: '', label: 'Tất cả' },
  { value: 'active', label: 'Đang hoạt động' },
  { value: 'inactive', label: 'Đã ngưng' },
]

export default function StationsPage() {
  const { data } = useRequests()
  const drones = useDroneResources()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const state = states.find((item) => item.value === params.get('tinhTrang'))?.value ?? ''
  const search = params.get('tim') ?? ''
  const keyword = search.trim().toLocaleLowerCase('vi')
  const active = data.stations.filter((station) => station.active)
  const stations = data.stations.filter(
    (station) =>
      (!state || station.active === (state === 'active')) &&
      [station.id, station.name, station.address].join(' ').toLocaleLowerCase('vi').includes(keyword),
  )
  const [picked, setPicked] = useState<{ id: string; dialog: StationDialog } | null>(null)
  const chosen = data.stations.find((station) => station.id === picked?.id)
  /** Drone ở trạm dùng được ngay: không hỏng, không đang bay hay chờ tiếp nhận. */
  const ready = (id: string) =>
    drones.filter((drone) => data.droneStations[drone.id] === id && !drone.problem && !droneLock(data, drone.id)).length
  const assigned = active.reduce((sum, station) => sum + dronesAt(data, station.id).length, 0)
  const filter = (next: Record<string, string>) =>
    setParams(
      Object.entries({ tinhTrang: state, tim: search, ...next }).filter(([, value]) => value),
      { replace: true },
    )
  return (
    <>
      <PageHeading
        title="Trạm drone"
        subtitle="Nơi để drone và sạc pin. Trạm đang hoạt động dùng được khi lập kế hoạch bay từ trạm."
        actions={
          <Button icon="add" onClick={() => navigate(staffPaths.newStation)}>
            Thêm trạm
          </Button>
        }
      />
      <section className="home-metrics" aria-label="Số liệu trạm">
        <MetricCard label="Tổng số trạm" value={data.stations.length} />
        <MetricCard label="Đang hoạt động" value={active.length} />
        <MetricCard
          label="Drone ở trạm / sức chứa"
          value={`${assigned}/${active.reduce((sum, station) => sum + station.capacity, 0)}`}
        />
        <MetricCard label="Drone chưa có trạm" value={drones.filter((drone) => !data.droneStations[drone.id]).length} />
      </section>
      <div className="mb-5">
        <IntakePanel />
      </div>
      <ListFilters
        label="Lọc theo tình trạng"
        chips={states.map((item) => ({
          ...item,
          count: data.stations.filter((station) => !item.value || station.active === (item.value === 'active')).length,
        }))}
        value={state}
        onChip={(tinhTrang) => filter({ tinhTrang })}
        search={search}
        placeholder="Tìm theo mã, tên, địa chỉ"
        onSearch={(tim) => filter({ tim })}
      />
      {stations.length ? (
        <div className="space-y-5">
          <div className="operation-panel overflow-hidden bg-surface-container-lowest">
            <DataTable
              label="Danh sách trạm"
              rows={stations}
              keyOf={(station) => station.id}
              unit="trạm"
              resetKey={params.toString()}
              columns={[
                {
                  label: 'Trạm',
                  cell: (station) => (
                    <>
                      <Link to={staffPaths.station(station.id)}>{station.name}</Link>
                      <small>
                        {station.id} · {station.address}
                      </small>
                    </>
                  ),
                },
                { label: 'Bán kính', cell: (station) => `${station.radiusKm} km` },
                {
                  label: 'Drone / sức chứa',
                  cell: (station) => `${dronesAt(data, station.id).length}/${station.capacity}`,
                },
                { label: 'Sẵn sàng', cell: (station) => ready(station.id) },
                { label: 'Điểm hạ', cell: (station) => station.points.filter((point) => point.active).length },
                {
                  label: 'Trạng thái',
                  cell: (station) => (
                    <Badge tone={station.active ? 'success' : 'muted'}>
                      {station.active ? 'Hoạt động' : 'Đã ngưng'}
                    </Badge>
                  ),
                },
                {
                  label: 'Thao tác',
                  cell: (station) => {
                    const open = (dialog: StationDialog) => () => setPicked({ id: station.id, dialog })
                    return (
                      <RowActions
                        name={station.name}
                        view={staffPaths.station(station.id)}
                        onEdit={() => navigate(staffPaths.editStation(station.id))}
                        menu={
                          station.active
                            ? [
                                { label: 'Gán / gỡ drone', onClick: open('assign') },
                                { label: 'Ngưng sử dụng', danger: true, onClick: open('deactivate') },
                              ]
                            : [{ label: 'Mở lại', onClick: open('reopen') }]
                        }
                      />
                    )
                  },
                },
              ]}
            />
          </div>
          <Panel title="Vị trí và bán kính phục vụ">
            <div className="p-4">
              <StationMap
                title="Bản đồ các trạm"
                stations={stations.map((station) => ({ ...station, label: station.name }))}
                onSelect={(id) => navigate(staffPaths.station(id))}
              />
            </div>
          </Panel>
        </div>
      ) : (
        <EmptyState icon="search_off" title="Không có trạm nào khớp">
          <Button variant="outline" className="mt-2" onClick={() => setParams({}, { replace: true })}>
            Xem tất cả trạm
          </Button>
        </EmptyState>
      )}
      {chosen && <StationDialogs open={picked!.dialog} station={chosen} onClose={() => setPicked(null)} />}
    </>
  )
}
