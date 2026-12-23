import { apiRequest } from '@/auth/api'
import * as demo from './adminPreview'
import { normalizeMissionType, type MissionType, type MissionTypeInput } from './adminPreview'

/** Như GET /mission-types trả về: mô tả và chế độ mặc định có thể trống với dòng tạo trước khi có API. */
type MissionTypeRecord = Omit<MissionType, 'description' | 'defaultDepartureMode'> & {
  description: string | null
  defaultDepartureMode: MissionType['defaultDepartureMode'] | null
}

/** Người đang thao tác: mode và token để gọi BE, tên để ghi nhật ký ở chế độ demo. */
export interface Caller {
  mode: string
  token?: string
  actor: string
}

const put = (caller: Caller, path: string, body: object) =>
  apiRequest<unknown>(`/mission-types/${path}`, caller.token, { method: 'PUT', body: JSON.stringify(body) })

/** Phần Admin sửa được, bỏ các trường BE không nhận. */
const details = (input: MissionTypeInput) => {
  const { name, description, requiredFields, departureModes, defaultDepartureMode, operatingParameters } =
    normalizeMissionType(input)
  return { name, description, requiredFields, departureModes, defaultDepartureMode, operatingParameters }
}

export async function listMissionTypes(mode: string, token?: string): Promise<MissionType[]> {
  if (mode !== 'api') return demo.listMissionTypes()
  const items = await apiRequest<MissionTypeRecord[]>('/mission-types', token)
  return items.map((item) => ({
    ...item,
    description: item.description ?? '',
    defaultDepartureMode: item.defaultDepartureMode ?? item.departureModes[0] ?? 'ON_SITE',
  }))
}

export async function createMissionType(caller: Caller, input: MissionTypeInput): Promise<unknown> {
  if (caller.mode !== 'api') return demo.createMissionType(caller.actor, input)
  return apiRequest<unknown>('/mission-types', caller.token, {
    method: 'POST',
    body: JSON.stringify({ code: input.code.trim(), ...details(input) }),
  })
}

export async function updateMissionType(
  caller: Caller,
  item: MissionType,
  input: MissionTypeInput,
  reason: string,
): Promise<unknown> {
  return caller.mode === 'api'
    ? put(caller, item.id, { ...details(input), reason: reason.trim(), version: item.version })
    : demo.updateMissionType(caller.actor, item.id, input, reason)
}

export async function setMissionTypeActive(caller: Caller, item: MissionType, active: boolean, reason: string) {
  return caller.mode === 'api'
    ? put(caller, `${item.id}/status`, { active, reason: reason.trim(), version: item.version })
    : demo.setMissionTypeActive(caller.actor, item.id, active, reason)
}

export async function setMissionTypeCapabilities(
  caller: Caller,
  item: MissionType,
  capabilities: string[],
  reason: string,
) {
  return caller.mode === 'api'
    ? put(caller, `${item.id}/capabilities`, { capabilities, reason: reason.trim(), version: item.version })
    : demo.setMissionTypeCapabilities(caller.actor, item.id, capabilities, reason)
}
