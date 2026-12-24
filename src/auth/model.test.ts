import { describe, expect, it } from 'vitest'
import {
  canUsePortal,
  filterPermissions,
  hasPermission,
  loginPath,
  portalPath,
  returnPathAfterLogin,
  staffRoles,
} from '@/auth/model'
import { demoPermissionsFor } from '@/mocks/rolePermissions'
import { makeUser } from '@/test/dom'

describe('canUsePortal', () => {
  it('lets an admin into the admin portal only', () => {
    const admin = makeUser({ roles: ['ADMIN'] })
    expect(canUsePortal(admin, 'admin')).toBe(true)
    expect(canUsePortal(admin, 'customer')).toBe(false)
  })

  it('lets a customer into the customer portal only', () => {
    const customer = makeUser({ roles: ['CUSTOMER'] })
    expect(canUsePortal(customer, 'customer')).toBe(true)
    expect(canUsePortal(customer, 'admin')).toBe(false)
    expect(canUsePortal(customer, 'staff')).toBe(false)
  })

  it.each(staffRoles)('lets %s into the staff portal but not admin', (role) => {
    const staff = makeUser({ roles: [role] })
    expect(canUsePortal(staff, 'staff')).toBe(true)
    expect(canUsePortal(staff, 'admin')).toBe(false)
  })

  it('refuses every portal once the account is disabled', () => {
    const disabled = makeUser({ roles: ['ADMIN'], status: 'DISABLED' })
    expect(canUsePortal(disabled, 'admin')).toBe(false)
    expect(canUsePortal(disabled, 'staff')).toBe(false)
    expect(canUsePortal(disabled, 'customer')).toBe(false)
  })

  it('refuses a user holding no roles at all', () => {
    const nobody = makeUser({ roles: [] })
    expect(canUsePortal(nobody, 'admin')).toBe(false)
    expect(canUsePortal(nobody, 'staff')).toBe(false)
    expect(canUsePortal(nobody, 'customer')).toBe(false)
  })
})

describe('hasPermission', () => {
  it('grants admins the account permissions', () => {
    const admin = demoPermissionsFor(['ADMIN'])
    expect(hasPermission(admin, 'user:create')).toBe(true)
    expect(hasPermission(admin, 'user:assign-roles')).toBe(true)
  })

  it('Admin chỉ xem UAV Profile, drone và pin', () => {
    const fleet = demoPermissionsFor(['ADMIN']).filter((item) => /^(uav-profile|drone|battery):/.test(item))
    expect(fleet.sort()).toEqual(['battery:read', 'drone:read', 'uav-profile:read'])
  })

  it('nhận quyền ngưng UAV Profile và quyền pin do BE trả về', () => {
    const received = ['uav-profile:retire', 'battery:read', 'battery:create', 'battery:update']
    expect(filterPermissions(received)).toEqual(received)
    expect(hasPermission(demoPermissionsFor(['EXPERT']), 'uav-profile:retire')).toBe(true)
    expect(hasPermission(demoPermissionsFor(['EXPERT']), 'battery:read')).toBe(false)
  })

  it('keeps account management away from staff roles', () => {
    expect(hasPermission(demoPermissionsFor(['MANAGER']), 'user:create')).toBe(false)
    expect(hasPermission(demoPermissionsFor(['MANAGER']), 'area:create')).toBe(true)
    expect(hasPermission(demoPermissionsFor(['MANAGER']), 'audit:read')).toBe(false)
    expect(hasPermission(demoPermissionsFor(['MANAGER']), 'audit:read-operations')).toBe(true)
    expect(hasPermission(demoPermissionsFor(['TECHNICIAN']), 'user:assign-roles')).toBe(false)
  })

  it('reads a permission from any one of several roles', () => {
    const hybrid = demoPermissionsFor(['OPERATOR', 'TECHNICIAN'])
    expect(hasPermission(hybrid, 'drone:update')).toBe(true)
    expect(hasPermission(hybrid, 'area:create')).toBe(false)
  })

  it('never grants anything through the CUSTOMER role', () => {
    expect(hasPermission(demoPermissionsFor(['CUSTOMER']), 'area:read')).toBe(false)
  })

  it('treats missing permissions as unauthorised instead of throwing', () => {
    expect(hasPermission(undefined, 'user:read')).toBe(false)
  })

  it('checks directly against the given permission list', () => {
    expect(hasPermission(['drone:read'], 'drone:read')).toBe(true)
    expect(hasPermission(['drone:read'], 'drone:update')).toBe(false)
  })
})

