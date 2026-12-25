/** 'in-mission' không lưu lại mà suy ra từ chuyến bay đang diễn ra. */
export type DroneStatus = 'available' | 'in-mission' | 'unavailable' | 'retired'

export type UnavailableKind = 'NO_BATTERY' | 'MAINTENANCE' | 'OTHER'

export interface StatusChange {
  at: string
  by: string
  from: DroneStatus | 'new'
  to: DroneStatus
  reason: string
}

export interface InfoChange {
  at: string
  by: string
  field: string
  from: string
  to: string
}

export interface Drone {
  installedCount?: number
  reservations?: {
    recordId: string
    ticketCode: string
    attemptNo: number
    status: string
    startsAt: string
    endsAt: string
  }[]
  id: string
  name: string
  serial: string
  profileId: string
  status: DroneStatus
  unavailableKind: UnavailableKind | null
  unavailableReason: string | null
  addedAt: string
  history: StatusChange[]
  changes: InfoChange[]
}
