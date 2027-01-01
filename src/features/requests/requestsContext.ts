import { createContext, useContext } from 'react'
import type { TicketCommand } from './ticketClient'
import type { Actor } from './ticketRules'
import type { RequestsData } from './types'

export interface RequestsStore {
  data: RequestsData
  /** true khi phiếu và cánh đồng lấy từ máy chủ. */
  remote: boolean
  /** Chỉ có khi lấy từ máy chủ: đang nghe được tin mới hay không, và lần tải gần nhất (mili giây). */
  live?: { connected: boolean; at: number }
  /** Chưa hiện được nội dung trang: đang tải, hoặc tải lỗi kèm nút thử lại. */
  gate?: { problem: string; retry: () => void }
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
  /**
   * Chạy một thao tác trên phiếu hoặc cánh đồng, ở bản demo lẫn khi nối máy chủ.
   * Trả câu lỗi, hoặc null khi xong; `onDone` chạy sau khi đã lưu.
   */
  act: <T>(
    command: TicketCommand<T>,
    success: string,
    onDone?: (value: T) => void,
  ) => string | null | Promise<string | null>
  markRead: (id: string) => void
}

export const RequestsContext = createContext<RequestsStore | null>(null)

export function useRequests() {
  const store = useContext(RequestsContext)
  if (!store) throw new Error('useRequests must be used inside RequestsProvider')
  return store
}
