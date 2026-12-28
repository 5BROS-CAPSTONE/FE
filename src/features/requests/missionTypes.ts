import { missionTypeLabels } from './labels'
import type { AvailableMissionType } from './ticketApi'
import type { ExtraKey, MissionTerms, MissionType, MissionTypeOption } from './types'

/** Tên các ô bắt buộc thêm, cùng tên với màn Loại nhiệm vụ của Admin. */
export const extraLabels: Record<ExtraKey, string> = {
  cropType: 'Cây trồng',
  cropStage: 'Giai đoạn sinh trưởng',
  material: 'Vật tư sử dụng',
  purpose: 'Mục đích',
  expectedOutput: 'Kết quả mong muốn',
  sprayVolumeL: 'Lượng dung dịch (lít)',
  waterVolumeL: 'Lượng nước (lít)',
  fertilizerMassKg: 'Khối lượng phân (kg)',
}
export const amountKeys: ExtraKey[] = ['sprayVolumeL', 'waterVolumeL', 'fertilizerMassKg']

/** Các ô form đã có sẵn theo từng nhóm nhiệm vụ. */
const shownKeys: Record<MissionType, string[]> = {
  SPRAY: ['cropType', 'purpose', 'sprayVolumeL'],
  IRRIGATE: ['cropType', 'purpose', 'waterVolumeL'],
  SURVEY: ['purpose', 'expectedOutput'],
}

function kindOf({ code, requiredFields }: Pick<AvailableMissionType, 'code' | 'requiredFields'>): MissionType {
  if (/IRRIG|TUOI/i.test(code) || requiredFields.includes('waterVolumeL')) return 'IRRIGATE'
  if (/SPRAY|PHUN/i.test(code) || requiredFields.includes('sprayVolumeL')) return 'SPRAY'
  return 'SURVEY'
}

export function missionTypeOption(type: AvailableMissionType): MissionTypeOption {
  const kind = kindOf(type)
  return {
    id: type.id,
    name: type.name,
    description: type.description ?? '',
    kind,
    extraKeys: (Object.keys(extraLabels) as ExtraKey[]).filter(
      (key) => type.requiredFields.includes(key) && !shownKeys[kind].includes(key),
    ),
  }
}

export const missionTypeName = (terms: Pick<MissionTerms, 'type' | 'typeName'>) =>
  terms.typeName ?? (terms.type ? missionTypeLabels[terms.type] : '')
