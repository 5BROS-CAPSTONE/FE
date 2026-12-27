import { describe, expect, it } from 'vitest'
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
    // Dev lead chốt 27/12/2026: menu Pin theo quyền battery:read, Admin bỏ quyền thì menu ẩn (AUTH-11).
    expect(paths).not.toContain('/staff/pin')
  })

  it('hiện nhóm Đội drone chỉ với Danh sách drone khi phiên OPERATOR có quyền drone:read từ BE', () => {
    const operator = makeUser({ roles: ['OPERATOR'] })
    const tree = navigationFor('staff', { user: operator, permissions: ['drone:read'] })
    const paths = flattenNavigation(tree).map((item) => item.to)
    const groups = tree.filter(isGroup).map((group) => group.label)

    expect(groups).toContain('Đội drone')
    expect(paths).toContain('/staff/drones')
    expect(paths).not.toContain('/staff/uav-profiles')
    expect(paths).not.toContain('/staff/khu-vuc-canh-tac')
  })

  it('ẩn toàn bộ mục cần permission hoặc roles khi chưa có phiên', () => {
    const items = flattenNavigation(navigationFor('staff', null))
    const paths = items.map((item) => item.to)

    expect(paths).toEqual(['/staff', '/staff/ho-so'])
  })
})
