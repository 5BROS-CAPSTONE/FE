import { describe, expect, it } from 'vitest'
import { demoAdjustable, rolePermissions } from '@/mocks/rolePermissions'
import { allPermissions, staffRoles } from './model'
import { requiredPermission, togglePermission } from './permissionRules'

describe('togglePermission', () => {
  it('tích quyền sửa pin thì tự có quyền xem pin, drone và UAV Profile', () => {
    expect(togglePermission([], 'battery:update', true).toSorted()).toEqual([
      'battery:read',
      'battery:update',
      'drone:read',
      'uav-profile:read',
    ])
  })
  it('bỏ quyền xem UAV Profile thì mất luôn drone và pin, giữ quyền không liên quan', () => {
    const technician = rolePermissions.TECHNICIAN
    expect(togglePermission(technician, 'uav-profile:read', false)).toEqual(['operating-config:read'])
  })
  it('bỏ quyền sửa thì vẫn còn quyền xem', () => {
    expect(togglePermission(['drone:read', 'drone:update'], 'drone:update', false)).toEqual(['drone:read'])
  })
  it('nhật ký nghiệp vụ không cần quyền xem nhật ký toàn hệ thống', () => {
    expect(togglePermission([], 'audit:read-operations', true)).toEqual(['audit:read-operations'])
  })
})

it('chuỗi tích và bỏ tích bất kỳ không bao giờ đụng tới ô bị khóa', () => {
  for (const role of staffRoles) {
    const adjustable: string[] = demoAdjustable(role)
    const locked = (values: readonly string[]) => values.filter((item) => !adjustable.includes(item)).toSorted()
    for (const permission of adjustable)
      for (const on of [true, false]) {
        const next = togglePermission(rolePermissions[role], permission, on)
        expect(locked(next), `${role} ${permission} ${on}`).toEqual(locked(rolePermissions[role]))
        for (const item of next) {
          const needed = requiredPermission(item)
          if (needed) expect(next).toContain(needed)
        }
      }
  }
})

it('không ai ngoài Admin được tích quyền tài khoản, cấu hình hệ thống và nhật ký toàn hệ thống', () => {
  const adminOnly = allPermissions.filter((item) => /^(user|system-setting):|^audit:read$/.test(item))
  for (const role of staffRoles)
    expect(
      demoAdjustable(role).filter((item) => adminOnly.includes(item)),
      role,
    ).toEqual([])
  expect(demoAdjustable('ADMIN')).toEqual([])
  expect(demoAdjustable('CUSTOMER')).toEqual([])
})
