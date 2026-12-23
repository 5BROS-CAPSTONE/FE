import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { fallbackSettings, loadPublicSettings, PublicSettingsContext } from './publicSettings'

const refreshEveryMs = 60_000

/** Tải tên đơn vị, liên hệ và thông báo bảo trì; tự tải lại mỗi phút để người đang mở trang cũng thấy. */
export default function PublicSettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState(fallbackSettings)
  const [reload, setReload] = useState(0)

  useEffect(() => {
    let active = true
    const load = () =>
      loadPublicSettings().then(
        (next) => active && setSettings(next),
        // Không tải được thì giữ giá trị đang có, không làm phiền người dùng.
        () => undefined,
      )
    void load()
    const timer = window.setInterval(() => {
      if (!document.hidden) void load()
    }, refreshEveryMs)
    return () => {
      active = false
      window.clearInterval(timer)
    }
  }, [reload])

  const value = useMemo(() => ({ settings, refresh: () => setReload((count) => count + 1) }), [settings])
  return <PublicSettingsContext.Provider value={value}>{children}</PublicSettingsContext.Provider>
}
