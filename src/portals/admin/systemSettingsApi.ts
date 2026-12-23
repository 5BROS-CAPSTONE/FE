import { apiRequest, ApiError } from '@/auth/api'
import { readDemoSettings, writeDemoSettings, type SystemSettings } from '@/settings/demoSettings'
import { recordAuditEvent } from './adminPreview'

export type { SystemSettings }

type NumberKey = 'sessionHours' | 'loginMaxFailures' | 'loginBlockMinutes' | 'activationLinkHours' | 'pdfMaxMb'
export type SettingsInput = Omit<SystemSettings, 'updatedByName' | 'updatedAt' | 'version'>
export type SettingKey = keyof SettingsInput
/** Giá trị đang gõ trong biểu mẫu. */
export type SettingsDraft = Record<Exclude<SettingKey, 'maintenanceEnabled'>, string> & { maintenanceEnabled: boolean }

export const settingLabels: Record<SettingKey, string> = {
  organizationName: 'Tên đơn vị',
  contactPhone: 'Số điện thoại liên hệ',
  contactEmail: 'Email liên hệ',
  sessionHours: 'Thời gian giữ đăng nhập',
  loginMaxFailures: 'Số lần sai mật khẩu cho phép',
  loginBlockMinutes: 'Thời gian chặn',
  activationLinkHours: 'Hạn của link kích hoạt',
  pdfMaxMb: 'Dung lượng tối đa mỗi file PDF',
  maintenanceEnabled: 'Thông báo bảo trì',
  maintenanceMessage: 'Nội dung thông báo',
}

/** Mức tối thiểu, tối đa khớp UpdateSystemSettingsRequest bên BE. */
export const numberSettings: Record<NumberKey, { unit: string; min: number; max: number }> = {
  sessionHours: { unit: 'giờ', min: 1, max: 24 },
  loginMaxFailures: { unit: 'lần', min: 3, max: 10 },
  loginBlockMinutes: { unit: 'phút', min: 5, max: 120 },
  activationLinkHours: { unit: 'giờ', min: 1, max: 168 },
  pdfMaxMb: { unit: 'MB', min: 1, max: 50 },
}
const numberKeys = Object.keys(numberSettings) as NumberKey[]

const phonePattern = /^\+?[0-9][0-9 .-]{6,18}[0-9]$/
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export const toDraft = (settings: SystemSettings): SettingsDraft => ({
  organizationName: settings.organizationName,
  contactPhone: settings.contactPhone ?? '',
  contactEmail: settings.contactEmail ?? '',
  sessionHours: String(settings.sessionHours),
  loginMaxFailures: String(settings.loginMaxFailures),
  loginBlockMinutes: String(settings.loginBlockMinutes),
  activationLinkHours: String(settings.activationLinkHours),
  pdfMaxMb: String(settings.pdfMaxMb),
  maintenanceEnabled: settings.maintenanceEnabled,
  maintenanceMessage: settings.maintenanceMessage ?? '',
})

export const fromDraft = (draft: SettingsDraft): SettingsInput => ({
  organizationName: draft.organizationName.trim(),
  contactPhone: draft.contactPhone.trim() || null,
  contactEmail: draft.contactEmail.trim() || null,
  sessionHours: Number(draft.sessionHours),
  loginMaxFailures: Number(draft.loginMaxFailures),
  loginBlockMinutes: Number(draft.loginBlockMinutes),
  activationLinkHours: Number(draft.activationLinkHours),
  pdfMaxMb: Number(draft.pdfMaxMb),
  maintenanceEnabled: draft.maintenanceEnabled,
  maintenanceMessage: draft.maintenanceMessage.trim() || null,
})

export function draftErrors(draft: SettingsDraft): Partial<Record<SettingKey, string>> {
  const errors: Partial<Record<SettingKey, string>> = {}
  if (!draft.organizationName.trim()) errors.organizationName = 'Nhập tên đơn vị.'
  const phone = draft.contactPhone.trim()
  if (phone && !phonePattern.test(phone)) errors.contactPhone = 'Số điện thoại chưa đúng.'
  const email = draft.contactEmail.trim()
  if (email && !emailPattern.test(email)) errors.contactEmail = 'Email chưa đúng.'
  for (const key of numberKeys) {
    const { min, max, unit } = numberSettings[key]
    const value = Number(draft[key])
    if (!draft[key].trim() || !Number.isInteger(value) || value < min || value > max)
      errors[key] = `Nhập số nguyên từ ${min} đến ${max} ${unit}.`
  }
  if (draft.maintenanceEnabled && !draft.maintenanceMessage.trim())
    errors.maintenanceMessage = 'Nhập nội dung để mọi người biết.'
  return errors
}

/** Giá trị để người đọc xem, ví dụ "12 giờ". */
export function settingText(key: SettingKey, value: SettingsInput[SettingKey]) {
  if (typeof value === 'boolean') return value ? 'Đang bật' : 'Đang tắt'
  if (value === null || value === '') return '(trống)'
  return key in numberSettings ? `${value} ${numberSettings[key as NumberKey].unit}` : String(value)
}

export function settingChanges(before: SystemSettings, after: SettingsInput) {
  return (Object.keys(settingLabels) as SettingKey[])
    .filter((key) => before[key] !== after[key])
    .map((key) => ({
      key,
      label: settingLabels[key],
      before: settingText(key, before[key]),
      after: settingText(key, after[key]),
    }))
}

export async function getSystemSettings(mode: string, token?: string): Promise<SystemSettings> {
  return mode === 'api' ? apiRequest<SystemSettings>('/system-settings', token) : readDemoSettings()
}

export async function updateSystemSettings(
  mode: string,
  token: string | undefined,
  actor: string,
  input: SettingsInput,
  reason: string,
  version: number,
): Promise<SystemSettings> {
  if (mode === 'api')
    return apiRequest<SystemSettings>('/system-settings', token, {
      method: 'PUT',
      body: JSON.stringify({ ...input, reason: reason.trim(), version }),
    })
  const current = readDemoSettings()
  if (current.version !== version) throw new ApiError('Dữ liệu vừa được người khác sửa. Hãy tải lại rồi thử lại.', 409)
  const next = { ...input, updatedByName: actor, updatedAt: new Date().toISOString(), version: version + 1 }
  writeDemoSettings(next)
  const changed = settingChanges(current, input).map((change) => change.key)
  recordAuditEvent(actor, {
    entityType: 'SYSTEM_SETTING',
    entityKey: 'system',
    actionCode: 'UPDATE',
    before: Object.fromEntries(changed.map((key) => [key, current[key]])),
    after: Object.fromEntries(changed.map((key) => [key, input[key]])),
    reason: reason.trim(),
  })
  return next
}
