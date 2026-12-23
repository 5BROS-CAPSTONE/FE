import { Outlet, ScrollRestoration } from 'react-router-dom'
import PublicSettingsProvider from '@/settings/PublicSettingsProvider'
export default function SiteRoot() {
  return (
    <PublicSettingsProvider>
      <Outlet />
      <ScrollRestoration />
    </PublicSettingsProvider>
  )
}
