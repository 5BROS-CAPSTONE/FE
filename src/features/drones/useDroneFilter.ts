import { useFleetWork } from '@/features/fleet/useFleetWork'
import { useListParams } from '@/features/fleet/useListParams'
import type { DroneStatus } from '@/types'

/** Drone chưa bay được cần xử lý nên đứng đầu, drone đã ngưng xuống cuối. */
const order: DroneStatus[] = ['unavailable', 'in-mission', 'available', 'retired']

/** Bộ lọc drone trên địa chỉ: `matching` chưa xét trạng thái, `rows` là danh sách cuối. */
export function useDroneFilter() {
  const { drones } = useFleetWork()
  const { get } = useListParams()
  const [status, profileId, search] = [get('tinhTrang'), get('profile'), get('tim')]
  const keyword = search.trim().toLowerCase()
  const matching = drones.filter(
    (drone) =>
      (!profileId || drone.profileId === profileId) && `${drone.name} ${drone.serial}`.toLowerCase().includes(keyword),
  )
  const kept = new URLSearchParams(
    Object.entries({ tinhTrang: status, profile: profileId, tim: search }).filter(([, value]) => value),
  ).toString()
  return {
    status,
    profileId,
    search,
    query: kept && `?${kept}`,
    matching,
    rows: matching
      .filter((drone) => !status || drone.status === status)
      .toSorted((a, b) => order.indexOf(a.status) - order.indexOf(b.status)),
  }
}
