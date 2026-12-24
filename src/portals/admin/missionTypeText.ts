import { capabilityLabels } from '@/features/fleet/labels'
import { requiredFieldOptions, type OperatingParameter } from './adminPreview'

/** Phiếu nào cũng phải có, Admin không tắt được. */
export const alwaysRequired = ['Cánh đồng', 'Ngày mong muốn']

export const requiredFieldLabel = (key: string) =>
  requiredFieldOptions.find((option) => option.key === key)?.label ?? key

export const capabilityLabel = (code: string) => (capabilityLabels as Record<string, string>)[code] ?? code

export const parameterText = ({ label, value, unit }: OperatingParameter) =>
  `${label}: ${value.toLocaleString('vi-VN', { maximumFractionDigits: 4 })}${unit ? ` ${unit}` : ''}`

/** "Phun thuốc" thành "PHUN_THUOC", để Admin không phải tự nghĩ mã. */
export const codeFromName = (name: string) =>
  name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^[^A-Z]+|_+$/g, '')
    .slice(0, 40)
