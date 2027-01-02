export interface ReplacedPart {
  name: string
  code: string
  quantity: number
  note: string
}

export type MaintenanceResult = 'DONE' | 'NOT_DONE'

/** Phiếu bảo trì; `result` là null khi drone vẫn đang bảo trì. */
export interface MaintenanceTicket {
  id: string
  droneId: string
  content: string
  /** YYYY-MM-DD */
  recordedAt?: string
  startDate: string
  endDate: string | null
  openedBy: string
  closedBy: string
  result: MaintenanceResult | null
  /** Lý do chưa hoàn thành. */
  reason: string
  note: string
  parts: ReplacedPart[]
  /** Số pin lúc đóng phiếu, dạng "1/1". */
  batteries: string
}
