import { useEffect, useState } from 'react'
import { apiRequest } from '@/auth/api'
import { useAuth } from '@/auth/authContext'
export function useFieldImpact(id?: string) {
  const { session } = useAuth()
  const [loaded, setImpact] = useState<{ id: string; inFlight: boolean; affectedFlights: { code: string }[] } | null>(
    null,
  )
  const impact = loaded?.id === id ? loaded : null
  const [failure, setFailure] = useState<string>()
  const token = session?.accessToken
  useEffect(() => {
    if (!id || !token) return
    const controller = new AbortController()
    apiRequest<Omit<NonNullable<typeof impact>, 'id'>>(`/fields/${id}/deactivation-impact`, token, {
      signal: controller.signal,
    })
      .then((value) => {
        if (!controller.signal.aborted) setImpact({ ...value, id })
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailure(id)
      })
    return () => controller.abort()
  }, [id, token])
  return {
    blocked: !!id && (!impact || impact.inFlight),
    warning: (
      <>
        {id && !impact && (
          <p role="status">
            {failure === id
              ? 'Không kiểm tra được chuyến bay. Đóng hộp thoại và thử lại.'
              : 'Đang kiểm tra chuyến bay…'}
          </p>
        )}
        {impact?.inFlight && <p role="alert">Đang có chuyến bay. Chờ chuyến bay kết thúc rồi ngưng.</p>}
        {!!impact?.affectedFlights.length && (
          <p>Các chuyến cần xem lại kế hoạch: {impact.affectedFlights.map((item) => item.code).join(', ')}</p>
        )}
      </>
    ),
  }
}
