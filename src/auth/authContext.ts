import { createContext, useContext } from 'react'
import type { AuthSession, AuthUser, Permission, Portal } from './model'

export interface AuthStore {
  portal: Portal
  session: AuthSession | null
  loading: boolean
  notice: string
  login: (email: string, password: string, portal: Portal) => Promise<AuthSession>
  logout: () => Promise<void>
  expire: (message?: string) => void
  /** Thay thông tin người dùng trong phiên sau khi họ tự sửa hồ sơ. */
  updateUser: (user: AuthUser) => void
  can: (permission: Permission) => boolean
}
export const AuthContext = createContext<AuthStore | null>(null)
export function useAuth() {
  const auth = useContext(AuthContext)
  if (!auth) throw new Error('useAuth must be used inside AuthProvider')
  return auth
}
