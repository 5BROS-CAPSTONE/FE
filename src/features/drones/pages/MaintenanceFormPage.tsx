import { startMaintenance } from '@/features/fleet/fleetCommands'
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import Button from '@/components/ui/Button'
import { Field } from '@/components/ui/FormFields'
import { inputClass } from '@/components/ui/inputClass'
import Notice from '@/components/ui/Notice'
import PageHeading from '@/components/ui/PageHeading'
import Panel from '@/components/ui/Panel'
import { DroneBadge } from '@/features/fleet/components/FleetBadges'
import FlightImpact from '@/features/fleet/components/FlightImpact'
import { maintenanceErrors, maintenanceProblem } from '@/features/fleet/fleetRules'
import { plannedFlights, releaseFlights } from '@/features/fleet/flightImpact'
import { fleetPaths } from '@/features/fleet/paths'
import { useFleetWork } from '@/features/fleet/useFleetWork'
import { FactRows } from '@/features/requests/components/TicketParts'
import { vnDate } from '@/features/requests/dates'
import TicketNotFound from '@/features/requests/pages/TicketNotFound'

export default function MaintenanceFormPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const { fleet, requests, flying, getDrone, act } = useFleetWork()
  const [content, setContent] = useState('')
  const [startDate, setStartDate] = useState(() => vnDate(new Date()))
  const [error, setError] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const errors = maintenanceErrors(content, startDate, vnDate(new Date()))
  const drone = getDrone(id)
  const problem = drone && maintenanceProblem(fleet, drone, flying)
  if (!drone || problem)
    return (
      <TicketNotFound
        backTo={drone ? fleetPaths.drone(drone.id, 'bao-tri') : fleetPaths.drones}
        title={drone ? 'Chưa bắt đầu bảo trì được' : 'Không tìm thấy drone'}
        text={problem || 'Không có drone này'}
      />
    )
  return (
    <>
      <PageHeading
        crumbs={[
          { label: 'Danh sách drone', to: '/drones' },
          { label: drone.name, to: `/drones/${drone.id}` },
          { label: 'Bắt đầu bảo trì' },
        ]}
        title={`Bắt đầu bảo trì ${drone.name}`}
      />
      {error && (
        <Notice tone="error" alert>
          {error}
        </Notice>
      )}
      <form
        className="ticket-layout"
        noValidate
        onSubmit={async (event) => {
          event.preventDefault()
          setSubmitted(true)
          setError('')
          if (errors.content || errors.startDate) return
          setError(
            (await act(
              startMaintenance(drone.id, { content, startDate }),
              `Đã mở phiếu bảo trì cho ${drone.name}.`,
              (draft, actor) => releaseFlights(draft, actor, drone.id, `${drone.name} đang bảo trì.`),
              () => navigate(fleetPaths.drone(drone.id, 'bao-tri')),
            )) ?? '',
          )
        }}
      >
        <Panel title="Phiếu bảo trì">
          <div className="space-y-4 p-5">
            <Field
              label="Nội dung bảo trì"
              htmlFor="maintenance-content"
              error={submitted ? errors.content : undefined}
              required
            >
              <textarea
                id="maintenance-content"
                className={inputClass()}
                maxLength={500}
                placeholder="Ví dụ: Bảo dưỡng định kỳ 200 giờ bay, thay cánh quạt"
                value={content}
                onChange={(event) => setContent(event.target.value)}
              />
            </Field>
            <Field
              label="Ngày bắt đầu"
              htmlFor="maintenance-start"
              error={submitted ? errors.startDate : undefined}
              required
            >
              <input
                id="maintenance-start"
                type="date"
                className={inputClass()}
                max={vnDate(new Date())}
                value={startDate}
                onChange={(event) => setStartDate(event.target.value)}
              />
            </Field>
            <FlightImpact
              target={'/drones/' + drone.id}
              flights={plannedFlights(requests, [drone.id])}
              release
              showEmpty
            />
          </div>
        </Panel>
        <Panel title="Drone">
          <div className="space-y-5 p-5">
            <FactRows
              items={[
                ['Tên', drone.name],
                ['Serial', drone.serial],
                ['Trạng thái', <DroneBadge drone={drone} detailed />],
              ]}
            />
            <Notice className="">Drone sẽ chuyển Không khả dụng · Bảo trì cho tới khi bạn ghi kết quả.</Notice>
            <div className="space-y-3">
              <Button type="submit" icon="build" className="w-full">
                Bắt đầu bảo trì
              </Button>
              <Button
                variant="secondary"
                className="w-full"
                onClick={() => navigate(fleetPaths.drone(drone.id, 'bao-tri'))}
              >
                Hủy
              </Button>
            </div>
          </div>
        </Panel>
      </form>
    </>
  )
}
