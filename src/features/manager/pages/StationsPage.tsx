import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Badge } from '@/components/ui/Badge'
import Button from '@/components/ui/Button'
import EmptyState from '@/components/ui/EmptyState'
import Icon from '@/components/ui/Icon'
import { inputClass } from '@/components/ui/inputClass'
import MetricCard from '@/components/ui/MetricCard'
import PageHeading from '@/components/ui/PageHeading'
import Panel from '@/components/ui/Panel'
import { useRequests } from '@/features/requests/requestsContext'
import StationMap from '../components/StationMap'
import { staffPaths } from '../paths'
import { dronesAt } from '../stationRules'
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
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div role="group" aria-label="Lọc theo tình trạng" className="ui-chips">
          {states.map((item) => (
            <button
              key={item.value}
              type="button"
              aria-pressed={state === item.value}
              onClick={() => filter({ tinhTrang: item.value })}
            >
              {item.label}
            </button>
          ))}
        </div>
        <input
          type="search"
          aria-label="Tìm trạm"
          placeholder="Tìm theo mã, tên, địa chỉ"
          className={`${inputClass()} w-full sm:min-w-60 sm:flex-1`}
          value={search}
          onChange={(event) => filter({ tim: event.target.value })}
        />
      </div>
      {stations.length ? (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <Panel title="Danh sách trạm" className="h-full">
            <ul className="divide-y divide-outline-variant">
              {stations.map((station) => (
                <li key={station.id}>
                  <Link
                    to={staffPaths.station(station.id)}
                    className="flex min-h-20 items-center gap-4 px-5 py-4 hover:bg-surface-container-low"
                  >
                    <span className="ticket-row-icon">
                      <Icon name="home_pin" size={20} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <strong className="block font-semibold">{station.name}</strong>
                      <small className="block text-body-sm text-on-surface-variant">
                        {station.id} · {dronesAt(data, station.id).length}/{station.capacity} drone · bán kính{' '}
                        {station.radiusKm} km
                      </small>
                    </span>
                    <Badge tone={station.active ? 'success' : 'muted'}>
                      {station.active ? 'Hoạt động' : 'Đã ngưng'}
                    </Badge>
                    <Icon name="chevron_right" size={20} className="text-on-surface-variant" />
                  </Link>
                </li>
              ))}
            </ul>
          </Panel>
          <Panel title="Vị trí và bán kính phục vụ" className="h-full">
            <div className="p-4">
              <StationMap
                title="Bản đồ các trạm"
                stations={stations.map((station) => ({ ...station, label: station.id }))}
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
    </>
  )
}
