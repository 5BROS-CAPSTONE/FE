import type { BadgeTone } from '@/components/ui/Badge'
import type { FieldAction, FlightStatus, MissionChange, MissionType, Shift, TicketStatus } from './types'

export const ticketStatusLabels: Record<TicketStatus, string> = {
  DRAFT: 'Nháp',
  SUBMITTED: 'Đã gửi',
  UNDER_REVIEW: 'Đang xem xét',
  NEEDS_INFO: 'Cần bổ sung',
  IN_PROGRESS: 'Đang xử lý',
  RESOLVED: 'Đã có kết quả',
  RE_OPEN: 'Yêu cầu xử lý lại',
  CLOSED: 'Đã đóng',
  REJECTED: 'Từ chối',
  CANCELLED: 'Đã hủy',
}

export const ticketStatusTones: Record<TicketStatus, BadgeTone> = {
  DRAFT: 'muted',
  SUBMITTED: 'outline',
  UNDER_REVIEW: 'outline',
  NEEDS_INFO: 'warning',
  IN_PROGRESS: 'warning',
  RESOLVED: 'info',
  RE_OPEN: 'danger',
  CLOSED: 'success',
  REJECTED: 'muted',
  CANCELLED: 'muted',
}

export const ticketStatuses = Object.keys(ticketStatusLabels) as TicketStatus[]

export const fieldActionLabels: Record<FieldAction, string> = {
  ADD_FIELD: 'Thêm cánh đồng',
  EDIT_FIELD: 'Sửa cánh đồng',
  DEACTIVATE_FIELD: 'Ngưng cánh đồng',
}

export const missionTypeLabels: Record<MissionType, string> = {
  SPRAY: 'Phun bảo vệ thực vật',
  IRRIGATE: 'Tưới cây',
  SURVEY: 'Khảo sát cánh đồng',
}

export const shiftLabels: Record<Shift, string> = {
  MORNING: 'Ca sáng (06:00–11:00)',
  AFTERNOON: 'Ca chiều (13:00–18:00)',
}

export const changeStatusLabels: Record<MissionChange['status'], { label: string; tone: BadgeTone }> = {
  PENDING: { label: 'Chờ bạn xác nhận', tone: 'warning' },
  APPROVED: { label: 'Đã đồng ý', tone: 'success' },
  REVISION_REQUESTED: { label: 'Yêu cầu chỉnh lại', tone: 'danger' },
  SUPERSEDED: { label: 'Đã bị thay thế', tone: 'muted' },
}

export const flightStatusLabels: Record<FlightStatus, string> = {
  PLANNED: 'Đã lên lịch',
  IN_FLIGHT: 'Đang bay',
  COMPLETED: 'Hoàn thành',
  ABORTED: 'Dừng giữa chừng',
  CANCELLED: 'Đã hủy',
}

export const flightStatusTones: Record<FlightStatus, BadgeTone> = {
  PLANNED: 'outline',
  IN_FLIGHT: 'warning',
  COMPLETED: 'success',
  ABORTED: 'danger',
  CANCELLED: 'muted',
}

/** Nhãn của câu gửi kèm thao tác trong khung trao đổi. */
export const messageLabels: Partial<Record<string, string>> = {
  REQUEST_INFORMATION: 'Yêu cầu bổ sung thông tin',
  REOPEN: 'Yêu cầu xử lý lại',
}
