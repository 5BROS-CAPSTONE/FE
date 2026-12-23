import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Button from '@/components/ui/Button'
import EmptyState from '@/components/ui/EmptyState'
import { Field, Select } from '@/components/ui/FormFields'
import PageHeading from '@/components/ui/PageHeading'
import { MaintenanceBadge } from '@/features/fleet/components/FleetBadges'
import { FleetRow, FleetRows } from '@/features/fleet/components/FleetRow'
import ListFilters from '@/features/fleet/components/ListFilters'
import { maintenanceProblem } from '@/features/fleet/fleetRules'
import { maintenanceState } from '@/features/fleet/labels'
import { fleetPaths } from '@/features/fleet/paths'
import { useFleetWork } from '@/features/fleet/useFleetWork'
import { useListParams } from '@/features/fleet/useListParams'
import ActionDialog from '@/features/manager/components/ActionDialog'
import { formatDay } from '@/features/requests/dates'
import type { MaintenanceResult } from '@/types'

const states: { value: string; result: MaintenanceResult | null }[] = [
  { value: 'dang-bao-tri', result: null },
  { value: 'hoan-thanh', result: 'DONE' },
  { value: 'chua-hoan-thanh', result: 'NOT_DONE' },
]

/** Phiếu bảo trì của cả đội drone, phiếu đang mở đứng đầu. */
export default function MaintenanceListPage() {
  const navigate = useNavigate()
  const { fleet, getDrone } = useFleetWork()
  const { get, set, clear } = useListParams()
  const [starting, setStarting] = useState(false)
  const [state, droneId, search] = [get('tinhTrang'), get('drone'), get('tim')]
  const keyword = search.trim().toLocaleLowerCase('vi')
  const nameOf = (id: string) => getDrone(id)?.name ?? id
  const matching = fleet.maintenance
    .filter(
      (ticket) =>
        (!droneId || ticket.droneId === droneId) &&
        `${ticket.id} ${ticket.content} ${nameOf(ticket.droneId)}`.toLocaleLowerCase('vi').includes(keyword),
    )
    .toSorted((a, b) => Number(!!a.result) - Number(!!b.result) || b.startDate.localeCompare(a.startDate))
  const chosen = states.find((item) => item.value === state)
  const rows = matching.filter((ticket) => !chosen || ticket.result === chosen.result)
  return (
    <>
      <PageHeading
        title="Bảo trì"
        subtitle="Phiếu bảo trì của cả đội. Drone đang bảo trì thì không xếp lịch bay được."
        actions={
          <Button icon="build" onClick={() => setStarting(true)}>
            Bắt đầu bảo trì
          </Button>
        }
      />
      <ListFilters
        label="Lọc theo tình trạng"
        chips={[
          { value: '', label: 'Tất cả', count: matching.length },
          ...states.map(({ value, result }) => ({
            value,
            label: maintenanceState({ result }).label,
            count: matching.filter((ticket) => ticket.result === result).length,
          })),
        ]}
        value={state}
        onChip={(value) => set('tinhTrang', value)}
        search={search}
        placeholder="Tìm theo nội dung, mã phiếu hoặc drone"
        onSearch={(value) => set('tim', value)}
      >
        <div className="sm:w-52">
          <Select
            id="maintenance-drone"
            label="Drone"
            value={droneId}
            placeholder="Mọi drone"
            options={fleet.drones.map(({ id, name }) => ({ value: id, label: name }))}
            onChange={(value) => set('drone', value)}
          />
        </div>
      </ListFilters>
      {rows.length ? (
        <FleetRows head={['Nội dung', 'Thời gian', 'Drone', 'Tình trạng']}>
          {rows.map((ticket) => {
            const time = `${formatDay(ticket.startDate)}${ticket.endDate ? ` đến ${formatDay(ticket.endDate)}` : ''}`
            return (
              <FleetRow
                key={ticket.id}
                to={fleetPaths.maintenance(ticket.droneId, ticket.id)}
                icon="build"
                title={ticket.content}
                detail={`${ticket.id} · ${ticket.closedBy || ticket.openedBy}`}
                brief={`${nameOf(ticket.droneId)} · ${time}`}
                field={time}
                fact={nameOf(ticket.droneId)}
                status={<MaintenanceBadge ticket={ticket} />}
                menu={
                  ticket.result
                    ? undefined
                    : [
                        {
                          label: 'Ghi kết quả',
                          onClick: () => navigate(fleetPaths.maintenanceResult(ticket.droneId, ticket.id)),
                        },
                        { label: 'Xem drone', onClick: () => navigate(fleetPaths.drone(ticket.droneId, 'bao-tri')) },
                      ]
                }
              />
            )
          })}
        </FleetRows>
      ) : (
        <EmptyState icon="search_off" title="Không có phiếu bảo trì nào khớp">
          <Button variant="outline" className="mt-2" onClick={clear}>
            Xem tất cả phiếu
          </Button>
        </EmptyState>
      )}
      {starting && <PickDroneDialog onClose={() => setStarting(false)} />}
    </>
  )
}

function PickDroneDialog({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate()
  const { fleet, flying } = useFleetWork()
  const [droneId, setDroneId] = useState('')
  const free = fleet.drones.filter((drone) => !maintenanceProblem(fleet, drone, flying))
  return (
    <ActionDialog
      title="Bảo trì drone nào?"
      description="Drone đang bay, đang bảo trì hoặc đã ngưng sử dụng không có trong danh sách."
      confirm="Tiếp tục"
      onClose={onClose}
      onConfirm={() => {
        if (!droneId) return 'Vui lòng chọn drone'
        navigate(fleetPaths.newMaintenance(droneId))
        return null
      }}
    >
      <Field label="Drone" htmlFor="maintenance-pick" required>
        <Select
          id="maintenance-pick"
          value={droneId}
          placeholder="Chọn drone"
          options={free.map(({ id, name, serial }) => ({ value: id, label: `${name} · ${serial}` }))}
          onChange={setDroneId}
        />
      </Field>
    </ActionDialog>
  )
}
