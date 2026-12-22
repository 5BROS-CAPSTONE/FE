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
  ],
  MANAGER: ['area:read', 'area:create', 'area:update', 'uav-profile:read', 'drone:read', 'audit:read-operations'],
  EXPERT: ['uav-profile:read', 'uav-profile:create', 'uav-profile:update'],
  OPERATOR: [],
  TECHNICIAN: ['uav-profile:read', 'drone:read', 'drone:create', 'drone:update'],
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
