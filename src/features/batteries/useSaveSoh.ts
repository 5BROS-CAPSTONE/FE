import { recordSoh } from '@/features/fleet/fleetCommands'
import type { SohRow } from '@/features/fleet/fleetRules'
import { plannedFlights, reviewFlights } from '@/features/fleet/flightImpact'
import { useFleetWork } from '@/features/fleet/useFleetWork'
import type { SohSource } from '@/types'

/** Lưu bản đo rồi báo các chuyến bay có SoH hiện hành thay đổi. */
export function useSaveSoh(onSaved: (message: string) => void) {
  const { requests, getDrone, act, remote } = useFleetWork()
  return (rows: SohRow[], source: SohSource, done: string, original?: File) => {
    onSaved('')
    return act(
      recordSoh(rows, source, original),
      'Đã lưu SoH.',
      (draft, actor, droneIds) => {
        for (const id of droneIds)
          reviewFlights(draft, actor, [id], `SoH pin của ${getDrone(id)?.name ?? id} vừa thay đổi.`)
      },
      (droneIds) => {
        const flights = remote ? 0 : plannedFlights(requests, droneIds).length
        onSaved(flights ? `${done} SoH thay đổi nên ${flights} chuyến bay cần Manager xem lại.` : done)
      },
    )
  }
}
