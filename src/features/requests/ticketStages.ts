import type { TicketStatus } from './types'

export interface TicketStage {
  title: string
  icon: string
  /** Ai làm gì ở bước này, ngắt sẵn thành hai dòng cho sơ đồ. */
  lines: [string, string]
}

export const ticketStages: TicketStage[] = [
  { title: 'Gửi phiếu', icon: 'send', lines: ['Khách hàng', 'gửi yêu cầu'] },
  { title: 'Xem xét', icon: 'search', lines: ['Đội vận hành', 'kiểm tra thông tin'] },
  { title: 'Xử lý', icon: 'build', lines: ['Đội vận hành', 'thực hiện yêu cầu'] },
  { title: 'Có kết quả', icon: 'fact_check', lines: ['Khách hàng xem', 'và xác nhận'] },
  { title: 'Hoàn tất', icon: 'task_alt', lines: ['Khách đồng ý,', 'phiếu được đóng'] },
]

/** Mốc đang diễn ra; bằng số mốc nghĩa là đã xong hết. */
export function stageOf(status: TicketStatus, accepted: boolean) {
  if (status === 'DRAFT') return 0
  if (status === 'CLOSED') return ticketStages.length
  if (status === 'RESOLVED') return 3
  if (status === 'IN_PROGRESS' || status === 'RE_OPEN' || accepted) return 2
  return 1
}
