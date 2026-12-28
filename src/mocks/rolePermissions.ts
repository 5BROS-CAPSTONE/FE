import { allPermissions, type AppRole, type BackendRole, type Permission } from '@/auth/model'

/** Quyền mặc định, dùng riêng cho chế độ demo (không có BE trả /auth/me/permissions). */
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
    'drone:read',
    'battery:read',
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
    'weather:read',
  ],
  EXPERT: [
    'uav-profile:read',
    'uav-profile:create',
    'uav-profile:update',
    'uav-profile:retire',
    'mission-type:read',
    'mission-type:update-capabilities',
    'operating-config:read',
    'operating-config:update',
    'weather:read',
  ],
  OPERATOR: ['operating-config:read', 'weather:read'],
  // Nhóm chốt 24/12/2026: Expert và Kỹ thuật viên cùng quản lý UAV Profile; drone và pin chỉ Kỹ thuật viên; Admin chỉ xem.
  TECHNICIAN: [
    'uav-profile:read',
    'uav-profile:create',
    'uav-profile:update',
    'uav-profile:retire',
    'drone:read',
    'drone:create',
    'drone:update',
    'battery:read',
    'battery:create',
    'battery:update',
    'operating-config:read',
  ],
}

/** Quyền chỉ Admin, chỉ Expert hoặc chỉ Manager được giữ; khớp PermissionRules bên BE. */
const adminOnly = /^(user:|system-setting:|audit:read$)/
const expertOnly: Permission[] = ['mission-type:update-capabilities', 'operating-config:update']

/** Quyền Admin chỉnh được cho một vai trò ở chế độ demo; chế độ api do máy chủ trả về. */
export const demoAdjustable = (role: AppRole): Permission[] =>
  role === 'ADMIN' || role === 'CUSTOMER'
    ? []
    : allPermissions.filter(
        (permission) =>
          !adminOnly.test(permission) &&
          !expertOnly.includes(permission) &&
          (role === 'MANAGER' || !permission.startsWith('area:')) &&
          !(role === 'EXPERT' && ['mission-type:read', 'operating-config:read'].includes(permission)),
      )

export interface DemoRoleChange {
  permissions: Permission[]
  updatedByName: string
  updatedAt: string
  version: number
}

export const demoRolesKey = 'smartdronehub-role-permissions-v1:demo'

/** Quyền Admin đã chỉnh, lưu trên trình duyệt để đăng nhập vai trò khác vẫn thấy. */
export function readDemoRoleChanges(): Partial<Record<AppRole, DemoRoleChange>> {
  try {
    return JSON.parse(window.localStorage.getItem(demoRolesKey) ?? '{}') as Partial<Record<AppRole, DemoRoleChange>>
  } catch {
    return {}
  }
}

export function writeDemoRoleChanges(changes: Partial<Record<AppRole, DemoRoleChange>>) {
  window.localStorage.setItem(demoRolesKey, JSON.stringify(changes))
}

export function demoPermissionsFor(roles: readonly AppRole[]): Permission[] {
  const changes = readDemoRoleChanges()
  const result = new Set<Permission>()
  for (const role of roles) {
    if (role === 'CUSTOMER') continue
    for (const permission of changes[role]?.permissions ?? rolePermissions[role] ?? []) {
      result.add(permission)
    }
  }
  return [...result]
}
