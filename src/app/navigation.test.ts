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
    // Chủ ý theo quyết định của dev lead ngày 2026-12-13: các mục staff Pin, Nhiệm vụ,
    // Lập kế hoạch, Quản lý phiếu, Dữ liệu môi trường, Báo cáo hiện chỉ lọc theo role
    // vì BE chưa có permission tương ứng; khi BE bổ sung permission thì đổi test này.
    expect(paths).toContain('/staff/pin')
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
