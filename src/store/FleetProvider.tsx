import type { ReactNode } from 'react'
import { useAuth } from '@/auth/authContext'
import { demoAccounts } from '@/auth/demoAccounts'
import type { AuthSession } from '@/auth/model'
import { attachedTo, type FleetData } from '@/features/fleet/fleetRules'
import { seedFleet } from '@/mocks/data'
import { FleetContext } from '@/store/fleetContext'
import { useSampleStore } from './useSampleStore'

const sampleTechnician = demoAccounts.find((account) => account.roles.includes('TECHNICIAN'))!.fullName

/** Cùng cách chia như kho phiếu: bản demo dùng chung, tài khoản thật mỗi người một ngăn. */
const keyFor = (session: AuthSession | null) =>
  `smartdronehub-fleet-v1:${session?.mode === 'api' ? session.user.id : 'demo'}`

const complete = (saved: FleetData) =>
  [saved.profiles, saved.drones, saved.batteries, saved.maintenance].every(Array.isArray)

/** Lớp dữ liệu mẫu của đội drone và pin. Khi nối API chỉ thay file này. */
export function FleetProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth()
  return (
    <SharedFleet key={keyFor(session)} session={session}>
      {children}
    </SharedFleet>
  )
}

function SharedFleet({ session, children }: { session: AuthSession | null; children: ReactNode }) {
  const technician = session?.user.roles.includes('TECHNICIAN') ? session.user.fullName : sampleTechnician
  const store = useSampleStore(keyFor(session), () => seedFleet(new Date(), technician), complete)
  const { data } = store
  return (
    <FleetContext.Provider
      value={{
        ...data,
        ...store,
        getProfile: (id) => data.profiles.find((profile) => profile.id === id),
        getDrone: (id) => data.drones.find((drone) => drone.id === id),
        batteriesOf: (droneId) => attachedTo(data, droneId),
      }}
    >
      {children}
    </FleetContext.Provider>
  )
}
