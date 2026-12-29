import type { DroneStatus } from './drone'
export type ProfileStatus = 'active' | 'retired'

export interface ProfileVersion {
  version: number
  createdAt: string
  createdBy: string
  note: string
  /** Thông số của đúng phiên bản này, để xem lại. */
  specs: ProfileSpecs
}

/** Việc drone làm được theo tài liệu của hãng; không trùng danh sách loại nhiệm vụ. */
export type Capability = 'SPRAY' | 'FERTILIZE' | 'SURVEY'

/** Technical fields of a UAV Profile, taken from the manufacturer's datasheet. */
export interface ProfileSpecs {
  manufacturer: string
  model: string
  emptyWeightKg: number
  mtowKg: number
  maxPayloadKg: number
  batteryCapacityAh: number
  /** Only optional field: some datasheets (e.g. Agras T30) do not publish it. */
  batteryEnergyWh: number | null
  batteriesPerDrone: number
  maxWindMs: number
  minTempC: number
  maxTempC: number
  maxSpeedMs: number
  maxFlightTimeMin: number
  capabilities: Capability[]
  /** Không bắt buộc; rỗng khi chưa ghi. */
  sourceUrl: string
  /** YYYY-MM-DD hoặc rỗng. */
  sourceDate: string
}

export interface UavProfile extends ProfileSpecs {
  activeDroneCount?: number
  using?: { id: string; name: string; serial: string; status: DroneStatus }[]
  id: string
  version: number
  status: ProfileStatus
  updatedAt: string
  versions: ProfileVersion[]
}
