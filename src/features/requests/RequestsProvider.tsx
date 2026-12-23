import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useAuth } from '@/auth/authContext'
import { demoAccounts } from '@/auth/demoAccounts'
import type { AppRole, AuthSession } from '@/auth/model'
import { seedRequests } from '@/mocks/requests'
import { RequestsContext, type RequestsStore } from './requestsContext'
import { RuleError } from './ticketRules'
import type { RequestsData } from './types'

const demoCustomer = demoAccounts.find((account) => account.roles.includes('CUSTOMER'))!

/**
 * Bản demo: khách và nhân viên dùng chung một kho để phiếu gửi bên này hiện bên kia.
 * Tài khoản thật: mỗi người một ngăn riêng, vì dữ liệu mẫu chưa được máy chủ phân quyền.
 */
const keyFor = (session: AuthSession | null) =>
  `smartdronehub-requests-v2:${session?.mode === 'api' ? session.user.id : 'demo'}`

const read = (key: string): RequestsData | null => {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? 'null') as RequestsData | null
    const complete =
      saved &&
      [saved.fields, saved.fieldTickets, saved.missionTickets, saved.stations, saved.customers].every(Array.isArray)
    return complete ? saved : null
  } catch {
    // Bản lưu hỏng thì dựng lại dữ liệu mẫu.
    return null
  }
}

function seedFor(session: AuthSession | null) {
  const user = session?.user
  if (user && session.portal === 'customer') return seedRequests(user.customerId ?? user.id, user.fullName)
  const as = (role: AppRole) => (user?.roles.includes(role) ? user.fullName : undefined)
  return seedRequests(demoCustomer.customerId!, demoCustomer.fullName, new Date(), as('MANAGER'), as('OPERATOR'))
}

/** Lớp dữ liệu mẫu cho phiếu, cánh đồng, lịch bay và trạm. Khi nối API chỉ thay file này. */
export function RequestsProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth()
  return (
    <SharedRequests key={keyFor(session)} session={session}>
      {children}
    </SharedRequests>
  )
}

function SharedRequests({ session, children }: { session: AuthSession | null; children: ReactNode }) {
  const storageKey = keyFor(session)
  // Nhân viên không có mã khách; họ chọn khách khi lập phiếu thay.
  const customerId = session?.portal === 'customer' ? (session.user.customerId ?? session.user.id) : ''
  const userName = session?.user.fullName ?? ''
  const [data, setData] = useState(() => read(storageKey) ?? seedFor(session))
  const [toast, setToast] = useState<string | null>(null)
  const latest = useRef(data)
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(timer.current), [])
  // Cổng còn lại đang mở ở tab khác vừa lưu thì lấy theo, để hai bên không ghi đè nhau.
  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key !== storageKey) return
      const saved = read(storageKey)
      if (!saved) return
      latest.current = saved
      setData(saved)
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [storageKey])

  const run: RequestsStore['run'] = (action, success) => {
    const draft = structuredClone(latest.current)
    try {
      const value = action(draft, { customerId, name: userName, now: new Date().toISOString() })
      latest.current = draft
      setData(draft)
      try {
        localStorage.setItem(storageKey, JSON.stringify(draft))
      } catch {
        // Trình duyệt chặn hoặc hết chỗ lưu: dữ liệu mẫu vẫn dùng được trong phiên này.
      }
      if (success) {
        setToast(success)
        window.clearTimeout(timer.current)
        timer.current = window.setTimeout(() => setToast(null), 3500)
      }
      return { ok: true, value }
    } catch (failure) {
      if (failure instanceof RuleError) return { ok: false, error: failure.message }
      throw failure
    }
  }

  return (
    <RequestsContext.Provider value={{ data, customerId, userName, toast, run }}>{children}</RequestsContext.Provider>
  )
}
