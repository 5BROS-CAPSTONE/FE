import { attachedTo, currentSoh, freeSlots, isSohExpired, type FleetData } from '@/features/fleet/fleetRules'
import type { Drone } from '@/types'

/** Dáng của mô hình 3D, suy ra từ trạng thái drone chứ không phải từ vị trí thật. */
export type DronePose = 'ready' | 'flying' | 'repair' | 'waiting' | 'retired'

export interface StageSlot {
  slot: number
  filled: boolean
  code?: string
  soh?: number | null
  expired?: boolean
  /** Chữ trên nhãn khi không muốn hiện SoH. */
  note?: string
}

export const poseLabels: Record<DronePose, string> = {
  ready: 'Đang đậu, sẵn sàng',
  flying: 'Đang làm nhiệm vụ',
  repair: 'Đang bảo trì',
  waiting: 'Đang đậu, chưa dùng được',
  retired: 'Đã ngưng sử dụng',
}

export function poseOf(drone: Pick<Drone, 'status' | 'unavailableKind'>): DronePose {
  if (drone.status === 'retired') return 'retired'
  if (drone.status === 'in-mission') return 'flying'
  if (drone.status === 'available') return 'ready'
  return drone.unavailableKind === 'MAINTENANCE' ? 'repair' : 'waiting'
}

/** Các vị trí pin của drone để vẽ lên mô hình. */
export function slotsOf(fleet: FleetData, drone: Drone): StageSlot[] {
  const batteries = attachedTo(fleet, drone.id)
  const installed = drone.installedCount ?? batteries.length
  return Array.from({ length: batteries.length + freeSlots(fleet, drone).length }, (_, index) => {
    const battery = batteries.find((item) => item.slot === index + 1)
    return {
      slot: index + 1,
      // Chưa tải xong chi tiết pin thì vẫn biết số pin đã gắn.
      filled: !!battery || (!batteries.length && index < installed),
      code: battery?.code,
      soh: battery && currentSoh(battery)?.value,
      expired: !!battery && isSohExpired(battery, new Date()),
    }
  })
}
