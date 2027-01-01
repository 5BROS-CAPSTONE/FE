import type { AuthUser } from '@/auth/model'
import type { DayCount } from '@/features/manager/overview'
import { vnDate } from '@/features/requests/dates'
import {
  actorLabel,
  emptyAuditFilter,
  entityLabel,
  listAuditRecords,
  reasonLabel,
  type AuditPage,
  type AuditRecord,
} from './auditApi'

/** Backend cho tối đa 100 dòng một trang; dừng ở mức này để máy chủ không phải trả quá nhiều. */
const pageSize = 100
const maxPages = 10
const parallel = 3

export interface Activity {
  days: number
  /** Mới nhất trước, đã bỏ việc đánh dấu đã đọc. */
  records: AuditRecord[]
  /** Các ngày có đủ nhật ký; ngày cuối là hôm nay. */
  dates: string[]
  /** true khi nhật ký nhiều hơn mức tối đa nên phải bớt các ngày cũ. */
  truncated: boolean
}

const dayOf = (iso: string) => vnDate(new Date(iso))

export const lastDays = (now: Date, days: number) =>
  Array.from({ length: days }, (_, index) => vnDate(now, index - days + 1))

/**
 * Đọc nhật ký của `days` ngày gần nhất. Những lần sau chỉ đọc trang đầu cho tới khi gặp dòng đã có,
 * nên tự làm mới mỗi 30 giây không kéo lại cả nhật ký.
 */
export function activityLoader(mode: string, token: string | undefined, days: number) {
  let known = new Map<string, AuditRecord>()
  let complete = false
  let truncated = false

  return async (): Promise<Activity> => {
    const now = new Date()
    const dates = lastDays(now, days)
    const read = (page: number): Promise<AuditPage> =>
      listAuditRecords(mode, token, { ...emptyAuditFilter, from: dates[0] }, page, pageSize)
    const fresh: AuditRecord[] = []
    const first = await read(0)
    fresh.push(...first.items)
    const last = Math.min(first.totalPages, maxPages)
    const caughtUp = () => complete && fresh.some((record) => known.has(record.id))
    for (let page = 1; page < last && !caughtUp(); page += parallel) {
      const pages = await Promise.all(
        Array.from({ length: Math.min(parallel, last - page) }, (_, index) => read(page + index)),
      )
      fresh.push(...pages.flatMap((item) => item.items))
    }
    if (!caughtUp()) {
      known = new Map()
      truncated = first.totalPages > maxPages
    }
    known = new Map([...fresh, ...known.values()].map((record) => [record.id, record]))
    complete = true

    const all = [...known.values()].sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))
    // Ngày cũ nhất đọc được có thể mới đọc một phần, nên bỏ hẳn để không vẽ thiếu.
    const oldest = truncated && all.length ? dayOf(all[all.length - 1].occurredAt) : ''
    const covered = dates.filter((day, index) => day > oldest || index === dates.length - 1)
    return {
      days,
      truncated,
      dates: covered,
      records: all.filter((record) => record.actionCode !== 'MARK_READ' && dayOf(record.occurredAt) >= covered[0]),
    }
  }
}

/** Mỗi ngày bao nhiêu lượt đăng nhập được và bao nhiêu lượt bị từ chối. */
export function dailyLogins({ records, dates }: Activity): DayCount[] {
  const byDay = new Map(dates.map((day) => [day, [0, 0]]))
  for (const { actionCode, occurredAt } of records) {
    const values = byDay.get(dayOf(occurredAt))
    if (actionCode === 'LOGIN' && values) values[0] += 1
    if (actionCode === 'LOGIN_FAILED' && values) values[1] += 1
  }
  return dates.map((day) => ({ day, values: byDay.get(day)! }))
}

const ranked = (counts: Map<string, number>) =>
  [...counts].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value)

function countBy(records: AuditRecord[], keyOf: (record: AuditRecord) => string) {
  const counts = new Map<string, number>()
  for (const record of records) counts.set(keyOf(record), (counts.get(keyOf(record)) ?? 0) + 1)
  return ranked(counts)
}

export const failedReasons = ({ records }: Activity) =>
  countBy(
    records.filter((record) => record.actionCode === 'LOGIN_FAILED'),
    (record) => reasonLabel(record.reason) ?? 'Không ghi lý do',
  )

/** Số người khác nhau đã đăng nhập hôm nay. */
export const peopleToday = ({ records, dates }: Activity) =>
  new Set(
    records
      .filter((record) => record.actionCode === 'LOGIN' && dayOf(record.occurredAt) === dates.at(-1))
      .map((record) => record.actorId ?? record.entityKey),
  ).size

const isAccess = ({ actionCode }: AuditRecord) => ['LOGIN', 'LOGIN_FAILED', 'LOGOUT'].includes(actionCode)

/** Những người làm nhiều việc nhất, không tính đăng nhập và đăng xuất. */
export function busiestPeople({ records }: Activity, limit = 5) {
  const people = new Map<string, { id: string | null; label: string; value: number }>()
  for (const record of records) {
    if (isAccess(record)) continue
    const label = actorLabel(record)
    const key = record.actorId ?? label
    const person = people.get(key) ?? { id: record.actorId, label, value: 0 }
    people.set(key, { ...person, value: person.value + 1 })
  }
  return [...people.values()].sort((a, b) => b.value - a.value).slice(0, limit)
}

export const workByEntity = ({ records }: Activity, limit = 6) =>
  countBy(
    records.filter((record) => !isAccess(record)),
    (record) => entityLabel(record.entityType),
  ).slice(0, limit)

export const weekdays = ['Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy', 'Chủ nhật']
export const hourStep = 2

/** Số hoạt động theo thứ (hàng, từ thứ hai) và theo từng khung 2 giờ (cột), giờ Việt Nam. */
export function busyHours({ records }: Activity): number[][] {
  const grid = weekdays.map(() => Array.from({ length: 24 / hourStep }, () => 0))
  for (const { occurredAt } of records) {
    const local = new Date(Date.parse(occurredAt) + 7 * 3_600_000)
    grid[(local.getUTCDay() + 6) % 7][Math.floor(local.getUTCHours() / hourStep)] += 1
  }
  return grid
}

/** Cuối mỗi ngày hệ thống có bao nhiêu tài khoản. Tài khoản chỉ bị khóa chứ không bị xóa. */
export function accountGrowth(users: AuthUser[], now: Date, days: number): DayCount[] {
  const created = users.map((user) => dayOf(user.createdAt))
  return lastDays(now, days).map((day) => ({ day, values: [created.filter((item) => item <= day).length] }))
}

/** Tài khoản mới mỗi ngày, tách nhân viên và khách hàng. */
export function newAccounts(users: AuthUser[], now: Date, days: number): DayCount[] {
  const created = users.map((user) => ({ day: dayOf(user.createdAt), customer: user.roles.includes('CUSTOMER') }))
  return lastDays(now, days).map((day) => {
    const ofDay = created.filter((item) => item.day === day)
    const customers = ofDay.filter((item) => item.customer).length
    return { day, values: [ofDay.length - customers, customers] }
  })
}
