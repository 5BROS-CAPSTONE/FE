import { useEffect, useState } from 'react'

/** Giờ hiện tại, tự cập nhật để số đo hết hạn thì màn hình khóa cất cánh ngay. */
export function useNow(everyMs = 15_000) {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), everyMs)
    return () => window.clearInterval(timer)
  }, [everyMs])
  return now
}
