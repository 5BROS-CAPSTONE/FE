import type { AppRole } from '@/auth/model'

/** Nhãn tiếng Việt cho quyền dạng "tài-nguyên:hành-động", dùng chung giữa màn Vai trò và Chi tiết tài khoản. */
export const resourceLabels: Record<string, string> = {
  user: 'Tài khoản',
  area: 'Khu vực canh tác',
  'uav-profile': 'UAV Profile',
  drone: 'Drone',
  audit: 'Nhật ký thao tác',
  'system-setting': 'Cấu hình hệ thống',
}

export const actionText: Record<string, string> = {
  read: 'Xem',
  create: 'Tạo mới',
  update: 'Sửa',
  'assign-roles': 'Đổi vai trò',
  'read-operations': 'Xem phần nghiệp vụ',
}

export const roleDescriptions: Partial<Record<AppRole, string>> = {
  ADMIN: 'Quản trị người dùng, quyền truy cập và cấu hình hệ thống.',
  MANAGER: 'Tiếp nhận phiếu, lập kế hoạch và phê duyệt nhiệm vụ.',
  EXPERT: 'Thông số UAV Profile, luật an toàn và rà soát model.',
  OPERATOR: 'Kiểm tra trước bay, thực hiện và ghi kết quả lượt bay.',
  TECHNICIAN: 'Quản lý drone, pin và bảo trì.',
  CUSTOMER: 'Gửi phiếu yêu cầu, theo dõi nhiệm vụ của trang trại mình.',
}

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
