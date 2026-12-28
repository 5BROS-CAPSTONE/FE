import { allPermissions } from './model'

/**
 * Quyền phải có trước, khớp PermissionRules.required bên BE: muốn sửa thì phải xem được; màn drone cần
 * UAV Profile, màn pin cần drone.
 */
export function requiredPermission(permission: string): string | undefined {
  if (permission === 'drone:read') return 'uav-profile:read'
  if (permission === 'battery:read') return 'drone:read'
  if (permission === 'audit:read-operations') return undefined
  const read = `${permission.split(':')[0]}:read`
  return permission !== read && (allPermissions as readonly string[]).includes(read) ? read : undefined
}

/** Bật một quyền kéo theo các quyền nó cần; tắt một quyền thì tắt luôn các quyền cần nó. */
export function togglePermission(permissions: readonly string[], permission: string, on: boolean): string[] {
  const result = new Set(permissions)
  if (on) for (let next: string | undefined = permission; next; next = requiredPermission(next)) result.add(next)
  else {
    result.delete(permission)
    for (const other of permissions)
      for (let next = requiredPermission(other); next; next = requiredPermission(next))
        if (next === permission) result.delete(other)
  }
  return [...result]
}
