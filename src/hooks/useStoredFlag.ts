import { useState } from 'react'

/** Lựa chọn bật/tắt nhớ trên trình duyệt này; trình duyệt chặn lưu thì chỉ nhớ tới khi tải lại trang. */
export function useStoredFlag(key: string) {
  const [on, setOn] = useState(() => {
    try {
      return localStorage.getItem(key) === '1'
    } catch {
      return false
    }
  })
  const change = (next: boolean) => {
    setOn(next)
    try {
      localStorage.setItem(key, next ? '1' : '0')
    } catch {
      /* Không lưu được thì thôi, giao diện vẫn đổi. */
    }
  }
  return [on, change] as const
}
