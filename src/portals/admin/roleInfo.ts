import { allPermissions, type AppRole } from '@/auth/model'

/** Nhãn tiếng Việt cho quyền dạng "tài-nguyên:hành-động", dùng chung giữa màn Vai trò và Chi tiết tài khoản. */
export const resourceLabels: Record<string, string> = {
  user: 'Tài khoản',
  area: 'Khu vực canh tác',
  'uav-profile': 'UAV Profile',
  drone: 'Drone',
  battery: 'Pin',
  audit: 'Nhật ký hoạt động',
  'mission-type': 'Loại nhiệm vụ',
  'operating-config': 'Thiết lập vận hành',
  'system-setting': 'Cấu hình hệ thống',
  weather: 'Thời tiết',
}

export const resourceIcons: Record<string, string> = {
  user: 'group',
  area: 'landscape',
  'uav-profile': 'badge',
  drone: 'flight',
  battery: 'battery_charging_full',
  audit: 'history',
  'mission-type': 'category',
  'operating-config': 'tune',
  'system-setting': 'settings_applications',
  weather: 'partly_cloudy_day',
}

export const actionText: Record<string, string> = {
  read: 'Xem',
  create: 'Tạo mới',
  update: 'Sửa',
  retire: 'Ngưng sử dụng',
  'assign-roles': 'Đổi vai trò',
  'update-capabilities': 'Chọn năng lực drone',
  'read-operations': 'Xem phần nghiệp vụ',
}

export const roleDescriptions: Partial<Record<AppRole, string>> = {
  ADMIN: 'Quản trị người dùng, quyền truy cập và cấu hình hệ thống.',
  MANAGER: 'Tiếp nhận phiếu, lập kế hoạch và phê duyệt nhiệm vụ.',
  EXPERT: 'Luật an toàn, thiết lập vận hành, năng lực drone và rà soát model.',
  OPERATOR: 'Kiểm tra trước bay, thực hiện và ghi kết quả lượt bay.',
  TECHNICIAN: 'Quản lý drone, pin và bảo trì.',
  CUSTOMER: 'Gửi phiếu yêu cầu, theo dõi nhiệm vụ của trang trại mình.',
}

export const roleIcons: Record<AppRole, string> = {
  ADMIN: 'admin_panel_settings',
  MANAGER: 'assignment_ind',
  EXPERT: 'psychology',
  OPERATOR: 'flight_takeoff',
  TECHNICIAN: 'build',
  CUSTOMER: 'agriculture',
}

/** Ví dụ "Drone: Sửa". */
export function permissionLabel(permission: string) {
  const [resource, action = ''] = permission.split(':')
  return `${resourceLabels[resource] ?? resource}: ${actionText[action] ?? action}`
}

export const permissionLabels = Object.fromEntries(allPermissions.map((item) => [item, permissionLabel(item)]))

/** Gom quyền theo tài nguyên, giữ thứ tự xuất hiện. */
export function groupPermissions(permissions: readonly string[]) {
  const groups = new Map<string, string[]>()
  for (const permission of permissions) {
    const [resource, action = ''] = permission.split(':')
    groups.set(resource, [...(groups.get(resource) ?? []), action])
  }
  return [...groups].map(([resource, actions]) => ({
    resource,
    label: resourceLabels[resource] ?? resource,
    actions: actions.map((action) => actionText[action] ?? action),
  }))
}
