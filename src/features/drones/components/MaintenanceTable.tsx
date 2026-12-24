import { Link, useNavigate } from 'react-router-dom'
import Button from '@/components/ui/Button'
import DataTable, { type Column } from '@/components/ui/DataTable'
import { MaintenanceBadge } from '@/features/fleet/components/FleetBadges'
import { fleetPaths } from '@/features/fleet/paths'
import { formatDay } from '@/features/requests/dates'
import type { MaintenanceTicket } from '@/types'

interface MaintenanceTableProps {
  tickets: MaintenanceTicket[]
  editable: boolean
  /** Danh sách cả đội thì thêm cột Drone. */
  droneName?: (id: string) => string
  resetKey?: string
}

export default function MaintenanceTable({ tickets, editable, droneName, resetKey }: MaintenanceTableProps) {
  const navigate = useNavigate()
  const droneColumn: Column<MaintenanceTicket>[] = droneName
    ? [
        {
          label: 'Drone',
          cell: ({ droneId }) => <Link to={fleetPaths.drone(droneId, 'bao-tri')}>{droneName(droneId)}</Link>,
        },
      ]
    : []
  return (
    <DataTable
      label="Danh sách phiếu bảo trì"
      unit="phiếu"
      resetKey={resetKey}
      rows={tickets}
      keyOf={(ticket) => ticket.id}
      columns={[
        { label: 'Trạng thái', cell: (ticket) => <MaintenanceBadge ticket={ticket} /> },
        {
          label: 'Nội dung bảo trì',
          cell: (ticket) => (
            <>
              <Link to={fleetPaths.maintenance(ticket.droneId, ticket.id)}>{ticket.content}</Link>
              <small>{ticket.id}</small>
            </>
          ),
        },
        ...droneColumn,
        {
          label: 'Ngày bắt đầu – kết thúc',
          cell: ({ startDate, endDate }) => `${formatDay(startDate)} – ${endDate ? formatDay(endDate) : '…'}`,
        },
        {
          label: 'Kỹ thuật viên (mở / đóng)',
          cell: ({ openedBy, closedBy }) => `${openedBy} / ${closedBy || '—'}`,
        },
        {
          label: 'Thao tác',
          cell: (ticket) => (
            <span className="flex flex-wrap gap-2">
              {!ticket.result && editable && (
                <Button onClick={() => navigate(fleetPaths.maintenanceResult(ticket.droneId, ticket.id))}>
                  Ghi kết quả
                </Button>
              )}
              <Button
                variant="outline"
                aria-label={`Xem phiếu ${ticket.id}`}
                onClick={() => navigate(fleetPaths.maintenance(ticket.droneId, ticket.id))}
              >
                Xem phiếu
              </Button>
            </span>
          ),
        },
      ]}
    />
  )
}
