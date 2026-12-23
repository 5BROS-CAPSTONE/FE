import { createContext, useContext } from 'react'
import type { Actor } from './ticketRules'
import type { RequestsData } from './types'

export interface RequestsStore {
  data: RequestsData
  /** Rỗng khi người dùng là nhân viên. */
  customerId: string
  userName: string
  toast: string | null
  /**
   * Chạy một thao tác nghiệp vụ. Thành công thì lưu và trả kết quả; sai luật thì không lưu gì
   * và trả câu lỗi để màn hình hiện ra.
   */
  run: <T>(
    action: (data: RequestsData, actor: Actor) => T,
    success?: string,
  ) => { ok: true; value: T } | { ok: false; error: string }
}

export const RequestsContext = createContext<RequestsStore | null>(null)

export function useRequests() {
  const store = useContext(RequestsContext)
  if (!store) throw new Error('useRequests must be used inside RequestsProvider')
  return store
}