describe('filterPermissions', () => {
  it('keeps known permissions, drops unknown values and removes duplicates', () => {
    expect(filterPermissions(['user:read', 'unknown:perm', 123, null, 'drone:create', 'user:read'])).toEqual([
      'user:read',
      'drone:create',
    ])
  })

  it('returns an empty list when input is not an array', () => {
    expect(filterPermissions(undefined)).toEqual([])
    expect(filterPermissions('user:read')).toEqual([])
  })
})

describe('loginPath', () => {
  it('sends customers to the bare login route and staff to a prefixed one', () => {
    expect(loginPath('customer')).toBe('/dang-nhap')
    expect(loginPath('admin')).toBe('/admin/dang-nhap')
    expect(loginPath('staff')).toBe('/staff/dang-nhap')
  })
})

describe('portalPath', () => {
  it('prefixes a relative path with the portal', () => {
    expect(portalPath('staff', 'ho-so')).toBe('/staff/ho-so')
    expect(portalPath('staff', '/ho-so')).toBe('/staff/ho-so')
    expect(portalPath('admin')).toBe('/admin/')
  })

  it('leaves a path that already names a portal untouched', () => {
    expect(portalPath('staff', '/admin/tai-khoan')).toBe('/admin/tai-khoan')
    expect(portalPath('admin', '/dang-nhap')).toBe('/dang-nhap')
    expect(portalPath('admin', '/customer?tab=1')).toBe('/customer?tab=1')
  })

  it('still prefixes a path that merely starts with similar letters', () => {
    expect(portalPath('staff', '/administration')).toBe('/staff/administration')
  })
})

describe('returnPathAfterLogin', () => {
  it('giữ nguyên đường dẫn hợp lệ thuộc cùng cổng', () => {
    expect(returnPathAfterLogin('/admin/vai-tro', 'admin')).toBe('/admin/vai-tro')
    expect(returnPathAfterLogin('/admin/vai-tro?tab=1', 'admin')).toBe('/admin/vai-tro?tab=1')
    expect(returnPathAfterLogin('/admin', 'admin')).toBe('/admin')
    expect(returnPathAfterLogin('/staff/drones', 'staff')).toBe('/staff/drones')
    expect(returnPathAfterLogin('/customer/quan-ly-phieu', 'customer')).toBe('/customer/quan-ly-phieu')
  })

  it('về trang chủ cổng khi from thuộc cổng khác hoặc trùng tiền tố giả', () => {
    expect(returnPathAfterLogin('/staff/drones', 'admin')).toBe('/admin')
    expect(returnPathAfterLogin('/admin/vai-tro', 'staff')).toBe('/staff')
    expect(returnPathAfterLogin('/administration', 'admin')).toBe('/admin')
    expect(returnPathAfterLogin('https://evil.example/admin/vai-tro', 'admin')).toBe('/admin')
    expect(returnPathAfterLogin('//evil.example/admin', 'admin')).toBe('/admin')
  })

  it('về trang chủ cổng khi from là trang đăng nhập của cổng đó', () => {
    expect(returnPathAfterLogin('/admin/dang-nhap', 'admin')).toBe('/admin')
    expect(returnPathAfterLogin('/admin/dang-nhap?next=1', 'admin')).toBe('/admin')
    expect(returnPathAfterLogin('/staff/dang-nhap', 'staff')).toBe('/staff')
    expect(returnPathAfterLogin('/dang-nhap', 'customer')).toBe('/customer')
  })

  it('về trang chủ cổng khi from là undefined hoặc không phải chuỗi', () => {
    expect(returnPathAfterLogin(undefined, 'admin')).toBe('/admin')
    expect(returnPathAfterLogin(null, 'staff')).toBe('/staff')
    expect(returnPathAfterLogin(123, 'admin')).toBe('/admin')
    expect(returnPathAfterLogin({ pathname: '/admin/vai-tro' }, 'admin')).toBe('/admin')
    expect(returnPathAfterLogin(true, 'customer')).toBe('/customer')
  })
})
