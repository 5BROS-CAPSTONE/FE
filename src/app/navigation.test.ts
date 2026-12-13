import { describe, expect, it } from 'vitest'
import { flattenNavigation, navigationFor } from '@/app/navigation'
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

  it('ẩn toàn bộ mục cần permission hoặc roles khi chưa có phiên', () => {
    const items = flattenNavigation(navigationFor('staff', null))
    const paths = items.map((item) => item.to)

    expect(paths).toEqual(['/staff', '/staff/ho-so'])
  })
})
