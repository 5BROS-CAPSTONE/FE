import { formatDay, vnDate } from '@/features/requests/dates'
import { capabilities, capabilityLabels } from '@/features/fleet/labels'
import type { Capability, ProfileSpecs } from '@/types'

type TextKey = 'manufacturer' | 'model' | 'sourceUrl' | 'sourceDate'
export type NumericKey = Exclude<keyof ProfileSpecs, TextKey | 'capabilities'>

export interface NumericField {
  key: NumericKey
  label: string
  unit: string
  required: boolean
  step?: string
  /** Số ví dụ hiện mờ trong ô trống, chỉ để người nhập biết dạng số. */
  sample: string
}

export const numericFields: Record<NumericKey, NumericField> = {
  emptyWeightKg: { key: 'emptyWeightKg', sample: '26.0', label: 'Khối lượng rỗng', unit: 'kg', required: true },
  maxPayloadKg: { key: 'maxPayloadKg', sample: '20.0', label: 'Tải trọng tối đa', unit: 'kg', required: true },
  mtowKg: { key: 'mtowKg', sample: '52.0', label: 'Khối lượng cất cánh tối đa – MTOW', unit: 'kg', required: true },
  batteryCapacityAh: {
    key: 'batteryCapacityAh',
    sample: '13.0',
    label: 'Dung lượng pin',
    unit: 'Ah',
    required: true,
  },
  batteryEnergyWh: {
    key: 'batteryEnergyWh',
    sample: '679',
    label: 'Năng lượng pin',
    unit: 'Wh',
    required: false,
    step: '1',
  },
  batteriesPerDrone: {
    key: 'batteriesPerDrone',
    sample: '1',
    label: 'Số pin trên một drone',
    unit: 'cái',
    required: true,
    step: '1',
  },
  maxWindMs: { key: 'maxWindMs', sample: '6.0', label: 'Sức chịu gió tối đa', unit: 'm/s', required: true },
  minTempC: { key: 'minTempC', sample: '0', label: 'Nhiệt độ tối thiểu', unit: '°C', required: true, step: '1' },
  maxTempC: { key: 'maxTempC', sample: '45', label: 'Nhiệt độ tối đa', unit: '°C', required: true, step: '1' },
  maxSpeedMs: { key: 'maxSpeedMs', sample: '10.0', label: 'Tốc độ bay tối đa', unit: 'm/s', required: true },
  maxFlightTimeMin: {
    key: 'maxFlightTimeMin',
    sample: '14.5',
    label: 'Thời gian bay tối đa',
    unit: 'phút',
    required: true,
    step: '0.5',
  },
}

export type FieldKey = NumericKey | TextKey
export type FormValues = Record<FieldKey, string> & { capabilities: Capability[] }

export const emptyForm: FormValues = {
  manufacturer: '',
  model: '',
  emptyWeightKg: '',
  maxPayloadKg: '',
  mtowKg: '',
  batteryCapacityAh: '',
  batteryEnergyWh: '',
  batteriesPerDrone: '',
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
  if (!errors.mtowKg && !errors.maxPayloadKg && Number(values.mtowKg) < Number(values.maxPayloadKg)) {
    errors.mtowKg = 'MTOW phải lớn hơn hoặc bằng tải trọng tối đa'
  }
  if (!errors.maxTempC && !errors.minTempC && Number(values.maxTempC) <= Number(values.minTempC)) {
    errors.maxTempC = 'Nhiệt độ tối đa phải lớn hơn nhiệt độ tối thiểu'
  }
  if (!values.capabilities.length) errors.capabilities = 'Chọn ít nhất 1 năng lực'
  if (values.sourceUrl.trim() && !/^https?:\/\/\S+$/i.test(values.sourceUrl.trim()))
    errors.sourceUrl = 'Đường dẫn phải bắt đầu bằng http:// hoặc https://'
  if (values.sourceDate > vnDate(new Date())) errors.sourceDate = 'Ngày truy cập không được ở tương lai'
  return errors
}

/** Bốn nhóm thông số dạng số, dùng cho cả trang chi tiết lẫn hộp xem phiên bản cũ. */
export const specGroups: { title: string; icon: string; hint: string; keys: NumericKey[] }[] = [
  {
    title: 'Khối lượng',
    icon: 'scale',
    hint: 'Khối lượng rỗng, tải trọng và ngưỡng an toàn MTOW',
    keys: ['emptyWeightKg', 'maxPayloadKg', 'mtowKg'],
  },
  {
    title: 'Pin',
    icon: 'battery_charging_full',
    hint: 'Dung lượng, năng lượng và số pin lắp trên drone',
    keys: ['batteryCapacityAh', 'batteryEnergyWh', 'batteriesPerDrone'],
  },
  {
    title: 'Giới hạn môi trường',
    icon: 'air',
    hint: 'Điều kiện thời tiết còn cho phép cất cánh an toàn',
    keys: ['maxWindMs', 'minTempC', 'maxTempC'],
  },
  {
    title: 'Hiệu năng',
    icon: 'speed',
    hint: 'Tốc độ và thời gian bay theo công bố của hãng',
    keys: ['maxSpeedMs', 'maxFlightTimeMin'],
  },
]

export const specText = (specs: ProfileSpecs, key: NumericKey) =>
  specs[key] === null ? 'Hãng không công bố' : `${specs[key]} ${numericFields[key].unit}`

/** Những mục khác nhau giữa hai phiên bản, theo đúng thứ tự trên form. */
export function specChanges(before: ProfileSpecs, after: ProfileSpecs) {
  const abilities = (specs: ProfileSpecs) => specs.capabilities.map((item) => capabilityLabels[item]).join(', ')
  const rows: [label: string, textOf: (specs: ProfileSpecs) => string][] = [
    ...Object.values(numericFields).map(({ key, label }): [string, (specs: ProfileSpecs) => string] => [
      label,
      (specs) => specText(specs, key),
    ]),
    ['Năng lực', abilities],
    ['Link nguồn thông số', (specs) => specs.sourceUrl],
    ['Ngày truy cập nguồn', (specs) => (specs.sourceDate ? formatDay(specs.sourceDate) : '')],
  ]
  return rows
    .map(([label, textOf]) => ({ label, from: textOf(before) || 'trống', to: textOf(after) || 'trống' }))
    .filter(({ from, to }) => from !== to)
}
