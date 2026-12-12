import { describe, expect, it } from 'vitest'
import { makeUser } from '@/test/dom'
import { greeting, percent, summarizeAccounts } from './adminOverview'
import { formatDuration, formatRelative, initials } from './adminHelpers'
import { groupPermissions } from './roleInfo'

const now = new Date('2026-12-12T10:00:00').getTime()
const daysAgo = (days: number) => new Date(now - days * 24 * 3600 * 1000).toISOString()

describe('summarizeAccounts', () => {
  const users = [
    makeUser({ id: 'a1', roles: ['ADMIN'], createdAt: daysAgo(40), updatedAt: daysAgo(40) }),
    makeUser({ id: 'a2', roles: ['ADMIN'], status: 'DISABLED', createdAt: daysAgo(20), updatedAt: daysAgo(0.5) }),
    makeUser({ id: 'm1', roles: ['MANAGER'], createdAt: daysAgo(10), updatedAt: daysAgo(10) }),
    makeUser({ id: 'c1', roles: ['CUSTOMER'], activationPending: true, createdAt: daysAgo(1), updatedAt: daysAgo(1) }),
    makeUser({ id: 'c2', roles: ['CUSTOMER'], createdAt: daysAgo(0), updatedAt: daysAgo(0) }),
  ]
  const summary = summarizeAccounts(users, now)

  it('đếm theo trạng thái, vai trò và nhóm nhân viên/khách', () => {
    expect(summary).toMatchObject({
      total: 5,
      active: 4,
      disabled: 1,
      pendingActivation: 1,
      staff: 3,
      customers: 2,
      activeAdmins: 1,
    })
    expect(summary.byRole).toMatchObject({ ADMIN: 2, MANAGER: 1, EXPERT: 0, CUSTOMER: 2 })
  })

  it('tách tài khoản mới theo tuần này, tuần trước và 30 ngày', () => {
    expect(summary.newLast7).toBe(2)
    expect(summary.newPrevious7).toBe(1)
    expect(summary.newLast30).toBe(4)
  })

  it('chia tài khoản mới vào đúng ngày, ngày cuối là hôm nay', () => {
    expect(summary.daily).toHaveLength(14)
    expect(summary.daily.at(-1)).toEqual({ date: '2026-12-12', count: 1 })
    expect(summary.daily.at(-2)).toEqual({ date: '2026-12-11', count: 1 })
    expect(summary.daily.reduce((sum, item) => sum + item.count, 0)).toBe(3)
  })

  it('"vừa cập nhật" bỏ qua tài khoản chưa sửa lần nào sau khi tạo', () => {
    expect(summary.recentUpdated.map((user) => user.id)).toEqual(['a2'])
    expect(summary.updatedLast24h).toBe(1)
    expect(summary.recentCreated.map((user) => user.id)).toEqual(['c2', 'c1', 'm1', 'a2', 'a1'])
  })

  it('danh sách rỗng không chia cho 0', () => {
    const empty = summarizeAccounts([], now)
    expect(empty.total).toBe(0)
    expect(percent(empty.active, empty.total)).toBe(0)
  })
})

describe('hàm hiển thị', () => {
  it('lời chào theo giờ', () => {
    expect(greeting(8)).toBe('Chào buổi sáng')
    expect(greeting(12)).toBe('Chào buổi trưa')
    expect(greeting(16)).toBe('Chào buổi chiều')
    expect(greeting(21)).toBe('Chào buổi tối')
  })

  it('thời gian tương đối', () => {
    expect(formatRelative(daysAgo(0), now)).toBe('vừa xong')
    expect(formatRelative(new Date(now - 5 * 60_000).toISOString(), now)).toBe('5 phút trước')
    expect(formatRelative(new Date(now - 3 * 3600_000).toISOString(), now)).toBe('3 giờ trước')
    expect(formatRelative(daysAgo(2), now)).toBe('2 ngày trước')
    expect(formatRelative(undefined, now)).toBe('—')
  })

  it('thời lượng phiên còn lại', () => {
    expect(formatDuration(12 * 60_000)).toBe('12 phút')
    expect(formatDuration(65 * 60_000)).toBe('1 giờ 05 phút')
    expect(formatDuration(26 * 3600_000)).toBe('1 ngày 2 giờ')
  })

  it('chữ viết tắt lấy tên rồi họ', () => {
    expect(initials('Nguyễn Văn An')).toBe('AN')
    expect(initials('Huy')).toBe('H')
    expect(initials('Quản trị 5BROS')).toBe('BQ')
    expect(initials('  ')).toBe('?')
  })

  it('gom quyền theo tài nguyên với nhãn tiếng Việt', () => {
    expect(groupPermissions(['user:read', 'user:update', 'drone:read'])).toEqual([
      { resource: 'user', label: 'Tài khoản', actions: ['Xem', 'Sửa'] },
      { resource: 'drone', label: 'Drone', actions: ['Xem'] },
    ])
  })
})
