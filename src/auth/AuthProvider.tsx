import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { AuthContext } from '@/auth/authContext'
import { ApiError, apiRequest, authMode, errorMessage, registerSessionRefresher } from '@/auth/api'
import { demoLogin } from '@/auth/demoAccounts'
import {
  canUsePortal,
  filterPermissions,
  hasPermission,
  type AuthSession,
  type AuthUser,
  type LoginResponse,
  type Permission,
  type Portal,
} from '@/auth/model'
import { demoPermissionsFor } from '@/mocks/rolePermissions'

interface MePermissionsResponse {
  role: string
  permissions: string[]
}

/** Gia hạn trước khi access token hết hạn chừng này. */
const refreshLeadMs = 60_000
/** Mất mạng lúc gia hạn thì thử lại sau chừng này. */
const refreshRetryMs = 30_000

const isFuture = (value: string | undefined) => !!value && Date.parse(value) > Date.now()

/** Phiên còn gia hạn thêm được, tức access token hiện tại chưa chạm mốc tối đa của phiên. */
const canRenew = (session: AuthSession) =>
  !!session.refreshToken &&
  isFuture(session.refreshExpiresAt) &&
  Date.parse(session.expiresAt) < Date.parse(session.refreshExpiresAt!)

function readSession(portal: Portal): AuthSession | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(`smartdronehub-auth-v2-${portal}`) ?? 'null') as AuthSession | null
    if (
      saved &&
      saved.mode === authMode &&
      saved.accessToken &&
      saved.portal === portal &&
      Array.isArray(saved.user?.roles) &&
      Array.isArray(saved.permissions) &&
      (isFuture(saved.expiresAt) || canRenew(saved)) &&
      canUsePortal(saved.user, saved.portal)
    )
      return {
        ...saved,
        permissions:
          saved.mode === 'demo' ? demoPermissionsFor(saved.user.roles) : filterPermissions(saved.permissions),
      }
  } catch {
    /* Discard invalid or inaccessible session storage. */
  }
  return null
}

