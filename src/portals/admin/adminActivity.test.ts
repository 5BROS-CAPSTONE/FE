import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { makeUser } from '@/test/dom'
import {
  accountGrowth,
  activityLoader,
  busiestPeople,
  busyHours,
  dailyLogins,
  failedReasons,
  newAccounts,
  peopleToday,
  workByEntity,
} from './adminActivity'
import type { AuditRecord } from './auditApi'

// 10:00 thứ sáu 01/01/2027 giờ Việt Nam.
const now = new Date('2027-01-01T03:00:00Z')
const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200 })

let nextId = 0
const event = (occurredAt: string, patch: Partial<AuditRecord> = {}): AuditRecord => ({
  id: `e${(nextId += 1)}`,
  actorId: 'u1',
  actorEmail: null,
  actorName: 'Lan',
  actorRoles: [],
  entityType: 'ACCOUNT',
  entityKey: 'u1',
  actionCode: 'LOGIN',
  before: null,
  after: null,
  reason: null,
  occurredAt,
  ...patch,
})

/** Máy chủ giả: trả nhật ký mới nhất trước, chia trang 100 dòng. */
function serve(records: AuditRecord[]) {
  const urls: string[] = []
  vi.stubGlobal('fetch', async (url: string) => {
    urls.push(url)
    const page = Number(new URL(url, 'http://x').searchParams.get('page'))
    return json({
      items: records.slice(page * 100, (page + 1) * 100),
      totalElements: records.length,
      totalPages: Math.ceil(records.length / 100),
    })
  })
  return urls
}

beforeEach(() => {
  vi.useFakeTimers({ now, toFake: ['Date'] })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('đọc nhật ký cho Tổng quan', () => {
  it('đọc hết các trang lần đầu, lần sau chỉ đọc trang đầu rồi ghép thêm', async () => {
    const records = Array.from({ length: 250 }, (_, index) =>
      event(new Date(now.getTime() - index * 60_000).toISOString()),
    )
    const urls = serve(records)
    const load = activityLoader('api', 't', 7)
    expect((await load()).records).toHaveLength(250)
    expect(urls).toHaveLength(3)

    records.unshift(event(now.toISOString()), event(now.toISOString(), { actionCode: 'MARK_READ' }))
    const next = await load()
    expect(urls).toHaveLength(4)
    expect(next.records).toHaveLength(251)
    expect(next.truncated).toBe(false)
  })

  it('nhật ký quá nhiều thì dừng ở 10 trang và bỏ ngày chỉ đọc được một phần', async () => {
    const records = Array.from({ length: 1_500 }, (_, index) =>
      event(new Date(now.getTime() - index * 5 * 60_000).toISOString()),
    )
    const urls = serve(records)
    const activity = await activityLoader('api', 't', 7)()
    expect(urls).toHaveLength(10)
    expect(activity.truncated).toBe(true)
    expect(activity.dates).toEqual(['2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01'])
    // Ngày đầy đủ đúng 288 dòng, mỗi 5 phút một dòng.
    expect(dailyLogins(activity)[1].values).toEqual([288, 0])
  })
})

describe('số liệu từ nhật ký', () => {
  const load = (records: AuditRecord[]) => {
    serve(records)
    return activityLoader('api', 't', 7)()
  }

  it('đếm đăng nhập theo ngày giờ Việt Nam, người đăng nhập và lý do bị từ chối', async () => {
    const activity = await load([
      event('2027-01-01T02:00:00Z'),
      event('2027-01-01T01:00:00Z'),
      event('2027-01-01T00:30:00Z', { actorId: 'u2' }),
      // 00:30 ngày 01/01 ở Việt Nam, dù giờ quốc tế còn là 31/12.
      event('2026-12-31T17:30:00Z', { actorId: null, actionCode: 'LOGIN_FAILED', reason: 'BAD_CREDENTIALS' }),
      event('2026-12-31T10:00:00Z', { actorId: null, actionCode: 'LOGIN_FAILED', reason: 'ACCOUNT_DISABLED' }),
      event('2026-12-31T09:00:00Z', { actorId: null, actionCode: 'LOGIN_FAILED', reason: 'BAD_CREDENTIALS' }),
    ])
    expect(dailyLogins(activity).slice(-2)).toEqual([
      { day: '2026-12-31', values: [0, 2] },
      { day: '2027-01-01', values: [3, 1] },
    ])
    expect(peopleToday(activity)).toBe(2)
    expect(failedReasons(activity)).toEqual([
      { label: 'Sai email hoặc mật khẩu', value: 2 },
      { label: 'Tài khoản đã bị khóa', value: 1 },
    ])
  })

  it('xếp người làm nhiều việc và nhóm việc, không tính đăng nhập', async () => {
    const work = { actionCode: 'UPDATE', entityType: 'DRONE' }
    const activity = await load([
      event('2027-01-01T02:00:00Z', { ...work, actorId: 'u2', actorName: 'Minh' }),
      event('2027-01-01T01:50:00Z', { ...work, actorId: 'u2', actorName: 'Minh' }),
      event('2027-01-01T01:40:00Z', { ...work, entityType: 'BATTERY' }),
      event('2027-01-01T01:30:00Z'),
      event('2027-01-01T01:20:00Z'),
      event('2027-01-01T01:10:00Z'),
    ])
    expect(busiestPeople(activity)).toEqual([
      { id: 'u2', label: 'Minh', value: 2 },
      { id: 'u1', label: 'Lan', value: 1 },
    ])
    expect(workByEntity(activity).map((item) => item.value)).toEqual([2, 1])
    // 08:00–09:59 sáng thứ sáu.
    const grid = busyHours(activity)
    expect(grid[4][4]).toBe(6)
    expect(grid.flat().reduce((sum, value) => sum + value, 0)).toBe(6)
  })
})

it('số tài khoản cộng dồn, và tài khoản mới tách nhân viên với khách', () => {
  const users = [
    makeUser({ id: 'a', roles: ['ADMIN'], createdAt: '2026-11-01T00:00:00Z' }),
    makeUser({ id: 'b', roles: ['CUSTOMER'], createdAt: '2026-12-31T02:00:00Z' }),
    makeUser({ id: 'c', roles: ['EXPERT'], createdAt: '2026-12-31T18:00:00Z' }),
  ]
  expect(accountGrowth(users, now, 3).map((item) => item.values[0])).toEqual([1, 2, 3])
  expect(newAccounts(users, now, 3).map((item) => item.values)).toEqual([
    [0, 0],
    [0, 1],
    [1, 0],
  ])
})
