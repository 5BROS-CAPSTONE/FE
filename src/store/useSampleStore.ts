import { useCallback, useEffect, useRef, useState } from 'react'
import { RuleError } from '@/features/requests/ticketRules'

const read = <T>(key: string, complete: (saved: T) => boolean): T | null => {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? 'null') as T | null
    return saved && complete(saved) ? saved : null
  } catch {
    // Bản lưu hỏng thì dựng lại dữ liệu mẫu.
    return null
  }
}

export type RunResult<T> = { ok: true; value: T } | { ok: false; error: string }

/** Dữ liệu mẫu lưu trên trình duyệt: thao tác sai luật thì không lưu gì và trả câu lỗi. */
export function useSampleStore<Data>(key: string, seed: () => Data, complete: (saved: Data) => boolean) {
  const [data, setData] = useState(() => read(key, complete) ?? seed())
  const [toast, setToast] = useState<string | null>(null)
  const latest = useRef(data)
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(timer.current), [])
  // Cổng còn lại đang mở ở tab khác vừa lưu thì lấy theo, để hai bên không ghi đè nhau.
  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key !== key) return
      const saved = read(key, complete)
      if (!saved) return
      latest.current = saved
      setData(saved)
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [key, complete])

  const notify = useCallback((message: string) => {
    setToast(message)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setToast(null), 3500)
  }, [])

  const apply = <T>(action: (draft: Data) => T, success?: string): RunResult<T> => {
    const draft = structuredClone(latest.current)
    try {
      const value = action(draft)
      latest.current = draft
      setData(draft)
      try {
        localStorage.setItem(key, JSON.stringify(draft))
      } catch {
        // Trình duyệt chặn hoặc hết chỗ lưu: dữ liệu mẫu vẫn dùng được trong phiên này.
      }
      if (success) notify(success)
      return { ok: true, value }
    } catch (failure) {
      if (failure instanceof RuleError) return { ok: false, error: failure.message }
      throw failure
    }
  }
  return { data, toast, notify, apply }
}
