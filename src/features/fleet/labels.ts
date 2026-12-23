import type { BadgeTone } from '@/components/ui/Badge'
import type { BatteryStatus, Capability, DroneStatus, MaintenanceTicket, SohSource, UnavailableKind } from '@/types'

export const droneStatusLabels: Record<DroneStatus, string> = {
  available: 'Sẵn sàng',
  'in-mission': 'Đang bay',
  unavailable: 'Không khả dụng',
  retired: 'Ngưng sử dụng',
}
export const droneStatusTones: Record<DroneStatus, BadgeTone> = {
  available: 'success',
  'in-mission': 'info',
  unavailable: 'warning',
  retired: 'muted',
}
export const unavailableLabels: Record<UnavailableKind, string> = {
  NO_BATTERY: 'Thiếu pin',
  MAINTENANCE: 'Đang bảo trì',
  OTHER: 'Lý do khác',
}

export const batteryStatusLabels: Record<BatteryStatus, string> = {
  attached: 'Đang gắn',
  unassigned: 'Chưa gán',
  retired: 'Ngưng sử dụng',
}
export const batteryStatusTones: Record<BatteryStatus, BadgeTone> = {
  attached: 'success',
  unassigned: 'info',
  retired: 'muted',
}

export const sohSourceLabels: Record<SohSource, string> = {
  INIT: 'Khởi tạo',
  MANUAL: 'Nhập tay',
  IMPORT: 'Nhập từ file',
}

export const capabilityLabels: Record<Capability, string> = {
  SPRAY: 'Phun thuốc',
  FERTILIZE: 'Rải hạt, phân',
  SURVEY: 'Khảo sát, chụp ảnh',
}
export const capabilities = Object.keys(capabilityLabels) as Capability[]

export const maintenanceState = ({ result }: Pick<MaintenanceTicket, 'result'>): { label: string; tone: BadgeTone } =>
  result === 'DONE'
    ? { label: 'Hoàn thành', tone: 'success' }
    : result
      ? { label: 'Chưa hoàn thành', tone: 'danger' }
      : { label: 'Đang bảo trì', tone: 'warning' }
