import { useState } from 'react'
import { errorMessage } from '@/auth/api'

export const formatDateTime = (value?: string) =>
  value ? new Date(value).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' }) : '—'

/** Một chỗ giữ trạng thái bận / lỗi / thông báo cho các thao tác ghi trên màn dữ liệu tạm. */
export function useAction(onDone: () => void) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState('')
  const run = async (action: () => Promise<unknown>, message: string) => {
    setBusy(true)
    setError('')
    setDone('')
    try {
      await action()
      setDone(message)
      onDone()
      return true
    } catch (failure) {
      setError(errorMessage(failure))
      return false
    } finally {
      setBusy(false)
    }
  }
  return { busy, error, done, run, clear: () => (setError(''), setDone('')) }
}

/** "vừa xong", "5 phút trước", "3 ngày trước"… Quá 30 ngày thì hiện ngày cụ thể. */
export function formatRelative(value: string | undefined, now: number = Date.now()) {
  if (!value) return '—'
  const seconds = Math.round((now - new Date(value).getTime()) / 1000)
  if (Number.isNaN(seconds)) return '—'
  if (seconds < 45) return 'vừa xong'
  const minutes = Math.round(seconds / 60)
  if (minutes < 60) return `${minutes} phút trước`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours} giờ trước`
  const days = Math.round(hours / 24)
  if (days <= 30) return `${days} ngày trước`
  return new Date(value).toLocaleDateString('vi-VN')
}

/** Hai chữ cái đầu của tên cuối và tên đầu, dùng cho ảnh đại diện chữ. */
export function initials(fullName: string) {
  // Chỉ lấy chữ cái: "Quản trị 5BROS" thành "BQ" chứ không phải "5Q".
  const letters = fullName
    .trim()
    .split(/\s+/)
    .map((word) => word.match(/\p{L}/u)?.[0])
    .filter((letter): letter is string => !!letter)
  if (!letters.length) return '?'
  const last = letters.length > 1 ? letters[letters.length - 1] : ''
  return `${last}${letters[0]}`.toUpperCase()
}

/** "1 giờ 05 phút" hoặc "12 phút". */
export function formatDuration(ms: number) {
  const minutes = Math.floor(ms / 60_000)
  const hours = Math.floor(minutes / 60)
  if (hours >= 24) return `${Math.floor(hours / 24)} ngày ${hours % 24} giờ`
  if (hours) return `${hours} giờ ${String(minutes % 60).padStart(2, '0')} phút`
  return `${Math.max(minutes, 0)} phút`
}
