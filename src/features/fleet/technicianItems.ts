import { formatDay } from '@/features/requests/dates'
import type { Permission } from '@/auth/model'
import type { AppNotification } from '@/features/requests/types'
import type { NextStep } from '@/features/requests/nextStep'
import { currentSoh, freeSlots, isSohExpired, openTicket, type FleetData } from './fleetRules'
import { fleetPaths } from './paths'

export interface TechnicianItem {
  code: string
  title: string
  icon: string
  /** Lúc drone ngừng bay được; bỏ trống khi không có thời điểm chính xác. */
  at?: string
  step: NextStep
  /** Mục trên thanh bên chứa việc này. */
  menu: string
}

/**
 * Việc đang chờ Kỹ thuật viên: phiếu bảo trì chưa đóng, drone chưa bay được, pin cần đo lại.
 * Việc mà Admin đã bỏ quyền làm thì không liệt kê.
 */
export function technicianItems(
  data: FleetData,
  now: Date,
  can: (permission: Permission) => boolean = () => true,
): TechnicianItem[] {
  const act = (title: string, detail: string, cta: string, to: string): NextStep => ({
    needsYou: true,
    title,
    detail,
    cta,
    to,
  })
  const grounded = data.drones
    .filter(
      (drone) =>
        drone.status === 'unavailable' &&
        can(!openTicket(data, drone.id) && freeSlots(data, drone).length ? 'battery:update' : 'drone:update'),
    )
    .map((drone) => {
      const ticket = openTicket(data, drone.id)
      const missing = freeSlots(data, drone).length
      return {
        code: drone.serial,
        title: drone.name,
        at: drone.history.find((item) => item.to === 'unavailable')?.at,
        menu: ticket ? fleetPaths.maintenanceList : fleetPaths.drones,
        icon: ticket ? 'build' : missing ? 'battery_alert' : 'flight',
        step: ticket
          ? act(
              `Đang bảo trì từ ${formatDay(ticket.startDate)}`,
              ticket.content,
              'Ghi kết quả',
              fleetPaths.maintenanceResult(drone.id, ticket.id),
            )
          : missing
            ? act(`Thiếu ${missing} pin nên chưa bay được`, '', 'Gắn pin', fleetPaths.drone(drone.id, 'pin'))
            : act(drone.unavailableReason ?? 'Chưa bay được', '', 'Xem và mở lại', fleetPaths.drone(drone.id)),
      }
    })
  const old = data.batteries
    .filter((battery) => can('battery:update') && !battery.retired && !battery.retiredAt && isSohExpired(battery, now))
    .map((battery) => ({
      code: 'Pin',
      title: battery.code,
      icon: 'monitor_heart',
      menu: fleetPaths.batteries,
      step: act(
        `SoH đo từ ${formatDay(currentSoh(battery).date)}, cần đo lại`,
        '',
        'Cập nhật SoH',
        fleetPaths.soh(battery.code),
      ),
    }))
  return [...grounded, ...old]
}

/** Việc đang chờ đưa lên chuông; còn chờ thì còn báo, làm xong tự hết. */
export const technicianNotifications = (
  data: FleetData,
  now: Date,
  can?: (permission: Permission) => boolean,
): AppNotification[] =>
  technicianItems(data, now, can).map(({ title, at = '', step }) => ({
    id: `KT-${title}`,
    customerId: '',
    kind: 'fleet',
    code: title,
    text: step.title,
    at,
    read: false,
    to: step.to,
  }))
