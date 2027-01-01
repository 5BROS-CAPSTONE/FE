import { useCallback, useEffect, useState } from 'react'
import type { AppRole, AuthUser } from '@/auth/model'
import { backendRoles } from './accountsApi'

const day = 24 * 3600 * 1000

/** Chu kỳ tự làm mới màn Tổng quan. Đủ nhanh để thấy thay đổi, đủ chậm để không dồn tải lên BE. */
export const refreshIntervalMs = 30_000
const keptLatencies = 20

export interface DailyCount {
  /** Ngày theo giờ máy, dạng YYYY-MM-DD. */
  date: string
  count: number
}

export interface AccountSummary {
  total: number
  active: number
  disabled: number
  pendingActivation: number
  staff: number
  customers: number
  byRole: Record<AppRole, number>
  /** Số tài khoản ACTIVE có vai trò ADMIN. Còn 1 là rủi ro: người đó khóa nhầm thì không ai vào được. */
  activeAdmins: number
  newLast7: number
  newPrevious7: number
  newLast30: number
  updatedLast24h: number
  daily: DailyCount[]
  recentCreated: AuthUser[]
  recentUpdated: AuthUser[]
}

const localDate = (time: number) => {
  const value = new Date(time)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`
}

/** Tính mọi số liệu của màn Tổng quan từ danh sách tài khoản. Hàm thuần để test được. */
export function summarizeAccounts(users: AuthUser[], now: number, days = 14): AccountSummary {
  const byRole = Object.fromEntries(backendRoles.map((role) => [role, 0])) as Record<AppRole, number>
  const since = (ms: number) => (value: string) => now - new Date(value).getTime() <= ms
  const daily = Array.from({ length: days }, (_, index) => ({
    date: localDate(now - (days - 1 - index) * day),
    count: 0,
  }))
  const dailyIndex = new Map(daily.map((item, index) => [item.date, index]))

  let active = 0
  let pendingActivation = 0
  let activeAdmins = 0
  let newLast7 = 0
  let newPrevious7 = 0
  let newLast30 = 0
  let updatedLast24h = 0

  for (const user of users) {
    for (const role of user.roles) byRole[role] = (byRole[role] ?? 0) + 1
    if (user.status === 'ACTIVE') active += 1
    if (user.status === 'ACTIVE' && user.roles.includes('ADMIN')) activeAdmins += 1
    if (user.activationPending) pendingActivation += 1
    const age = now - new Date(user.createdAt).getTime()
    if (age <= 7 * day) newLast7 += 1
    else if (age <= 14 * day) newPrevious7 += 1
    if (age <= 30 * day) newLast30 += 1
    if (user.updatedAt !== user.createdAt && since(day)(user.updatedAt)) updatedLast24h += 1
    const index = dailyIndex.get(localDate(new Date(user.createdAt).getTime()))
    if (index !== undefined) daily[index].count += 1
  }

  const byTime = (key: 'createdAt' | 'updatedAt') => (a: AuthUser, b: AuthUser) =>
    new Date(b[key]).getTime() - new Date(a[key]).getTime()

  return {
    total: users.length,
    active,
    disabled: users.length - active,
    pendingActivation,
    staff: users.length - byRole.CUSTOMER,
    customers: byRole.CUSTOMER,
    byRole,
    activeAdmins,
    newLast7,
    newPrevious7,
    newLast30,
    updatedLast24h,
    daily,
    recentCreated: [...users].sort(byTime('createdAt')).slice(0, 5),
    recentUpdated: users
      .filter((user) => user.updatedAt !== user.createdAt)
      .sort(byTime('updatedAt'))
      .slice(0, 5),
  }
}

/** Phần trăm làm tròn, an toàn khi mẫu bằng 0. */
export const percent = (value: number, total: number) => (total ? Math.round((value / total) * 100) : 0)

/** "Chào buổi sáng" theo giờ máy. */
export function greeting(hour: number) {
  if (hour < 11) return 'Chào buổi sáng'
  if (hour < 14) return 'Chào buổi trưa'
  if (hour < 18) return 'Chào buổi chiều'
  return 'Chào buổi tối'
}

export interface LiveState<T> {
  data: T | null
  error: unknown
  /** Lần lấy thành công gần nhất (ms). */
  updatedAt: number | null
  /** Thời gian phản hồi của lần lấy gần nhất (ms). */
  latency: number | null
  /** Thời gian phản hồi của các lần lấy gần đây, cũ trước mới sau. */
  latencies: number[]
  refreshing: boolean
  paused: boolean
  refresh: () => void
  setPaused: (paused: boolean) => void
}

/**
 * Lấy dữ liệu rồi tự lấy lại sau mỗi intervalMs. Kênh báo tin của BE mới có cho phiếu, nên "thời gian thực"
 * ở đây là hỏi lại định kỳ. Tab bị ẩn thì ngừng hỏi để đỡ tải máy chủ, mở lại tab thì lấy ngay.
 */
export function useLiveData<T>(load: () => Promise<T>, intervalMs: number): LiveState<T> {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [updatedAt, setUpdatedAt] = useState<number | null>(null)
  const [latencies, setLatencies] = useState<number[]>([])
  const [refreshing, setRefreshing] = useState(false)
  const [paused, setPaused] = useState(false)
  const [tick, setTick] = useState(0)

  const refresh = useCallback(() => setTick((value) => value + 1), [])

  useEffect(() => {
    let active = true
    // Riêng cho từng cách lấy: đổi khoảng ngày giữa chừng thì lần lấy mới không phải chờ lần cũ.
    let running = false
    const run = async () => {
      if (running) return
      running = true
      setRefreshing(true)
      const started = performance.now()
      try {
        const next = await load()
        if (!active) return
        setData(next)
        setError(null)
        setUpdatedAt(Date.now())
        const took = Math.round(performance.now() - started)
        setLatencies((values) => [...values, took].slice(-keptLatencies))
      } catch (failure) {
        if (active) setError(failure)
      } finally {
        running = false
        if (active) setRefreshing(false)
      }
    }
    const first = window.setTimeout(run, 0)
    const timer = paused
      ? undefined
      : window.setInterval(() => {
          if (document.visibilityState === 'visible') void run()
        }, intervalMs)
    const onVisible = () => {
      if (!paused && document.visibilityState === 'visible') void run()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      active = false
      window.clearTimeout(first)
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [load, intervalMs, paused, tick])

  return {
    data,
    error,
    updatedAt,
    latency: latencies.at(-1) ?? null,
    latencies,
    refreshing,
    paused,
    refresh,
    setPaused,
  }
}

/** Đồng hồ chạy theo giây, dùng cho "cập nhật x giây trước" và giờ hiện tại. */
export function useNow(stepMs = 1000) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), stepMs)
    return () => window.clearInterval(timer)
  }, [stepMs])
  return now
}
