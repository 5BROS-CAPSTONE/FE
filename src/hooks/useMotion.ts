import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'

const reducedQuery = '(prefers-reduced-motion: reduce)'
const subscribe = (notify: () => void) => {
  const media = window.matchMedia(reducedQuery)
  media.addEventListener('change', notify)
  return () => media.removeEventListener('change', notify)
}

/** true khi máy người dùng đang bật giảm chuyển động. */
export const useReducedMotion = () => useSyncExternalStore(subscribe, () => window.matchMedia(reducedQuery).matches)

/** Số chạy dần tới giá trị mới thay vì nhảy thẳng. Máy bật giảm chuyển động thì đổi ngay. */
export function useTween(target: number, duration = 450) {
  const reduced = useReducedMotion()
  const [shown, setShown] = useState(target)
  const latest = useRef(target)

  useEffect(() => {
    const from = latest.current
    if (reduced || from === target) {
      latest.current = target
      return
    }
    const start = performance.now()
    let frame = requestAnimationFrame(function step(now) {
      const progress = Math.min(1, Math.max(0, now - start) / duration)
      latest.current = progress < 1 ? from + (target - from) * (1 - (1 - progress) ** 3) : target
      setShown(latest.current)
      if (progress < 1) frame = requestAnimationFrame(step)
    })
    return () => cancelAnimationFrame(frame)
  }, [target, duration, reduced])

  return reduced ? target : shown
}

/**
 * Một lượt chạy thử từ 0 đến 1; null khi đang đứng yên. Tự chạy khi `key` đổi và đã ngừng đổi được một lúc, hoặc khi
 * gọi play. Không chạy lúc mới mở trang.
 */
export function useRun(key: string, duration: number) {
  const reduced = useReducedMotion()
  const [progress, setProgress] = useState<number | null>(null)
  const frame = useRef(0)
  const ran = useRef(key)

  const play = useCallback(() => {
    cancelAnimationFrame(frame.current)
    const start = performance.now()
    frame.current = requestAnimationFrame(function step(now) {
      const next = Math.max(0, now - start) / duration
      setProgress(next < 1 ? next : null)
      if (next < 1) frame.current = requestAnimationFrame(step)
    })
  }, [duration])

  useEffect(() => {
    if (reduced || ran.current === key) return
    const timer = setTimeout(() => {
      ran.current = key
      play()
    }, 500)
    return () => clearTimeout(timer)
  }, [key, play, reduced])
  useEffect(() => () => cancelAnimationFrame(frame.current), [])

  return { progress: reduced ? null : progress, play, canPlay: !reduced }
}
