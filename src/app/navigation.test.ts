import { describe, expect, it } from 'vitest'
import { allPermissions } from '@/auth/model'
import { flattenNavigation, isGroup, navigationFor } from '@/app/navigation'
import { makeUser } from '@/test/dom'

describe('navigationFor', () => {
  it('lọc mục điều hướng có permission dựa trên session.permissions thay vì vai trò cứng', () => {
    const manager = makeUser({ roles: ['MANAGER'] })
    const items = flattenNavigation(navigationFor('staff', { user: manager, permissions: ['drone:read'] }))
    const paths = items.map((item) => item.to)

    expect(paths).toContain('/staff/drones')
    expect(paths).not.toContain('/staff/uav-profiles')
    expect(paths).not.toContain('/staff/khu-vuc-canh-tac')
    // Mục lọc theo roles vẫn hoạt động bình thường.
    expect(paths).toContain('/staff/quan-ly-phieu')
  })

  it('ẩn nhóm Đội drone và mục cần drone:read khi vai trò là TECHNICIAN nhưng permissions rỗng', () => {
    const technician = makeUser({ roles: ['TECHNICIAN'] })
    const tree = navigationFor('staff', { user: technician, permissions: [] })
    const paths = flattenNavigation(tree).map((item) => item.to)
    const groups = tree.filter(isGroup).map((group) => group.label)

    expect(groups).not.toContain('Đội drone')
    expect(paths).not.toContain('/staff/drones')
    expect(paths).not.toContain('/staff/uav-profiles')
    expect(paths).not.toContain('/staff/khu-vuc-canh-tac')
    expect(paths).toContain('/staff/pin')
  })

  it('trả về các mục Tài khoản, Vai trò và quyền, Nhật ký thao tác cho phiên ADMIN đủ quyền', () => {
    const admin = makeUser({ roles: ['ADMIN'] })
    const items = flattenNavigation(navigationFor('admin', { user: admin, permissions: [...allPermissions] }))
    const labels = items.map((item) => item.label)

    expect(labels).toContain('Tài khoản')
    expect(labels).toContain('Vai trò và quyền')
    expect(labels).toContain('Nhật ký thao tác')
  })

  it('ẩn toàn bộ mục cần permission hoặc roles khi chưa có phiên', () => {
    const items = flattenNavigation(navigationFor('staff', null))
    const paths = items.map((item) => item.to)

    expect(paths).toEqual(['/staff', '/staff/ho-so'])
  })
})