export function AuthProvider({ portal: activePortal, children }: { portal: Portal; children: ReactNode }) {
  const storageKey = `smartdronehub-auth-v2-${activePortal}`
  const [session, setSession] = useState<AuthSession | null>(() => readSession(activePortal))
  const [loading, setLoading] = useState(authMode === 'api' && !!session)
  const [notice, setNotice] = useState('')
  const expire = useCallback((message = 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.') => {
    setSession(null)
    setNotice(message)
    setLoading(false)
  }, [])

  useEffect(() => {
    try {
      if (session) sessionStorage.setItem(storageKey, JSON.stringify(session))
      else sessionStorage.removeItem(storageKey)
    } catch {
      /* The active session can still work without persistence. */
    }
  }, [session, storageKey])

  const sessionRef = useRef(session)
  useEffect(() => {
    sessionRef.current = session
  }, [session])
  const renewing = useRef<Promise<string | null> | null>(null)

  /** Nhiều lời gọi cùng gặp token hết hạn thì dùng chung một lần gia hạn, vì refresh token chỉ dùng được một lần. */
  const renew = useCallback((staleToken: string): Promise<string | null> => {
    const current = sessionRef.current
    if (!current) return Promise.resolve(null)
    if (current.accessToken !== staleToken) return Promise.resolve(current.accessToken)
    if (!canRenew(current)) return Promise.resolve(null)
    renewing.current ??= (async () => {
      try {
        const response = await apiRequest<LoginResponse>('/auth/refresh', undefined, {
          method: 'POST',
          body: JSON.stringify({ refreshToken: current.refreshToken }),
        })
        // Người dùng đã đăng xuất hoặc đăng nhập lại trong lúc chờ.
        if (sessionRef.current?.accessToken !== staleToken) return null
        const next: AuthSession = {
          ...sessionRef.current,
          accessToken: response.accessToken,
          expiresAt: response.expiresAt,
          refreshToken: response.refreshToken,
          refreshExpiresAt: response.refreshExpiresAt,
          user: response.user,
        }
        sessionRef.current = next
        setSession(next)
        return next.accessToken
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) return null
        throw error
      } finally {
        renewing.current = null
      }
    })()
    return renewing.current
  }, [])

  const updateUser = useCallback(
    (user: AuthUser) => setSession((current) => (current?.user.id === user.id ? { ...current, user } : current)),
    [],
  )

  useEffect(() => registerSessionRefresher(renew), [renew])

  const token = session?.accessToken
  const portal = session?.portal
  useEffect(() => {
    const onUnauthorized = (event: Event) => {
      if ((event as CustomEvent<string>).detail === token) expire()
    }
    window.addEventListener('smartdronehub:unauthorized', onUnauthorized)
    return () => window.removeEventListener('smartdronehub:unauthorized', onUnauthorized)
  }, [token, expire])

  useEffect(() => {
    if (!token || !portal || authMode !== 'api') return
    let active = true
    const verify = async () => {
      try {
        const [user, permissionInfo] = await Promise.all([
          apiRequest<AuthUser>('/auth/me', token),
          apiRequest<MePermissionsResponse>('/auth/me/permissions', token),
        ])
        if (!active) return
        if (!canUsePortal(user, portal)) return expire('Quyền truy cập đã thay đổi. Vui lòng đăng nhập lại.')
        if (!Array.isArray(permissionInfo?.permissions)) {
          return expire('Phản hồi quyền truy cập không hợp lệ. Vui lòng đăng nhập lại.')
        }
        const permissions = filterPermissions(permissionInfo.permissions)
        setSession((current) => (current?.accessToken === token ? { ...current, user, permissions } : current))
      } catch (error) {
        if (active) expire(errorMessage(error))
      } finally {
        if (active) setLoading(false)
      }
    }
    void verify()
    window.addEventListener('focus', verify)
    return () => {
      active = false
      window.removeEventListener('focus', verify)
    }
  }, [token, portal, expire])

  useEffect(() => {
    if (!session) return
    const remaining = Date.parse(session.expiresAt) - Date.now()
    if (!canRenew(session)) {
      const timer = window.setTimeout(() => expire(), Math.max(0, remaining))
      return () => window.clearTimeout(timer)
    }
    let timer = 0
    let active = true
    const run = async () => {
      try {
        const renewed = await renew(session.accessToken)
        if (active && !renewed) expire()
      } catch {
        if (!active) return
        if (canRenew(session)) timer = window.setTimeout(run, refreshRetryMs)
        else expire()
      }
    }
    timer = window.setTimeout(run, Math.max(1000, remaining - refreshLeadMs))
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [session, expire, renew])

  const login = async (email: string, password: string, selectedPortal: Portal) => {
    if (selectedPortal !== activePortal) throw new Error('Vui lòng sử dụng đúng trang đăng nhập của khu vực này.')
    let next: AuthSession
    if (authMode === 'demo') {
      const user = demoLogin(email, password, selectedPortal)
      next = {
        accessToken: `demo-${crypto.randomUUID()}`,
        expiresAt: new Date(Date.now() + 8 * 3600000).toISOString(),
        user,
        permissions: demoPermissionsFor(user.roles),
        portal: selectedPortal,
        mode: 'demo',
      }
    } else {
      const response = await apiRequest<LoginResponse>('/auth/login', undefined, {
        method: 'POST',
        body: JSON.stringify({ email: email.trim(), password }),
      })
      if (
        !response.accessToken ||
        !Number.isFinite(Date.parse(response.expiresAt)) ||
        Date.parse(response.expiresAt) <= Date.now() ||
        !Array.isArray(response.user?.roles)
      )
        throw new Error('Phản hồi đăng nhập không hợp lệ.')
      if (!canUsePortal(response.user, selectedPortal)) {
        await apiRequest('/auth/logout', response.accessToken, { method: 'POST' }).catch(() => undefined)
        throw new Error('Tài khoản này không có quyền truy cập cổng đã chọn.')
      }
      let permissions: Permission[]
      try {
        const permissionInfo = await apiRequest<MePermissionsResponse>('/auth/me/permissions', response.accessToken)
        if (!Array.isArray(permissionInfo?.permissions)) {
          throw new Error('Phản hồi quyền truy cập không hợp lệ.')
        }
        permissions = filterPermissions(permissionInfo.permissions)
      } catch (error) {
        await apiRequest('/auth/logout', response.accessToken, { method: 'POST' }).catch(() => undefined)
        throw error instanceof Error ? error : new Error('Không thể tải quyền truy cập của tài khoản.')
      }
      next = {
        accessToken: response.accessToken,
        expiresAt: response.expiresAt,
        refreshToken: response.refreshToken,
        refreshExpiresAt: response.refreshExpiresAt,
        user: response.user,
        permissions,
        portal: selectedPortal,
        mode: 'api',
      }
    }
    setNotice('')
    setSession(next)
    return next
  }

  const logout = async () => {
    const current = session
    expire('Bạn đã đăng xuất.')
    if (current?.mode === 'api') {
      try {
        await apiRequest('/auth/logout', current.accessToken, { method: 'POST' })
      } catch {
        setNotice('Đã đăng xuất trên thiết bị này. Chưa thể xác nhận thu hồi phiên trên máy chủ do lỗi kết nối.')
      }
    }
  }

  return (
    <AuthContext.Provider
      value={{
        portal: activePortal,
        session,
        loading,
        notice,
        login,
        logout,
        expire,
        updateUser,
        can: (permission) => hasPermission(session?.permissions, permission),
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}
