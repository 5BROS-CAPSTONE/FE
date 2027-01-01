import { batteryStatus, isSohExpired } from '@/features/fleet/fleetRules'
import { useFleetWork } from '@/features/fleet/useFleetWork'
import { useListParams } from '@/features/fleet/useListParams'
import type { Battery } from '@/types'

/** Giá trị trên địa chỉ của bộ lọc "SoH quá hạn"; Tổng quan dẫn tới đây bằng giá trị này. */
export const expiredFilter = 'can-do'

export const needsReading = (battery: Battery) =>
  batteryStatus(battery) !== 'retired' && isSohExpired(battery, new Date())

/** Bộ lọc pin trên địa chỉ: `matching` chưa xét tình trạng, `rows` là danh sách cuối. */
export function useBatteryFilter() {
  const { fleet, getDrone } = useFleetWork()
  const { get } = useListParams()
  const [state, profileId, search] = [get('tinhTrang'), get('dong'), get('tim')]
  const keyword = search.trim().toLowerCase()
  const matching = fleet.batteries.filter(
    (battery) =>
      (!profileId || battery.profileId === profileId) &&
      `${battery.code} ${battery.droneId ? getDrone(battery.droneId)?.name : ''}`.toLowerCase().includes(keyword),
  )
  const rows = matching.filter(
    (battery) => !state || (state === expiredFilter ? needsReading(battery) : batteryStatus(battery) === state),
  )
  const kept = new URLSearchParams(
    Object.entries({ tinhTrang: state, dong: profileId, tim: search }).filter(([, value]) => value),
  ).toString()
  return { state, profileId, search, query: kept && `?${kept}`, matching, rows }
}
