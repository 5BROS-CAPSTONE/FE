import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import Loading from '@/components/ui/Loading'
import { useLocation } from 'react-router-dom'
import { ApiError, apiRequest, errorMessage } from '@/auth/api'
import { listenForChanges } from '@/auth/liveUpdates'
import type { AuthSession } from '@/auth/model'
import { useSampleStore } from '@/store/useSampleStore'
import { RequestsContext, type RequestsStore } from './requestsContext'
import { loadTickets, type TicketSnapshot, type Viewer } from './ticketApi'
import { ticketData } from './ticketMapping'
import { RuleError } from './ticketRules'
import type { RequestsData } from './types'

const codeIn = (pathname: string) => {
  const code = pathname.match(/\/(?:quan-ly-phieu|phieu-canh-dong|nhiem-vu)\/([^/]+)/)?.[1]
  return code && code !== 'moi' ? decodeURIComponent(code) : null
}

/** Trang của một phiếu và form cánh đồng phải mở từ bản mới nhất, để không ghi đè việc người khác vừa làm. */
const needsLatest = (pathname: string) => codeIn(pathname) !== null || /\/khu-vuc-canh-tac\/[^/]+/.test(pathname)

/**
 * Trang đang nhập nội dung. Bản mới không được thay vào giữa chừng: form sẽ gửi kèm số phiên bản mới và đè lên
 * thay đổi của người khác mà không ai biết.
 */
const isForm = (pathname: string) =>
  /\/(?:moi|sua|thay-doi)\/?$/.test(pathname) || /\/khu-vuc-canh-tac\/[^/]+/.test(pathname)
const dialogOpen = () => document.querySelector('[aria-modal="true"]') !== null
/** Nhiều tin đến sát nhau thì tải lại một lần. */
const settleMs = 400
const busyRetryMs = 1_000

const noTickets = { customers: [], fields: [], fieldTickets: [], missionTickets: [], notifications: [] }
const complete = (saved: RequestsData) => Array.isArray(saved.overrides) && Array.isArray(saved.policy?.rules)

interface ApiRequestsProps {
  session: AuthSession
  viewer: Viewer
  /** Chính sách an toàn và hồ sơ rà soát chưa có API nên vẫn lấy từ dữ liệu mẫu. */
  seed: () => RequestsData
  children: ReactNode
}

