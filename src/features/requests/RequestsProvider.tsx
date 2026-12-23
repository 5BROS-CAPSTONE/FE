import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useAuth } from '@/auth/authContext'
import { seedRequests } from '@/mocks/requests'
import { RequestsContext, type RequestsStore } from './requestsContext'
import { RuleError } from './ticketRules'
import type { RequestsData } from './types'

// Mỗi khách một ngăn riêng để hai tài khoản dùng chung trình duyệt không thấy dữ liệu của nhau.
const storageKey = (customerId: string) => `smartdronehub-requests-v1:${customerId}`

function load(customerId: string, customerName: string): RequestsData {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey(customerId)) ?? 'null') as RequestsData | null
    if (saved && [saved.fields, saved.fieldTickets, saved.missionTickets, saved.notifications].every(Array.isArray))
      return saved
  } catch {
    // Bản lưu hỏng thì dựng lại dữ liệu mẫu.
  }
  return seedRequests(customerId, customerName)
}

/** Lớp dữ liệu mẫu cho phần phiếu của khách. Khi nối API chỉ thay file này. */
export function RequestsProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth()
  const customerId = session?.user.customerId ?? session?.user.id ?? ''
  const customerName = session?.user.fullName ?? ''
  return (
    <CustomerRequests key={customerId} customerId={customerId} customerName={customerName}>
      {children}
    </CustomerRequests>
  )
}

function CustomerRequests({
  customerId,
  customerName,
  children,
}: {
  customerId: string
  customerName: string
  children: ReactNode
}) {
  const [data, setData] = useState(() => load(customerId, customerName))
  const [toast, setToast] = useState<string | null>(null)
  const latest = useRef(data)
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(timer.current), [])

  const run: RequestsStore['run'] = (action, success) => {
    const draft = structuredClone(latest.current)
    try {
      const value = action(draft, { customerId, name: customerName, now: new Date().toISOString() })
      latest.current = draft
      setData(draft)
      try {
        localStorage.setItem(storageKey(customerId), JSON.stringify(draft))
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
    <RequestsContext.Provider value={{ data, customerId, customerName, toast, run }}>
      {children}
    </RequestsContext.Provider>
  )
}
