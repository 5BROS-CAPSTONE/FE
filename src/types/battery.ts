export type BatteryStatus = 'attached' | 'unassigned' | 'retired'

export type SohSource = 'INIT' | 'MANUAL' | 'IMPORT'

/** Một lần đo SoH. Đo lại thì thêm bản mới, không ghi đè. */
export interface SohReading {
  /** YYYY-MM-DD */
  date: string
  value: number
  source: SohSource
  by: string
}

/** Một lần gắn pin vào drone; `to` là null khi pin vẫn đang gắn. */
export interface BatteryMount {
  droneId: string
  slot: number
  from: string
  to: string | null
  by: string
  removedBy: string
  reason: string
}

export interface Battery {
  /** Mã máy, chỉ có khi lấy từ máy chủ. */
  id?: string
  expired?: boolean
  retired?: boolean
  code: string
  /** Dòng drone dùng được pin này. */
  profileId: string
  capacityAh: number
  droneId: string | null
  slot: number | null
  attachedAt: string | null
  retiredAt: string | null
  addedAt: string
  addedBy: string
  /** Mới nhất đứng đầu. */
  soh: SohReading[]
  mounts: BatteryMount[]
}
