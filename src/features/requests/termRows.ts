import { formatDay } from './dates'
import { shiftLabels } from './labels'
import { extraLabels, missionTypeName } from './missionTypes'
import type { FieldRecord, MissionTerms } from './types'

/** Các dòng nội dung của phiếu nhiệm vụ, bỏ dòng không thuộc loại nhiệm vụ. */
export function termRows(terms: MissionTerms, fields: FieldRecord[]): [string, string][] {
  const field = fields.find((item) => item.id === terms.fieldId)
  return [
    ['Loại nhiệm vụ', missionTypeName(terms)],
    ['Cánh đồng', field ? `${field.name} · ${Number(terms.areaHa || field.areaHa).toFixed(1)} ha` : ''],
    ['Ngày mong muốn', terms.date ? formatDay(terms.date) : ''],
    ['Khung giờ', terms.shift ? shiftLabels[terms.shift] : ''],
    ...((terms.type === 'SURVEY' ? [] : [['Cây trồng', terms.crop]]) as [string, string][]),
    ['Mục đích', terms.purpose],
    ...((terms.type === 'SPRAY'
      ? [['Lượng dung dịch', terms.sprayVolumeL && `${terms.sprayVolumeL} lít`]]
      : terms.type === 'FERTILIZE'
        ? [['Khối lượng phân', terms.fertilizerMassKg && `${terms.fertilizerMassKg} kg`]]
        : terms.type === 'SURVEY'
          ? [['Kết quả mong muốn', terms.output]]
          : []) as [string, string][]),
    ...(terms.extraKeys ?? []).map((key): [string, string] => [extraLabels[key], terms.extras?.[key] ?? '']),
    ['Nội dung yêu cầu', terms.summary],
  ]
}
