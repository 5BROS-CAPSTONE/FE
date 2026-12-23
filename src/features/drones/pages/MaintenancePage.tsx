import { useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '@/auth/authContext'
import Button from '@/components/ui/Button'
import DataTable from '@/components/ui/DataTable'
import PageHeading from '@/components/ui/PageHeading'
import Panel from '@/components/ui/Panel'
import { MaintenanceBadge } from '@/features/fleet/components/FleetBadges'
import { fleetPaths } from '@/features/fleet/paths'
import { useFleetWork } from '@/features/fleet/useFleetWork'
import { Facts } from '@/features/requests/components/TicketParts'
import { formatDay } from '@/features/requests/dates'
import TicketNotFound from '@/features/requests/pages/TicketNotFound'

export default function MaintenancePage() {
  const { id = '', ticket: ticketId } = useParams()
  const navigate = useNavigate()
  const { can } = useAuth()
  const { fleet, getDrone } = useFleetWork()
  const drone = getDrone(id)
  const ticket = fleet.maintenance.find((item) => item.id === ticketId && item.droneId === id)
  if (!drone || !ticket)
    return (
      <TicketNotFound
        backTo={fleetPaths.drones}
        title="Không tìm thấy phiếu bảo trì"
        text="Không có phiếu bảo trì này"
      />
    )
  return (
    <>
      <PageHeading
        crumbs={[
          { label: 'Danh sách drone', to: '/drones' },
          { label: drone.name, to: `/drones/${drone.id}?muc=bao-tri` },
          { label: ticket.id },
        ]}
        title={`Phiếu bảo trì ${ticket.id}`}
        badge={<MaintenanceBadge ticket={ticket} />}
        actions={
          <>
            <Button variant="outline" icon="arrow_back" onClick={() => navigate(fleetPaths.drone(drone.id, 'bao-tri'))}>
              Quay lại
            </Button>
            {!ticket.result && can('drone:update') && (
              <Button
                icon="assignment_turned_in"
                onClick={() => navigate(fleetPaths.maintenanceResult(drone.id, ticket.id))}
              >
                Ghi kết quả
              </Button>
            )}
          </>
        }
      />
      <div className="space-y-5">
        <Panel title="Thông tin phiếu" aside={ticket.result && 'Phiếu đã đóng, không sửa được'}>
          <div className="p-5">
            <Facts
              columns={4}
              items={[
                ['Nội dung bảo trì', ticket.content],
                ['Drone', `${drone.name} · ${drone.serial}`],
                ['Ngày bắt đầu', formatDay(ticket.startDate)],
                ['Ngày kết thúc', ticket.endDate && formatDay(ticket.endDate)],
                ['Số pin lúc đóng', ticket.batteries],
                ['Người mở', ticket.openedBy],
                ['Người đóng', ticket.closedBy],
                ['Lý do chưa hoàn thành', ticket.reason],
                ['Ghi chú', ticket.note],
              ]}
            />
          </div>
        </Panel>
        <Panel title="Linh kiện thay">
          {ticket.parts.length ? (
            <DataTable
              label="Linh kiện thay"
              rows={ticket.parts}
              keyOf={(_, index) => String(index)}
              columns={[
                { label: 'Tên linh kiện', cell: (part) => part.name },
                { label: 'Mã linh kiện', cell: (part) => part.code || '—' },
                { label: 'Số lượng', cell: (part) => part.quantity },
                { label: 'Ghi chú', cell: (part) => part.note || '—' },
              ]}
            />
          ) : (
            <p className="p-5 text-body-sm text-on-surface-variant">
              {ticket.result ? 'Không thay linh kiện nào.' : 'Ghi khi đóng phiếu.'}
            </p>
          )}
        </Panel>
      </div>
    </>
  )
}
