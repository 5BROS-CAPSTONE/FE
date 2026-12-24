import type { AppRole, BackendRole, Permission } from '@/auth/model'

/** Bảng quyền dùng riêng cho chế độ demo (không có BE trả /auth/me/permissions). */
export const rolePermissions: Record<BackendRole, Permission[]> = {
  ADMIN: [
    'user:read',
    'user:create',
    'user:update',
    'user:assign-roles',
    'area:read',
    'area:create',
    'area:update',
    'uav-profile:read',
    'uav-profile:create',
    'uav-profile:update',
    'drone:read',
    'drone:create',
    'drone:update',
    'audit:read',
    'audit:read-operations',
    'mission-type:read',
    'mission-type:create',
    'mission-type:update',
    'operating-config:read',
    'system-setting:read',
    'system-setting:update',
  ],
  MANAGER: [
    'area:read',
    'area:create',
    'area:update',
    'uav-profile:read',
    'drone:read',
    'mission-type:read',
    'operating-config:read',
    'audit:read-operations',
  ],
  EXPERT: [
    'uav-profile:read',
    'uav-profile:create',
    'uav-profile:update',
    'mission-type:read',
    'mission-type:update-capabilities',
    'operating-config:read',
    'operating-config:update',
  ],
  OPERATOR: ['operating-config:read'],
  // Nhóm chốt 24/12/2026: Expert và Kỹ thuật viên cùng quản lý UAV Profile; drone chỉ Kỹ thuật viên.
  TECHNICIAN: [
    'uav-profile:read',
    'uav-profile:create',
    'uav-profile:update',
    'drone:read',
    'drone:create',
    'drone:update',
    'operating-config:read',
  ],
}

export function demoPermissionsFor(roles: readonly AppRole[]): Permission[] {
  const result = new Set<Permission>()
  for (const role of roles) {
    if (role === 'CUSTOMER') continue
    for (const permission of rolePermissions[role] ?? []) {
      result.add(permission)
    }
  }
  return [...result]
}
