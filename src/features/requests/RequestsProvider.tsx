import type { ReactNode } from 'react'
import { ApiRequests } from './ApiRequests'
import { useAuth } from '@/auth/authContext'
import { demoAccounts } from '@/auth/demoAccounts'
import type { AppRole, AuthSession } from '@/auth/model'
import { seedRequests } from '@/mocks/requests'
import { useSampleStore } from '@/store/useSampleStore'
import { RequestsContext, type RequestsStore } from './requestsContext'
import type { Viewer } from './ticketApi'
import { problemOf } from './ticketRules'
import type { RequestsData } from './types'

const demoCustomer = demoAccounts.find((account) => account.roles.includes('CUSTOMER'))!

/**
 * Bản demo: khách và nhân viên dùng chung một kho để phiếu gửi bên này hiện bên kia.
 * Tài khoản thật: mỗi người một ngăn riêng, vì dữ liệu mẫu chưa được máy chủ phân quyền.
 */
const keyFor = (session: AuthSession | null) =>
  `smartdronehub-requests-v5:${session?.mode === 'api' ? session.user.id : 'demo'}`

const complete = (saved: RequestsData) =>
  [saved.fields, saved.fieldTickets, saved.missionTickets, saved.customers, saved.policy?.rules].every(Array.isArray)

function seedFor(session: AuthSession | null) {
  const user = session?.user
  if (user && session.portal === 'customer') return seedRequests(user.customerId ?? user.id, user.fullName)
  const as = (role: AppRole) => (user?.roles.includes(role) ? user.fullName : undefined)
  return seedRequests(
    demoCustomer.customerId!,
    demoCustomer.fullName,
    new Date(),
    as('MANAGER'),
    as('OPERATOR'),
    as('EXPERT'),
  )
}

/** Khách, Manager và Expert có API phiếu; Operator và Kỹ thuật viên chưa có nên vẫn dùng dữ liệu mẫu. */
function viewerOf(session: AuthSession): Viewer | null {
  if (session.portal === 'customer') return 'CUSTOMER'
  if (session.portal !== 'staff') return null
  return (['MANAGER', 'EXPERT'] as const).find((role) => session.user.roles.includes(role)) ?? null
}

/** Kho phiếu, cánh đồng và lịch bay của một phiên đăng nhập. */
export function RequestsProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth()
  const viewer = session?.mode === 'api' ? viewerOf(session) : null
  if (session && viewer)
    return (
      <ApiRequests key={session.user.id} session={session} viewer={viewer} seed={() => seedFor(session)}>
        {children}
      </ApiRequests>
    )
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
  const { data, toast, apply } = useSampleStore(storageKey, () => seedFor(session), complete)
  const run: RequestsStore['run'] = (action, success) =>
    apply((draft) => action(draft, { customerId, name: userName, now: new Date().toISOString() }), success)

  return (
    <RequestsContext.Provider
      value={{
        data,
        remote: false,
        customerId,
        userName,
        toast,
        run,
        act: (command, success, onDone) => {
          const result = run(command.demo, success)
          if (result.ok) onDone?.(result.value)
          return problemOf(result)
        },
        markRead: (id) =>
          void run((draft) => {
            for (const saved of draft.notifications) if (saved.id === id) saved.read = true
          }),
      }}
    >
      {children}
    </RequestsContext.Provider>
  )
}
