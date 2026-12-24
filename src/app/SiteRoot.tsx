import { Outlet, ScrollRestoration } from 'react-router-dom'
import BackTrailProvider from '@/app/BackTrailProvider'
import PublicSettingsProvider from '@/settings/PublicSettingsProvider'
export default function SiteRoot() {
  return (
    <PublicSettingsProvider>
      <BackTrailProvider>
        <Outlet />
      </BackTrailProvider>
      <ScrollRestoration />
    </PublicSettingsProvider>
  )
}
