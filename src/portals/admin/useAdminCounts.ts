import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import type { NavCounts } from '@/app/navigation'
import { useAuth } from '@/auth/authContext'
import { listAllAccounts } from './accountsApi'
import { adminAttention, adminCounts } from './adminAttention'
import { summarizeAccounts } from './adminOverview'
import { listMissionTypes } from './missionTypesApi'
import { getOperatingConfig } from './operatingConfigApi'

const refreshMs = 60_000

/**
 * Số việc trên thanh bên của Admin. Hỏi lại khi đổi trang và mỗi phút.
 * Lấy không được thì giữ số cũ; lỗi đã có từng trang tự báo.
 */
export function useAdminCounts(): NavCounts {
  const { session } = useAuth()
  const { pathname } = useLocation()
  const token = session?.accessToken
  const mode = session?.mode ?? 'demo'
  const [counts, setCounts] = useState<NavCounts>({})
  useEffect(() => {
    let active = true
    const load = async () => {
      try {
        const [all, types, operating] = await Promise.all([
          listAllAccounts(mode, token),
          listMissionTypes(mode, token),
          getOperatingConfig(mode, token),
        ])
        if (!active) return
        const config = {
          missionTypes: types.filter((item) => item.active).length,
          activeConfig: operating.current?.versionNo,
          waitingReview: 0,
        }
        setCounts(adminCounts(adminAttention(summarizeAccounts(all.items, Date.now()), config)))
      } catch {
        // Giữ số đang hiện.
      }
    }
    void load()
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void load()
    }, refreshMs)
    return () => {
      active = false
      window.clearInterval(timer)
    }
  }, [mode, token, pathname])
  return counts
}
