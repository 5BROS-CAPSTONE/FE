import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { installMatchMedia } from '@/test/dom'
import { useRun, useTween } from './useMotion'

beforeEach(() => {
  installMatchMedia(false)
  vi.useFakeTimers({
    toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance'],
  })
})
afterEach(() => void vi.useRealTimers())
const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms))

describe('useTween', () => {
  it('chạy dần rồi dừng đúng giá trị mới, đổi giữa chừng thì đi tiếp từ chỗ đang đứng', () => {
    const { result, rerender } = renderHook(({ value }) => useTween(value, 400), { initialProps: { value: 0 } })
    rerender({ value: 100 })
    wait(100)
    const middle = result.current
    expect(middle).toBeGreaterThan(0)
    expect(middle).toBeLessThan(100)
    rerender({ value: 50 })
    wait(600)
    expect(result.current).toBe(50)
  })

  it('máy bật giảm chuyển động thì đổi ngay', () => {
    installMatchMedia(true)
    const { result, rerender } = renderHook(({ value }) => useTween(value), { initialProps: { value: 0 } })
    rerender({ value: 100 })
    expect(result.current).toBe(100)
  })
})

describe('useRun', () => {
  it('không chạy lúc mới mở; đổi số thì đợi ngừng đổi mới chạy một lượt', () => {
    const { result, rerender } = renderHook(({ value }) => useRun(value, 1_000), { initialProps: { value: 'a' } })
    wait(1_000)
    expect(result.current.progress).toBeNull()
    rerender({ value: 'b' })
    wait(300)
    rerender({ value: 'c' })
    wait(300)
    expect(result.current.progress).toBeNull()
    wait(700)
    expect(result.current.progress).toBeGreaterThan(0)
    wait(1_500)
    expect(result.current.progress).toBeNull()
  })
})
