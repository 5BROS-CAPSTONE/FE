import type { Battery, Drone, UavProfile } from '@/types'
import { batteryStatus } from './fleetRules'

const names = new Intl.Collator('vi', { numeric: true, sensitivity: 'base' })

export function compareProfiles(a: UavProfile, b: UavProfile) {
  return Number(a.status === 'retired') - Number(b.status === 'retired') || names.compare(a.model, b.model)
}

export function fleetOrder(profiles: UavProfile[]) {
  const models = new Map(profiles.map((profile) => [profile.id, profile.model]))
  const compareModels = (a: string, b: string) => names.compare(models.get(a) ?? '', models.get(b) ?? '')

  return {
    drones: (a: Drone, b: Drone) =>
      Number(a.status === 'retired') - Number(b.status === 'retired') ||
      compareModels(a.profileId, b.profileId) ||
      names.compare(a.name, b.name),
    batteries: (a: Battery, b: Battery) =>
      Number(batteryStatus(a) === 'retired') - Number(batteryStatus(b) === 'retired') ||
      compareModels(a.profileId, b.profileId) ||
      names.compare(a.code, b.code),
  }
}
