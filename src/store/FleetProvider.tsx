import { useState, useEffect, useCallback, useRef, type ReactNode } from 'react'
import Loading from '@/components/ui/Loading'
import { useLocation } from 'react-router-dom'
import { authMode, errorMessage } from '@/auth/api'
import { loadFleet, type FleetSnapshot } from '@/features/fleet/fleetApi'
import type { FleetCommand } from '@/features/fleet/fleetCommands'
import { useAuth } from '@/auth/authContext'
import { demoAccounts } from '@/auth/demoAccounts'
import type { AuthSession } from '@/auth/model'
import { attachedTo, type FleetData } from '@/features/fleet/fleetRules'
import { seedFleet } from '@/mocks/data'
import { FleetContext } from '@/store/fleetContext'
import { useSampleStore } from './useSampleStore'

const sampleTechnician = demoAccounts.find((account) => account.roles.includes('TECHNICIAN'))!.fullName

/** Cùng cách chia như kho phiếu: bản demo dùng chung, tài khoản thật mỗi người một ngăn. */
const keyFor = (session: AuthSession | null) =>
  `smartdronehub-fleet-v1:${session?.mode === 'api' ? session.user.id : 'demo'}`

const complete = (saved: FleetData) =>
  [saved.profiles, saved.drones, saved.batteries, saved.maintenance].every(Array.isArray)

export function FleetProvider({ children }: { children: ReactNode }) {
  const { session, loading } = useAuth()
  if (
    session?.mode === 'api' &&
    !loading &&
    session.portal === 'staff' &&
    session.permissions.includes('uav-profile:read')
  )
    return (
      <ApiFleet key={session.user.id} session={session}>
        {children}
      </ApiFleet>
    )
  if (authMode === 'api' || session?.mode === 'api') return <EmptyFleet>{children}</EmptyFleet>
  return (
    <SharedFleet key={keyFor(session)} session={session}>
      {children}
    </SharedFleet>
  )
}

function SharedFleet({ session, children }: { session: AuthSession | null; children: ReactNode }) {
  const technician = session?.user.roles.includes('TECHNICIAN') ? session.user.fullName : sampleTechnician
  const store = useSampleStore(keyFor(session), () => seedFleet(new Date(), technician), complete)
  const { data } = store
  return (
    <FleetContext.Provider
      value={{
        ...data,
        ...store,
        getProfile: (id) => data.profiles.find((profile) => profile.id === id),
        getDrone: (id) => data.drones.find((drone) => drone.id === id),
        batteriesOf: (droneId) => attachedTo(data, droneId),
      }}
    >
      {children}
    </FleetContext.Provider>
  )
}

/**
 * UAV Profile, Drone và Pin mỗi tab là một màn: chọn mục khác trong cùng tab thì không che cả trang.
 * Phiếu bảo trì là trang riêng, phải chờ tải xong.
 */
const screenOf = (path: string) => path.match(/^\/staff\/(uav-profiles|pin|drones(?!\/[^/]+\/bao-tri))\b/)?.[1]

const empty: FleetData = { profiles: [], batteries: [], drones: [], maintenance: [] }
const blocked = () => ({ ok: false as const, error: 'Chưa có quyền truy cập đội drone.' })
function EmptyFleet({ children }: { children: ReactNode }) {
  return (
    <FleetContext.Provider
      value={{
        ...empty,
        data: empty,
        getDrone: () => undefined,
        getProfile: () => undefined,
        batteriesOf: () => [],
        apply: blocked,
        notify: () => {},
        toast: null,
      }}
    >
      {children}
    </FleetContext.Provider>
  )
}

function ApiFleet({ session, children }: { session: AuthSession; children: ReactNode }) {
  const { pathname } = useLocation()
  const [snapshot, setSnapshot] = useState<FleetSnapshot>()
  const [problem, setProblem] = useState('')
  const [pending, setPending] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const writing = useRef(false)
  const generation = useRef(0)
  const [retry, setRetry] = useState(0)
  const [loaded, setLoaded] = useState('')
  const token = session.accessToken
  const permissions = session.permissions
  // Tổng quan của Kỹ thuật viên vẽ cả lịch bảo trì nên cần đủ phiếu như tab Bảo trì.
  const showsRepairs = /^\/staff\/?$/.test(pathname) && session.user.roles.includes('TECHNICIAN')
  const scope = showsRepairs
    ? '/staff/bao-tri'
    : (pathname.match(/^\/staff\/(?:drones|uav-profiles|pin|bao-tri)(?:\/[^/]+)?/)?.[0] ?? '/')
  const refresh = useCallback(
    async (signal?: AbortSignal) => {
      const request = ++generation.current
      try {
        const data = await loadFleet(token, permissions, scope, signal)
        if (signal?.aborted || generation.current !== request) return false
        setSnapshot(data)
        setLoaded(scope)
        setProblem('')
        return true
      } catch (error) {
        if (!signal?.aborted && generation.current === request) setProblem(errorMessage(error))
        return false
      }
    },
    [token, permissions, scope],
  )
  const reload = useCallback(async () => {
    if (writing.current) return
    const request = ++generation.current
    try {
      const next = await loadFleet(token, permissions, scope)
      if (generation.current === request) setSnapshot(next)
    } catch {
      // Lần tải ngầm sau sẽ thử lại.
    }
  }, [token, permissions, scope])
  useEffect(() => {
    const controller = new AbortController()
    queueMicrotask(() => {
      if (!controller.signal.aborted) void refresh(controller.signal)
    })
    return () => controller.abort()
  }, [refresh, retry])
  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 3500)
    return () => window.clearTimeout(timer)
  }, [toast])
  if (problem)
    return (
      <div role="alert" className="p-6">
        {problem}{' '}
        <button
          className="underline"
          onClick={() => {
            setProblem('')
            setRetry((n) => n + 1)
          }}
        >
          Tải lại dữ liệu
        </button>
      </div>
    )
  const refreshing = loaded !== scope
  if (!snapshot || (refreshing && (!screenOf(pathname) || screenOf(loaded) !== screenOf(pathname))))
    return <Loading variant="page">Đang tải đội drone và pin</Loading>
  const records = snapshot
  const data: FleetData = {
    profiles: snapshot.profiles,
    drones: snapshot.drones,
    batteries: snapshot.batteries,
    maintenance: snapshot.maintenance,
  }
  async function send<T>(action: FleetCommand<T>, success: string) {
    if (writing.current) throw new Error('Đang lưu, vui lòng chờ.')
    writing.current = true
    setPending(true)
    try {
      const value = await action.send({ token, data: records })
      const ok = await refresh()
      if (ok) setToast(success)
      else setProblem((previous) => 'Đã lưu trên máy chủ. Cần tải lại dữ liệu. ' + previous)
      return value
    } finally {
      writing.current = false
      setPending(false)
    }
  }
  return (
    <FleetContext.Provider
      value={{
        ...data,
        data,
        send,
        refreshing,
        reload,
        toast,
        notify: setToast,
        apply: blocked,
        getProfile: (id) => data.profiles.find((p) => p.id === id),
        getDrone: (id) => data.drones.find((d) => d.id === id),
        batteriesOf: (id) => attachedTo(data, id),
      }}
    >
      {pending && <Loading variant="overlay">Đang lưu</Loading>}
      {children}
    </FleetContext.Provider>
  )
}
