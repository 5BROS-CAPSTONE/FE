import { formatDay } from '@/features/requests/dates'
import type { NextStep } from '@/features/requests/nextStep'
import { currentSoh, freeSlots, isSohExpired, openTicket, type FleetData } from './fleetRules'
import { fleetPaths } from './paths'

export interface TechnicianItem {
  code: string
  title: string
  icon: string
  step: NextStep
}

/** Việc đang chờ Kỹ thuật viên: phiếu bảo trì chưa đóng, drone chưa bay được, pin cần đo lại. */
export function technicianItems(data: FleetData, now: Date): TechnicianItem[] {
  const act = (title: string, detail: string, cta: string, to: string): NextStep => ({
    needsYou: true,
    title,
    detail,
    cta,
    to,
  })
  const grounded = data.drones
    .filter((drone) => drone.status === 'unavailable')
    .map((drone) => {
      const ticket = openTicket(data, drone.id)
      const missing = freeSlots(data, drone).length
      return {
        code: drone.serial,
        title: drone.name,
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
    .filter((battery) => !battery.retiredAt && isSohExpired(battery, now))
    .map((battery) => ({
      code: 'Pin',
      title: battery.code,
      icon: 'monitor_heart',
      step: act(
        `SoH đo từ ${formatDay(currentSoh(battery).date)}, cần đo lại`,
        '',
        'Cập nhật SoH',
        fleetPaths.soh(battery.code),
      ),
    }))
  return [...grounded, ...old]
}
