import { vnDate } from '@/features/requests/dates'
import { apiRequest } from '@/auth/api'
import type { Drone, ProfileSpecs } from '@/types'
import * as rules from './fleetRules'
import { profileBody, type FleetSnapshot } from './fleetApi'

interface Client {
  token: string
  data: FleetSnapshot
}
export interface FleetCommand<T> {
  demo: (draft: rules.FleetData, actor: rules.FleetActor) => T
  send: (client: Client) => Promise<T>
}

function command<Args extends unknown[], T>(
  demo: (draft: rules.FleetData, actor: rules.FleetActor, ...args: Args) => T,
  send: (client: Client, ...args: Args) => Promise<T>,
) {
  return (...args: Args): FleetCommand<T> => ({
    demo: (draft, actor) => demo(draft, actor, ...args),
    send: (client) => send(client, ...args),
  })
}
const write = <T = unknown>(client: Client, url: string, body: unknown, method = 'POST') =>
  apiRequest<T>(url, client.token, { method, body: body === undefined ? undefined : JSON.stringify(body) })
function required<T>(value: T | undefined) {
  if (value === undefined) throw new Error('Dữ liệu đã thay đổi. Hãy tải lại trang.')
  return value
}
const cell = (c: Client, code: string) => required(c.data.batteryRecords.get(code))
const device = (c: Client, id: string) => required(c.data.droneRecords.get(id))
function numberOf(value: string) {
  const parsed = Number(value.replace(',', '.'))
  if (!value.trim() || !Number.isFinite(parsed)) throw new Error('Vui lòng nhập số hợp lệ.')
  return parsed
}
const pinInput = (input: rules.BatteryInput) => ({
  serial: input.code.trim().toUpperCase(),
  nominalCapacityAh: numberOf(input.capacityAh),
  uavProfileId: input.profileId,
})
const droneBody = (form: Omit<rules.DroneInput, 'serial'>, serial: string, version?: number) => ({
  name: form.name.trim(),
  serial: serial.trim(),
  uavProfileId: form.profileId,
  version,
})
function transition(client: Client, id: string, path: string, reason?: string) {
  return write(client, '/drones/' + id + '/' + path, { version: device(client, id).version, reason })
}

export const createProfile = command(
  rules.createProfile,
  async (c, input: ProfileSpecs) => (await write<{ id: string }>(c, '/uav-profiles', profileBody(input))).id,
)
export const updateProfile = command(rules.updateProfile, async (c, id, input, reason) => {
  const previous = required(c.data.profileRecords.get(id))
  return (await write<{ versionNo: number }>(c, '/uav-profiles/' + id, profileBody(input, previous, reason), 'PUT'))
    .versionNo
})
export const retireProfile = command(rules.retireProfile, async (c, id) => {
  await write(c, '/uav-profiles/' + id + '/retire', { version: required(c.data.profileRecords.get(id)).version })
})
export const createDrone = command(
  rules.createDrone,
  async (c, input) => (await write<{ id: string }>(c, '/drones', droneBody(input, input.serial))).id,
)
export const updateDrone = command(rules.updateDrone, async (c, id, input) => {
  const row = device(c, id)
  await write(c, '/drones/' + id, droneBody(input, row.serial, row.version), 'PUT')
})
export const markUnavailable = command(rules.markUnavailable, async (c, id, reason) => {
  await transition(c, id, 'unavailable', reason.trim())
})
export const reopenDrone = command(rules.reopenDrone, async (c, id) => {
  await transition(c, id, 'available')
})
export const retireDrone = command(rules.retireDrone, async (c, id) => {
  await transition(c, id, 'retire')
})

export const addBattery = command(
  rules.addBattery,
  async (c, input) =>
    (
      await write<{ serial: string }>(c, '/batteries', {
        ...pinInput(input),
        initialSohPercent: numberOf(input.soh),
        measuredOn: input.sohDate,
      })
    ).serial,
)
export const updateBattery = command(rules.updateBattery, async (c, code, input) => {
  const b = cell(c, code)
  await write(c, '/batteries/' + b.id, { ...pinInput(input), version: b.version }, 'PUT')
  return !!b.droneId && b.nominalCapacityAh !== numberOf(input.capacityAh)
})
export const retireBattery = command(rules.retireBattery, async (c, code) => {
  const b = cell(c, code)
  await write(c, '/batteries/' + b.id + '/retire', { version: b.version })
})
export const attachBattery = command(rules.attachBattery, async (c, id, code, slot) => {
  await write(c, '/drones/' + id + '/batteries', { assignments: [{ batteryId: cell(c, code).id, slot }] })
})
export const replaceBattery = command(rules.replaceBattery, async (c, id, oldCode, newCode, reason) => {
  await write(
    c,
    '/drones/' + id + '/batteries/' + cell(c, oldCode).id,
    { batteryId: cell(c, newCode).id, reason },
    'PUT',
  )
})
export const detachBattery = command(rules.detachBattery, async (c, id, code, reason) => {
  await write(
    c,
    '/drones/' + id + '/batteries/' + cell(c, code).id + '?' + new URLSearchParams({ reason }),
    undefined,
    'DELETE',
  )
})
export function recordSoh(
  rows: rules.SohRow[],
  source: 'MANUAL' | 'IMPORT' | 'INIT',
  file?: File,
): FleetCommand<string[]> {
  return {
    demo: (data, actor) => rules.recordSoh(data, actor, rows, source),
    async send(c) {
      if (source === 'IMPORT') {
        if (!file) throw new Error('Vui lòng chọn tệp SoH.')
        const body = new FormData()
        body.append('file', file)
        await apiRequest('/batteries/soh/import', c.token, { method: 'POST', body })
      } else {
        const row = required(rows[0])
        const issue = rules.sohProblem(row.value, row.date, vnDate(new Date()))
        if (issue) throw new Error(issue)
        await write(c, '/batteries/' + cell(c, row.serial).id + '/soh', { percent: row.value, measuredOn: row.date })
      }
      return []
    },
  }
}

export const startMaintenance = command(
  rules.startMaintenance,
  async (c, id, input) =>
    (
      await write<{ id: string }>(c, '/drones/' + id + '/maintenance', {
        description: input.content,
        startedOn: input.startDate,
      })
    ).id,
)
export const finishMaintenance = command(rules.finishMaintenance, async (c, id, form): Promise<Drone['status']> => {
  const ticket = required(c.data.maintenance.find((t) => t.id === id))
  if (!form.result) throw new Error('Chọn kết quả bảo trì.')
  const outcome = await write<{ installedBatteryCountAtClose: number; requiredBatteryCountAtClose: number }>(
    c,
    '/drones/' + ticket.droneId + '/maintenance/' + id + '/close',
    {
      result: form.result === 'DONE' ? 'COMPLETED' : 'INCOMPLETE',
      endedOn: form.endDate,
      notes: form.note,
      closeReason: form.result === 'NOT_DONE' ? form.reason : null,
      parts: form.parts.map((part) => ({
        name: part.name,
        partNumber: part.code,
        quantity: Number(part.quantity),
        notes: part.note,
      })),
    },
  )
  return form.result === 'DONE' && outcome.installedBatteryCountAtClose >= outcome.requiredBatteryCountAtClose
    ? 'available'
    : 'unavailable'
})
