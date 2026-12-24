import { COOPERATIVE } from '@/mocks/data'

/** Toàn bộ cấu hình hệ thống, đúng hình dạng GET /system-settings trả về (CFG-04). */
export interface SystemSettings {
  organizationName: string
  contactPhone: string | null
  contactEmail: string | null
  sessionHours: number
  loginMaxFailures: number
  loginBlockMinutes: number
  activationLinkHours: number
  pdfMaxMb: number
  maintenanceEnabled: boolean
  maintenanceMessage: string | null
  /** null khi chưa ai sửa. */
  updatedByName: string | null
  updatedAt: string
  version: number
}

export const demoSettingsKey = 'smartdronehub-system-settings-v1:demo'

/** Cùng giá trị ban đầu với migration create_system_settings bên BE. */
const initial: SystemSettings = {
  organizationName: COOPERATIVE,
  contactPhone: null,
  contactEmail: null,
  sessionHours: 12,
  loginMaxFailures: 5,
  loginBlockMinutes: 15,
  activationLinkHours: 72,
  pdfMaxMb: 20,
  maintenanceEnabled: false,
  maintenanceMessage: null,
  updatedByName: null,
  updatedAt: '2026-12-23T00:00:00.000Z',
  version: 0,
}

/** Chế độ demo lưu trên trình duyệt để đổi sang cổng khác vẫn thấy thông báo bảo trì. */
export function readDemoSettings(): SystemSettings {
  try {
    const saved = window.localStorage.getItem(demoSettingsKey)
    return saved ? { ...initial, ...(JSON.parse(saved) as Partial<SystemSettings>) } : { ...initial }
  } catch {
    return { ...initial }
  }
}

export function writeDemoSettings(settings: SystemSettings) {
  window.localStorage.setItem(demoSettingsKey, JSON.stringify(settings))
}
