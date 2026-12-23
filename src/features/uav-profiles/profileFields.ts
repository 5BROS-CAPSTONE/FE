import { vnDate } from '@/features/requests/dates'
import { capabilities } from '@/features/fleet/labels'
import type { Capability, ProfileSpecs } from '@/types'

type TextKey = 'manufacturer' | 'model' | 'sourceUrl' | 'sourceDate'
export type NumericKey = Exclude<keyof ProfileSpecs, TextKey | 'capabilities'>

export interface NumericField {
  key: NumericKey
  label: string
  unit: string
  required: boolean
  step?: string
}

export const numericFields: Record<NumericKey, NumericField> = {
  emptyWeightKg: { key: 'emptyWeightKg', label: 'Khối lượng rỗng', unit: 'kg', required: true },
  maxPayloadKg: { key: 'maxPayloadKg', label: 'Tải trọng tối đa', unit: 'kg', required: true },
  mtowKg: { key: 'mtowKg', label: 'Cất cánh tối đa (MTOW)', unit: 'kg', required: true },
  batteryCapacityAh: {
    key: 'batteryCapacityAh',
    label: 'Dung lượng pin',
    unit: 'Ah',
    required: true,
  },
  batteryEnergyWh: {
    key: 'batteryEnergyWh',
    label: 'Năng lượng pin',
    unit: 'Wh',
    required: false,
    step: '1',
  },
  batteriesPerDrone: {
    key: 'batteriesPerDrone',
    label: 'Số pin trên một drone',
    unit: 'cái',
    required: true,
    step: '1',
  },
  maxWindMs: { key: 'maxWindMs', label: 'Sức chịu gió tối đa', unit: 'm/s', required: true },
  minTempC: { key: 'minTempC', label: 'Nhiệt độ tối thiểu', unit: '°C', required: true, step: '1' },
  maxTempC: { key: 'maxTempC', label: 'Nhiệt độ tối đa', unit: '°C', required: true, step: '1' },
  maxSpeedMs: { key: 'maxSpeedMs', label: 'Tốc độ bay tối đa', unit: 'm/s', required: true },
  maxFlightTimeMin: {
    key: 'maxFlightTimeMin',
    label: 'Thời gian bay tối đa',
    unit: 'phút',
    required: true,
    step: '0.5',
  },
}

export type FieldKey = NumericKey | TextKey
export type FormValues = Record<FieldKey, string> & { capabilities: Capability[] }

export const emptyForm: FormValues = {
  manufacturer: 'DJI',
  model: '',
  emptyWeightKg: '',
  maxPayloadKg: '',
  mtowKg: '',
  batteryCapacityAh: '',
  batteryEnergyWh: '',
  batteriesPerDrone: '1',
  maxWindMs: '',
  minTempC: '',
  maxTempC: '',
  maxSpeedMs: '',
  maxFlightTimeMin: '',
  sourceUrl: '',
  sourceDate: '',
  capabilities: [],
}

const fieldKeys = Object.keys(emptyForm).filter((key) => key !== 'capabilities') as FieldKey[]

export function toForm(specs: ProfileSpecs): FormValues {
  const text = Object.fromEntries(fieldKeys.map((key) => [key, String(specs[key] ?? '')])) as Record<FieldKey, string>
  return { ...text, capabilities: [...specs.capabilities] }
}

export function toSpecs(values: FormValues): ProfileSpecs {
  const num = (k: NumericKey) => Number(values[k])
  return {
    manufacturer: values.manufacturer.trim(),
    model: values.model.trim(),
    emptyWeightKg: num('emptyWeightKg'),
    maxPayloadKg: num('maxPayloadKg'),
    mtowKg: num('mtowKg'),
    batteryCapacityAh: num('batteryCapacityAh'),
    batteryEnergyWh: values.batteryEnergyWh === '' ? null : num('batteryEnergyWh'),
    batteriesPerDrone: num('batteriesPerDrone'),
    maxWindMs: num('maxWindMs'),
    minTempC: num('minTempC'),
    maxTempC: num('maxTempC'),
    maxSpeedMs: num('maxSpeedMs'),
    maxFlightTimeMin: num('maxFlightTimeMin'),
    // Giữ một thứ tự để so sánh hai phiên bản không bị lệch.
    capabilities: capabilities.filter((item) => values.capabilities.includes(item)),
    sourceUrl: values.sourceUrl.trim(),
    sourceDate: values.sourceDate,
  }
}

export const requiredKeys = fieldKeys.filter(
  (k) => k === 'manufacturer' || k === 'model' || numericFields[k as NumericKey]?.required,
)

export type ProfileErrors = Partial<Record<keyof ProfileSpecs, string>>

/** Returns field → error message; takes the other models of the same manufacturer for uniqueness. */
export function validate(values: FormValues, takenModels: string[]): ProfileErrors {
  const errors: ProfileErrors = {}
  for (const key of requiredKeys) {
    if (values[key].trim() === '') errors[key] = 'Vui lòng nhập'
  }
  if (!errors.model && takenModels.some((m) => m.toLowerCase() === values.model.trim().toLowerCase())) {
    errors.model = 'Tên model đã tồn tại'
  }
  for (const f of Object.values(numericFields)) {
    if (errors[f.key] || values[f.key] === '') continue
    const n = Number(values[f.key])
    const canBeZeroOrNegative = f.key === 'minTempC' || f.key === 'maxTempC'
    if (!canBeZeroOrNegative && n <= 0) errors[f.key] = 'Giá trị phải lớn hơn 0'
  }
  if (!errors.batteriesPerDrone && !Number.isInteger(Number(values.batteriesPerDrone))) {
    errors.batteriesPerDrone = 'Số pin phải là số nguyên'
  }
  if (!errors.mtowKg && !errors.emptyWeightKg && Number(values.mtowKg) <= Number(values.emptyWeightKg)) {
    errors.mtowKg = 'MTOW phải lớn hơn khối lượng rỗng'
  }
  if (!errors.maxTempC && !errors.minTempC && Number(values.maxTempC) <= Number(values.minTempC)) {
    errors.maxTempC = 'Nhiệt độ tối đa phải lớn hơn nhiệt độ tối thiểu'
  }
  if (!values.capabilities.length) errors.capabilities = 'Chọn ít nhất 1 việc drone làm được'
  if (values.sourceUrl.trim() && !/^https?:\/\/\S+$/i.test(values.sourceUrl.trim()))
    errors.sourceUrl = 'Đường dẫn phải bắt đầu bằng http:// hoặc https://'
  if (values.sourceDate > vnDate(new Date())) errors.sourceDate = 'Ngày xem không được ở tương lai'
  return errors
}

/** Bảy nhóm thông số, dùng cho cả trang chi tiết lẫn hộp xem phiên bản cũ. */
export const specGroups: { title: string; keys: NumericKey[] }[] = [
  { title: 'Khối lượng', keys: ['emptyWeightKg', 'maxPayloadKg', 'mtowKg'] },
  { title: 'Pin', keys: ['batteryCapacityAh', 'batteryEnergyWh', 'batteriesPerDrone'] },
  { title: 'Giới hạn môi trường', keys: ['maxWindMs', 'minTempC', 'maxTempC'] },
  { title: 'Hiệu năng', keys: ['maxSpeedMs', 'maxFlightTimeMin'] },
]

export const specText = (specs: ProfileSpecs, key: NumericKey) =>
  specs[key] === null ? 'Hãng không công bố' : `${specs[key]} ${numericFields[key].unit}`
