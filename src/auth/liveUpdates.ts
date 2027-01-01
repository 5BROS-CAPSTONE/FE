import { openEventStream } from './api'

const firstDelayMs = 2_000
const maxDelayMs = 30_000
/** Máy chủ gửi nhịp 25 giây một lần; im lâu hơn mức này là đường nối đã chết, ví dụ sau khi máy tính ngủ. */
const silenceMs = 60_000

const visible = () => document.visibilityState === 'visible'

/**
 * Nghe máy chủ báo có thay đổi rồi gọi `onChange`. Tin không kèm nội dung nên nơi gọi phải tự tải lại.
 *
 * Chỉ nối khi tab đang hiện: trình duyệt cho mỗi địa chỉ HTTP/1.1 tối đa 6 đường nối, nên mở nhiều tab mà tab nào
 * cũng giữ một đường thì các lời gọi API khác bị kẹt. Tab hiện lại thì nối lại và tải lại một lần.
 * `onState` báo lúc nối được và lúc mất nối.
 * Không nối được thì vẫn gọi `onChange` mỗi 30 giây.
 */
export function listenForChanges(
  token: string,
  onChange: () => void,
  onState?: (connected: boolean) => void,
): () => void {
  let attempt: AbortController | null = null
  let timer = 0
  let delay = firstDelayMs
  let missed = false

  const connect = async () => {
    const controller = new AbortController()
    attempt = controller
    let silence = 0
    const heard = () => {
      window.clearTimeout(silence)
      silence = window.setTimeout(() => controller.abort(), silenceMs)
    }
    try {
      heard()
      await openEventStream('/me/events', token, controller.signal, heard, (name) => {
        if (name === 'ready') {
          delay = firstDelayMs
          onState?.(true)
          // Lúc mất nối có thể đã lỡ tin.
          if (missed) onChange()
          missed = false
        } else if (name === 'tickets') onChange()
      })
    } catch {
      // Mất mạng hoặc máy chủ đang khởi động lại: thử lại bên dưới.
    } finally {
      window.clearTimeout(silence)
    }
    if (attempt !== controller) return
    attempt = null
    missed = true
    onState?.(false)
    if (delay >= maxDelayMs) onChange()
    timer = window.setTimeout(() => void connect(), delay)
    delay = Math.min(delay * 2, maxDelayMs)
  }
  const disconnect = () => {
    window.clearTimeout(timer)
    const current = attempt
    attempt = null
    current?.abort()
  }
  const onVisibility = () => {
    disconnect()
    if (visible()) {
      delay = firstDelayMs
      void connect()
    } else missed = true
  }

  document.addEventListener('visibilitychange', onVisibility)
  if (visible()) void connect()
  else missed = true
  return () => {
    document.removeEventListener('visibilitychange', onVisibility)
    disconnect()
  }
}
