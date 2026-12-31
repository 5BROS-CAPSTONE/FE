import { useCallback, useEffect, useState } from 'react'
import { ApiError, errorMessage } from '@/auth/api'
import { useAuth } from '@/auth/authContext'
import { getFieldWeather, type FieldWeather } from './weatherApi'

export const refreshMinutes = 30
const refreshMs = refreshMinutes * 60_000

/**
 * Thời tiết của một cánh đồng. Đang mở trang thì tự lấy lại sau mỗi 30 phút; tab bị ẩn thì chờ tới lúc quay lại.
 * Lấy lại không được thì vẫn giữ số cũ và trả kèm `error` để màn hình báo.
 */
export function useFieldWeather(fieldId: string | undefined, from = '', to = '') {
  const { session, expire } = useAuth()
  const token = session?.accessToken
  const live = session?.mode === 'api'
  const [turn, setTurn] = useState(0)
  const [result, setResult] = useState<{ key: string; weather?: FieldWeather; error?: string } | null>(null)
  const key = [fieldId, from, to].join('|')

  useEffect(() => {
    if (!live || !fieldId) return
    let active = true
    const askedAt = Date.now()
    getFieldWeather(token, fieldId, from ? { from, to } : undefined).then(
      (weather) => {
        if (!active) return
        // Thời tiết chỉ là phần xem thêm: trả lời thiếu số thì báo lỗi, không để làm hỏng cả phiếu hay Tổng quan.
        if (Array.isArray(weather?.hours)) setResult({ key, weather })
        else setResult({ key, error: 'Dịch vụ thời tiết trả về dữ liệu không đọc được.' })
      },
      (failure) => {
        if (!active) return
        if (failure instanceof ApiError && failure.status === 401) return expire()
        const error = errorMessage(failure)
        setResult((current) => (current?.key === key ? { ...current, error } : { key, error }))
      },
    )
    // Ngày đã qua thì số không đổi nữa.
    const refresh = () => {
      if (!from && !document.hidden && Date.now() - askedAt >= refreshMs) setTurn((value) => value + 1)
    }
    const timer = window.setInterval(refresh, 60_000)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      active = false
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [live, token, fieldId, from, to, key, turn, expire])

  const shown = result?.key === key ? result : null
  const reload = useCallback(() => setTurn((value) => value + 1), [])
  return { live, weather: shown?.weather, error: shown?.error, reload }
}
