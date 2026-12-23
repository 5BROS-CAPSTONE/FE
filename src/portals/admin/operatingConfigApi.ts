import { apiRequest, ApiError } from '@/auth/api'
import {
  activeConfig,
  listConfigVersions,
  saveConfigVersion,
  type OperatingConfig,
  type OperatingConfigVersion,
} from './adminPreview'
import type { SettingChange } from './ConfirmChangesDialog'
import type { Caller } from './missionTypesApi'

export type { OperatingConfig, OperatingConfigVersion }
export type OperatingKey = keyof OperatingConfig
/** Giá trị đang gõ; chuỗi rỗng là chưa nhập. */
export type OperatingDraft = Record<OperatingKey, string>

export interface OperatingConfigState {
  /** null khi Expert chưa nhập lần nào. */
  current: OperatingConfigVersion | null
  /** Mới nhất trước, gồm cả bản đang áp dụng. */
  versions: OperatingConfigVersion[]
}

const range = (from: number, to: number, step = 1) =>
  Array.from({ length: Math.round((to - from) / step) + 1 }, (_, index) => Number((from + index * step).toFixed(1)))

const minuteStops = [1, 2, 3, 5, 10, 15, 20, 30, 45, 60, 90, 120, 180, 240, 360, 480, 720, 1440]
const dayStops = [1, 3, 7, 14, 21, 30, 45, 60, 90, 120, 180, 270, 365]

/**
 * Mức đầu và cuối của stops khớp OperatingValues bên BE. stops chỉ là các nấc của thanh kéo; gõ số thì được mọi giá
 * trị nằm giữa. Không có giá trị gợi ý: con số an toàn do Expert quyết định.
 */
export const operatingFields: Record<OperatingKey, { label: string; unit: string; integer: boolean; stops: number[] }> =
  {
    weatherTtlMinutes: { label: 'Hạn dùng dữ liệu thời tiết', unit: 'phút', integer: true, stops: minuteStops },
    socTtlMinutes: { label: 'Hạn dùng số đo mức pin', unit: 'phút', integer: true, stops: minuteStops },
    sohMaxAgeDays: { label: 'Hạn dùng số đo độ chai pin', unit: 'ngày', integer: true, stops: dayStops },
    energyReservePercent: { label: 'Pin luôn chừa lại', unit: '%', integer: false, stops: range(1, 99) },
    chargeRatePercentPerMinute: {
      label: 'Mỗi phút sạc được',
      unit: '%',
      integer: false,
      stops: range(0.1, 20, 0.1),
    },
    chargeTargetPercent: { label: 'Sạc tới mức này thì dừng', unit: '%', integer: false, stops: range(1, 100) },
  }
export const operatingKeys = Object.keys(operatingFields) as OperatingKey[]

export const toOperatingDraft = (values?: OperatingConfig): OperatingDraft =>
  Object.fromEntries(operatingKeys.map((key) => [key, values ? String(values[key]) : ''])) as OperatingDraft

export const fromOperatingDraft = (draft: OperatingDraft) =>
  Object.fromEntries(operatingKeys.map((key) => [key, Number(draft[key])])) as unknown as OperatingConfig

/** Lỗi của một ô, hoặc null khi dùng được. */
export function operatingProblem(key: OperatingKey, text: string): string | null {
  const { stops, unit, integer } = operatingFields[key]
  const min = stops[0]
  const max = stops[stops.length - 1]
  if (!text.trim()) return 'Chưa nhập số.'
  const value = Number(text)
  if (!Number.isFinite(value) || value < min || value > max) return `Nhập từ ${min} đến ${max} ${unit}.`
  if (integer && !Number.isInteger(value)) return 'Nhập số nguyên.'
  if (Number(value.toFixed(1)) !== value) return 'Chỉ nhập một chữ số sau dấu phẩy.'
  return null
}

export function operatingErrors(draft: OperatingDraft): Partial<Record<OperatingKey, string>> {
  return Object.fromEntries(
    operatingKeys.flatMap((key) => {
      const problem = operatingProblem(key, draft[key])
      return problem ? [[key, problem]] : []
    }),
  )
}

export const operatingText = (key: OperatingKey, value: number) =>
  operatingFields[key].unit === '%'
    ? `${value.toLocaleString('vi-VN')}%`
    : `${value.toLocaleString('vi-VN')} ${operatingFields[key].unit}`

export function operatingChanges(before: OperatingConfig | undefined, after: OperatingConfig): SettingChange[] {
  return operatingKeys
    .filter((key) => before?.[key] !== after[key])
    .map((key) => ({
      key,
      label: operatingFields[key].label,
      before: before ? operatingText(key, before[key]) : 'Chưa có',
      after: operatingText(key, after[key]),
    }))
}

export async function getOperatingConfig(mode: string, token?: string): Promise<OperatingConfigState> {
  if (mode === 'api') return apiRequest<OperatingConfigState>('/operating-config', token)
  const versions = await listConfigVersions()
  return { versions, current: activeConfig(versions) ?? null }
}

/** Lưu là áp dụng ngay. baseVersionNo để BE phát hiện người khác vừa lưu trước. */
export async function saveOperatingConfig(
  caller: Caller,
  values: OperatingConfig,
  reason: string,
  baseVersionNo: number,
): Promise<OperatingConfigState> {
  if (caller.mode === 'api')
    return apiRequest<OperatingConfigState>('/operating-config', caller.token, {
      method: 'PUT',
      body: JSON.stringify({ values, reason: reason.trim(), baseVersionNo }),
    })
  const { current } = await getOperatingConfig(caller.mode)
  if ((current?.versionNo ?? 0) !== baseVersionNo)
    throw new ApiError('Dữ liệu vừa được người khác sửa. Hãy tải lại rồi thử lại.', 409)
  await saveConfigVersion(caller.actor, values, reason)
  return getOperatingConfig(caller.mode)
}
