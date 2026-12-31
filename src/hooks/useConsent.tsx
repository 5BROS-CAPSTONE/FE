import { useRef, useState } from 'react'
import { apiRequest, errorMessage } from '@/auth/api'
import { useAuth } from '@/auth/authContext'
import ConsentDialog, { type ConsentRequest } from '@/components/ui/ConsentDialog'

/**
 * Chặn một thao tác cho tới khi khách bấm đồng ý. `request` là null thì không có gì cần hỏi, chạy luôn.
 * Câu trả lời ghi vào nhật ký trước; ghi không được thì chưa cho gửi, để không có thông tin nào đi mà thiếu dấu vết.
 */
export function useConsent() {
  const { session } = useAuth()
  const [waiting, setWaiting] = useState<{ request: ConsentRequest; run: () => void } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const answered = useRef(false)

  const ask = (request: ConsentRequest | null | undefined, run: () => void) => {
    if (!request) return run()
    answered.current = false
    setError('')
    setWaiting({ request, run })
  }
  const record = (agreed: boolean, { kinds, fileCount = 0 }: ConsentRequest) =>
    session?.mode === 'api'
      ? apiRequest('/me/consents', session.accessToken, {
          method: 'POST',
          body: JSON.stringify({ agreed, items: kinds, fileCount }),
        })
      : null

  const agree = async () => {
    if (!waiting || answered.current) return
    answered.current = true
    const saving = record(true, waiting.request)
    if (saving) {
      setBusy(true)
      setError('')
      try {
        await saving
      } catch (failure) {
        answered.current = false
        setError(`Chưa ghi nhận được câu trả lời nên chưa gửi gì. ${errorMessage(failure)}`)
        return
      } finally {
        setBusy(false)
      }
    }
    setWaiting(null)
    waiting.run()
  }
  const decline = () => {
    if (!waiting || answered.current) return
    answered.current = true
    // Không ghi được lần từ chối thì vẫn phải cho khách đóng lại, vì không có gì được gửi đi.
    void record(false, waiting.request)?.catch(() => {})
    setWaiting(null)
  }
  const popup = waiting && (
    <ConsentDialog
      request={waiting.request}
      busy={busy}
      error={error}
      onAgree={() => void agree()}
      onDecline={decline}
    />
  )
  return { ask, popup }
}
