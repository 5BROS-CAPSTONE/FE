import { useState } from 'react'
import { Link } from 'react-router-dom'
import Button from '@/components/ui/Button'
import DataTable from '@/components/ui/DataTable'
import Panel from '@/components/ui/Panel'
import { ConfirmDialog } from '@/features/requests/components/TicketParts'
import { formatMoment } from '@/features/requests/dates'
import { useRequests } from '@/features/requests/requestsContext'
import { problemOf } from '@/features/requests/ticketRules'
import { staffPaths } from '../paths'
import { canReceiveDrone, pendingIntakes, receiveDrone, type ScheduledLog } from '../planning'
import { useDroneResources } from '../useDroneResources'

/** Drone đã hạ ở trạm nhưng chưa ai xác nhận nên chưa dùng tiếp được. Không có thì không hiện. */
export default function IntakePanel() {
  const { data, userName, run } = useRequests()
  const drones = useDroneResources()
  const [picked, setPicked] = useState<ScheduledLog | null>(null)
  const rows = pendingIntakes(data)
  const nameOf = (id: string) => drones.find((drone) => drone.id === id)?.name ?? id
  return (
    <>
      {rows.length > 0 && (
        <Panel title="Drone chờ tiếp nhận tại trạm" aside={`${rows.length} drone`}>
          <DataTable
            label="Drone chờ tiếp nhận tại trạm"
            rows={rows}
            keyOf={({ ticket, log }) => `${ticket.code}-${log.number}`}
            columns={[
              {
                label: 'Drone',
                cell: ({ ticket, log }) => (
                  <>
                    <Link to={staffPaths.log(ticket.code, log.number)}>{nameOf(log.droneId)}</Link>
                    <small>
                      {ticket.code} · Chuyến {log.number}
                    </small>
                  </>
                ),
              },
              { label: 'Vị trí thực tế', cell: ({ log }) => log.landed!.place },
              { label: 'Tình trạng', cell: () => 'Chưa xác nhận, chưa dùng được' },
              { label: 'Hạ cánh lúc', cell: ({ log }) => formatMoment(log.landed!.at) },
              {
                label: 'Thao tác',
                cell: (row) =>
                  canReceiveDrone(row.ticket, row.log, userName) ? (
                    <Button variant="outline" onClick={() => setPicked(row)}>
                      Tiếp nhận
                    </Button>
                  ) : (
                    `Chờ ${row.ticket.manager}`
                  ),
              },
            ]}
          />
        </Panel>
      )}
      {picked && (
        <ConfirmDialog
          title={`Tiếp nhận ${nameOf(picked.log.droneId)}?`}
          description={`Bạn xác nhận drone đã có mặt tại ${picked.log.landed!.place} và sẵn sàng cho chuyến sau.`}
          confirm="Đã tiếp nhận và sẵn sàng"
          onClose={() => setPicked(null)}
          onConfirm={() =>
            problemOf(
              run(
                (draft, actor) => receiveDrone(draft, actor, picked.ticket.code, picked.log.number),
                'Đã tiếp nhận drone.',
              ),
            )
          }
        />
      )}
    </>
  )
}
