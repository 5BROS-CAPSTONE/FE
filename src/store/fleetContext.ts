import type { FleetCommand } from '@/features/fleet/fleetCommands'
import { createContext, useContext } from 'react'
import type { FleetData } from '@/features/fleet/fleetRules'
import type { Battery, Drone, UavProfile } from '@/types'
import type { RunResult } from './useSampleStore'

export interface FleetStore extends FleetData {
  send?: <T>(command: FleetCommand<T>, success: string) => Promise<T>
  /** Tải ngầm lại từ máy chủ; lỗi thì giữ bản đang xem. Bản demo không có. */
  reload?: () => Promise<void>
  /** Đang tải phần riêng của mục vừa chọn; dữ liệu chung vẫn xem được. */
  refreshing?: boolean
  data: FleetData
  toast: string | null
  notify: (message: string) => void
  getProfile: (id: string) => UavProfile | undefined
  getDrone: (id: string) => Drone | undefined
  /** Batteries currently attached to a drone. */
  batteriesOf: (droneId: string) => Battery[]
  /** Màn hình dùng `useFleetWork` để trạng thái bay và lịch bay luôn đi cùng thao tác. */
  apply: <T>(action: (draft: FleetData) => T, success?: string) => RunResult<T>
}

export const FleetContext = createContext<FleetStore | null>(null)

export function useFleet() {
  const store = useContext(FleetContext)
  if (!store) throw new Error('useFleet must be used inside FleetProvider')
  return store
}
