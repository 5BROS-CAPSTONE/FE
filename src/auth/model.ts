export type Portal = 'admin' | 'staff' | 'customer'
export const loginPath = (portal: Portal) => (portal === 'customer' ? '/dang-nhap' : `/${portal}/dang-nhap`)
export const staffRoles = ['MANAGER', 'EXPERT', 'OPERATOR', 'TECHNICIAN'] as const
export type BackendRole = 'ADMIN' | (typeof staffRoles)[number]
export type AppRole = BackendRole | 'CUSTOMER'
export const allPermissions = [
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
  'uav-profile:retire',
  'drone:read',
  'drone:create',
  'drone:update',
  'battery:read',
  'battery:create',
  'battery:update',
  'audit:read',
  'audit:read-operations',
  'mission-type:read',
  'mission-type:create',
  'mission-type:update',
  'mission-type:update-capabilities',
  'operating-config:read',
  'operating-config:update',
  'system-setting:read',
  'system-setting:update',
  'weather:read',
] as const

export type Permission = (typeof allPermissions)[number]

const permissionSet: ReadonlySet<string> = new Set(allPermissions)

export function isPermission(value: unknown): value is Permission {
  return typeof value === 'string' && permissionSet.has(value)
}

export function filterPermissions(values: unknown): Permission[] {
  if (!Array.isArray(values)) return []
  const unique = new Set<Permission>()
  for (const value of values) {
    if (isPermission(value)) unique.add(value)
  }
  return [...unique]
}

/** Hồ sơ khách hàng của tài khoản CUSTOMER (bảng customer_profiles); null với tài khoản nhân viên. */
export interface CustomerProfile {
  displayName: string
  phone: string | null
}

export interface AuthUser {
  id: string
  email: string
  fullName: string
  roles: AppRole[]
  status: 'ACTIVE' | 'DISABLED'
  createdAt: string
  updatedAt: string
  customerId?: string
  customerProfile?: CustomerProfile | null
  /** Khách hàng chưa dùng link kích hoạt để tự đặt mật khẩu. */
  activationPending?: boolean
}

export interface AuthSession {
  accessToken: string
  expiresAt: string
  /** Chỉ có ở chế độ api. Mỗi refresh token dùng một lần. */
  refreshToken?: string
  /** Mốc tối đa của phiên; qua mốc này phải đăng nhập lại. */
  refreshExpiresAt?: string
  user: AuthUser
  permissions: Permission[]
  portal: Portal
  mode: 'demo' | 'api'
}

export interface LoginResponse {
  accessToken: string
  tokenType: string
  expiresIn: number
  expiresAt: string
  refreshToken?: string
  refreshExpiresAt?: string
  user: AuthUser
}

export const portalInfo: Record<Portal, { label: string; shortLabel: string; icon: string; description: string }> = {
  admin: {
    label: 'Cổng quản trị',
    shortLabel: 'Quản trị',
    icon: 'admin_panel_settings',
    description: 'Quản lý tài khoản và quyền truy cập hệ thống.',
  },
  staff: {
    label: 'Cổng nhân viên',
    shortLabel: 'Staff',
    icon: 'engineering',
    description: 'Điều phối hoạt động và quản lý đội bay nông nghiệp.',
  },
  customer: {
    label: 'Cổng khách hàng',
    shortLabel: 'Khách hàng',
    icon: 'agriculture',
    description: 'Quản lý khu vực canh tác và theo dõi phiếu yêu cầu.',
  },
}

export const roleLabels: Record<AppRole, string> = {
  ADMIN: 'Quản trị hệ thống',
  MANAGER: 'Quản lý vận hành',
  EXPERT: 'Chuyên gia an toàn',
  OPERATOR: 'Điều khiển drone',
  TECHNICIAN: 'Kỹ thuật viên bảo trì',
  CUSTOMER: 'Khách hàng',
}

export function canUsePortal(user: AuthUser, portal: Portal) {
  if (user.status !== 'ACTIVE') return false
  if (portal === 'admin') return user.roles.includes('ADMIN')
  if (portal === 'customer') return user.roles.includes('CUSTOMER')
  return user.roles.some((role) => (staffRoles as readonly string[]).includes(role))
}

export function hasPermission(permissions: readonly Permission[] | undefined, permission: Permission) {
  return permissions?.includes(permission) ?? false
}

export function portalPath(portal: Portal, path = '') {
  if (/^\/(admin|staff|customer|dang-nhap)(\/|\?|$)/.test(path)) return path
  return `/${portal}${path.startsWith('/') ? path : `/${path}`}`
}

/** Khách luôn vào Tổng quan sau khi đăng nhập; nhân viên và quản trị thì trở lại trang đang mở dở. */
export const landingAfterLogin = (from: unknown, portal: Portal) =>
  portal === 'customer' ? '/customer' : returnPathAfterLogin(from, portal)

export function returnPathAfterLogin(from: unknown, portal: Portal): string {
  const home = `/${portal}`
  if (typeof from !== 'string') return home
  const login = loginPath(portal)
  if (from === login || from.startsWith(`${login}?`) || from.startsWith(`${login}#`) || from.startsWith(`${login}/`)) {
    return home
  }
  if (from === home || from.startsWith(`${home}/`)) return from
  return home
}
