import { createContext, useContext } from 'react'
import { apiRequest, authMode } from '@/auth/api'
import { COOPERATIVE } from '@/mocks/data'
import { readDemoSettings } from './demoSettings'

/** Phần cấu hình ai cũng xem được, kể cả khi chưa đăng nhập (GET /system-settings/public). */
export interface PublicSettings {
  organizationName: string
  contactPhone: string | null
  contactEmail: string | null
  /** null khi không bảo trì. */
  maintenanceMessage: string | null
}

/** Dùng trong lúc chưa tải được cấu hình, để không ô nào bị trống. */
export const fallbackSettings: PublicSettings = {
  organizationName: COOPERATIVE,
  contactPhone: null,
  contactEmail: null,
  maintenanceMessage: null,
}

export async function loadPublicSettings(): Promise<PublicSettings> {
  if (authMode === 'api') return apiRequest<PublicSettings>('/system-settings/public')
  const { organizationName, contactPhone, contactEmail, maintenanceEnabled, maintenanceMessage } = readDemoSettings()
  return {
    organizationName,
    contactPhone,
    contactEmail,
    maintenanceMessage: maintenanceEnabled ? maintenanceMessage : null,
  }
}

export const PublicSettingsContext = createContext<{ settings: PublicSettings; refresh: () => void }>({
  settings: fallbackSettings,
  refresh: () => {},
})

export const usePublicSettings = () => useContext(PublicSettingsContext)
