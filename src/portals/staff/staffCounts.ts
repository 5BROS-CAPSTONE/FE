import type { NavCounts } from '@/app/navigation'
import type { AppRole, Permission } from '@/auth/model'
import { awaitsOpinion, expertTickets } from '@/features/expert/expertTickets'
import { expertPaths } from '@/features/expert/paths'
import type { FleetData } from '@/features/fleet/fleetRules'
import { technicianItems } from '@/features/fleet/technicianItems'
import { staffPaths } from '@/features/manager/paths'
import { openProposals } from '@/features/manager/reports'
import { staffItems } from '@/features/manager/staffItems'
import { flightItems } from '@/features/operator/operatorItems'
import { operatorPaths } from '@/features/operator/paths'
import type { RequestsData } from '@/features/requests/types'

interface StaffWork {
  roles: AppRole[]
  data: RequestsData
  me: string
  fleet: FleetData
  now: Date
  can: (permission: Permission) => boolean
}

/**
 * Số việc trên thanh bên của nhân viên. Lấy từ chính các danh sách ở trang Tổng quan
 * nên hai nơi luôn khớp nhau.
 */
export function staffCounts({ roles, data, me, fleet, now, can }: StaffWork): NavCounts {
  const counts: NavCounts = {}
  if (roles.includes('MANAGER')) {
    const waiting = staffItems(data, me).filter((item) => item.group === 'action')
    counts[staffPaths.missionTickets] = waiting.filter((item) => item.kind === 'mission').length
    counts[staffPaths.fieldTickets] = waiting.filter((item) => item.kind === 'field').length
  }
  if (roles.includes('OPERATOR'))
    counts[operatorPaths.flights] = flightItems(data, me, now).filter((item) => item.group === 'action').length
  if (roles.includes('EXPERT')) {
    counts[expertPaths.tickets] = expertTickets(data, me).filter((ticket) => awaitsOpinion(ticket, me)).length
    counts[staffPaths.overrides] = data.overrides.filter((item) => !item.review).length + openProposals(data).length
  }
  if (roles.includes('TECHNICIAN'))
    for (const { menu } of technicianItems(fleet, now, can)) counts[menu] = (counts[menu] ?? 0) + 1
  return counts
}