/** Phiếu, cánh đồng và thông báo lấy từ máy chủ. Đổi trang, lưu xong hoặc máy chủ báo có thay đổi thì tải lại. */
export function ApiRequests({ session, viewer, seed, children }: ApiRequestsProps) {
  const { pathname, search } = useLocation()
  const code = pathname.includes('/khu-vuc-canh-tac/') ? new URLSearchParams(search).get('phieu') : codeIn(pathname)
  const locationKey = JSON.stringify([pathname, code])
  const [loaded, setLoaded] = useState<{ snapshot: TicketSnapshot; locationKey: string; at: number }>()
  const [connected, setConnected] = useState(false)
  const [problem, setProblem] = useState('')
  const [pending, setPending] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [round, setRound] = useState(0)
  const writing = useRef(false)
  /** Vừa ghi xong hay vừa ghi lỗi, để lần tải lại kế tiếp báo đúng chuyện. */
  const outcome = useRef<'saved' | 'failed' | null>(null)
  const onChange = useRef<() => void>(() => undefined)
  const sample = useSampleStore(
    `smartdronehub-policy-v1:${session.user.id}`,
    () => ({ ...seed(), ...noTickets }),
    complete,
  )
  const token = session.accessToken
  const readFields = viewer === 'CUSTOMER' || (viewer === 'MANAGER' && session.permissions.includes('area:read'))
  const me = { id: session.user.id, name: session.user.fullName, viewer }

  const load = useCallback(
    async (signal: AbortSignal) => {
      try {
        const snapshot = await loadTickets(token, viewer, session.user.id, readFields, code, signal)
        if (signal.aborted) return
        setLoaded({ snapshot, locationKey, at: Date.now() })
        setProblem('')
      } catch (error) {
        if (signal.aborted) return
        // Thao tác vừa rồi đã báo lỗi tại chỗ; giữ nguyên trang để người dùng không mất nội dung đang nhập.
        if (outcome.current !== 'failed')
          setProblem(
            `${outcome.current === 'saved' ? 'Đã lưu trên máy chủ nhưng chưa tải lại được. ' : ''}${errorMessage(error)}`,
          )
      }
      outcome.current = null
      writing.current = false
      setPending(false)
    },
    [token, viewer, session.user.id, readFields, code, locationKey],
  )
  useEffect(() => {
    const controller = new AbortController()
    queueMicrotask(() => {
      if (!controller.signal.aborted) void load(controller.signal)
    })
    return () => controller.abort()
  }, [load, round])
  // Tải ngầm khi có tin: không hiện màn chờ, lỗi thì giữ bản đang xem.
  useEffect(() => {
    const controller = new AbortController()
    let timer = 0
    let latest = 0
    const later = (ms: number) => {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => void refresh(), ms)
    }
    const busy = () => writing.current || dialogOpen()
    const refresh = async () => {
      if (busy()) return later(busyRetryMs)
      const turn = ++latest
      try {
        const snapshot = await loadTickets(token, viewer, session.user.id, readFields, code, controller.signal)
        // Lần tải sau đã bắt đầu thì bỏ bản này, kẻo bản cũ về muộn đè lên bản mới.
        if (controller.signal.aborted || turn !== latest) return
        if (busy()) return later(busyRetryMs)
        setLoaded((current) =>
          current && isForm(pathname)
            ? { ...current, snapshot: { ...current.snapshot, notices: snapshot.notices } }
            : { snapshot, locationKey, at: Date.now() },
        )
        setProblem('')
      } catch {
        // Lần báo tin hoặc lần đổi trang sau sẽ tải lại.
      }
    }
    onChange.current = () => later(settleMs)
    return () => {
      onChange.current = () => undefined
      controller.abort()
      window.clearTimeout(timer)
    }
  }, [token, viewer, session.user.id, readFields, code, locationKey, pathname])
  // Một đường nối cho cả phiên, đổi trang không phải nối lại.
  useEffect(() => listenForChanges(token, () => onChange.current(), setConnected), [token])
  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(null), 3500)
    return () => window.clearTimeout(timer)
  }, [notice])

  const data: RequestsData = { ...sample.data, ...(loaded ? ticketData(loaded.snapshot, me) : noTickets) }
  const actor = () => ({
    customerId: viewer === 'CUSTOMER' ? session.user.id : '',
    name: me.name,
    now: new Date().toISOString(),
  })

  const act: RequestsStore['act'] = (command, success, onDone) => {
    if (!loaded || writing.current) return 'Đang lưu thao tác trước, vui lòng chờ.'
    try {
      // Chạy thử luật trên bản sao để báo lỗi ngay, đỡ phải chờ máy chủ từ chối.
      command.demo(structuredClone(data), actor())
    } catch (error) {
      if (error instanceof RuleError) return error.message
      throw error
    }
    writing.current = true
    setPending(true)
    const reload = (result: 'saved' | 'failed') => {
      outcome.current = result
      setRound((value) => value + 1)
    }
    return command.send({ token, me: me.name, snapshot: loaded.snapshot, data }).then(
      (value) => {
        reload('saved')
        setNotice(success)
        onDone?.(value)
        return null
      },
      (error: unknown) => {
        if (error instanceof ApiError && error.code === 'VERSION_CONFLICT') {
          // Giữ bản đang xem: người dùng phải tự tải lại, xem thay đổi rồi mới làm tiếp.
          writing.current = false
          setPending(false)
        } else reload('failed')
        return errorMessage(error)
      },
    )
  }

  const markRead = (id: string) => {
    const root = viewer === 'CUSTOMER' ? '/me/notifications' : '/internal-notifications'
    setLoaded(
      (current) =>
        current && {
          ...current,
          snapshot: {
            ...current.snapshot,
            notices: current.snapshot.notices.map((item) =>
              item.id === id && !item.readAt ? { ...item, readAt: new Date().toISOString() } : item,
            ),
          },
        },
    )
    // Không đánh dấu được thì lần tải sau thông báo hiện lại là chưa đọc, không cần chặn người dùng.
    void apiRequest(`${root}/${id}/read`, token, { method: 'POST' }).catch(() => undefined)
  }

  // Các trang danh sách hiện bản cũ trong lúc tải.
  const waiting = !loaded || (needsLatest(pathname) && loaded.locationKey !== locationKey)
  const retry = () => {
    setProblem('')
    setRound((value) => value + 1)
  }
  return (
    <RequestsContext.Provider
      value={{
        data,
        remote: true,
        live: loaded ? { connected, at: loaded.at } : undefined,
        gate: problem || waiting ? { problem, retry } : undefined,
        customerId: viewer === 'CUSTOMER' ? session.user.id : '',
        userName: me.name,
        toast: notice ?? sample.toast,
        run: (action, success) => sample.apply((draft) => action(draft, actor()), success),
        act,
        markRead,
      }}
    >
      {pending && <Loading variant="overlay">Đang lưu</Loading>}
      {children}
    </RequestsContext.Provider>
  )
}
