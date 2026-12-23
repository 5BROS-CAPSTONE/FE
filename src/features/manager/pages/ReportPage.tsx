import { useState } from 'react'
import Button from '@/components/ui/Button'
import EmptyState from '@/components/ui/EmptyState'
import { Select } from '@/components/ui/FormFields'
import MetricCard from '@/components/ui/MetricCard'
import PageHeading from '@/components/ui/PageHeading'
import Panel from '@/components/ui/Panel'
import TicketRow from '@/features/requests/components/TicketRow'
import { formatDay, vnDate } from '@/features/requests/dates'
import { missionTypeLabels, ticketStatusLabels, ticketStatuses } from '@/features/requests/labels'
import { useRequests } from '@/features/requests/requestsContext'
import type { MissionType } from '@/features/requests/types'
import { operators } from '@/mocks/staff'
import { BarChart, ColumnChart } from '../components/Charts'
import {
  countByStatus,
  hasIncident,
  missionSummary,
  percent,
  reportMissions,
  weeklyMissions,
  type MissionFilter,
} from '../reports'
import { staffItems } from '../staffItems'
import { useDroneResources } from '../useDroneResources'

const periods = [
  { value: '0', label: 'Mọi thời gian' },
  { value: '30', label: '30 ngày gần nhất' },
  { value: '7', label: '7 ngày gần nhất' },
]
const typeOptions = Object.entries(missionTypeLabels).map(([value, label]) => ({ value, label }))
const incidentKey = 'incident'
const decimal = (value: number) => value.toLocaleString('vi-VN', { maximumFractionDigits: 1 })

export default function ReportPage() {
  const { data, userName } = useRequests()
  const [filter, setFilter] = useState<MissionFilter>({
    type: '',
    customerId: '',
    fieldId: '',
    operator: '',
    droneId: '',
    days: 0,
  })
  const drones = useDroneResources()
  const [picked, setPicked] = useState('')
  const now = new Date()
  const change = (patch: Partial<MissionFilter>) => {
    setFilter((current) => ({ ...current, ...patch }))
    setPicked('')
  }
  const tickets = reportMissions(data, filter, now)
  const summary = missionSummary(data, tickets)
  const byStatus = countByStatus(tickets, ticketStatuses).filter((item) => item.count)
  const weeks = weeklyMissions(tickets, now)
  const week = weeks.find((item) => item.from === picked)
  const shown = tickets.filter((ticket) => {
    if (picked === incidentKey) return hasIncident(ticket)
    if (!week) return ticket.status === picked
    const day = ticket.submittedAt ? vnDate(new Date(ticket.submittedAt)) : ''
    return day >= week.from && day <= week.to
  })
  const rows = staffItems(data, userName, 'mission').filter((item) => shown.some((ticket) => ticket.code === item.code))
  const pick = (key: string) => setPicked((current) => (current === key ? '' : key))
  const fields = data.fields.filter((field) => !filter.customerId || field.customerId === filter.customerId)
  return (
    <>
      <PageHeading title="Báo cáo vận hành" subtitle="Tính từ các phiếu nhiệm vụ và chuyến bay mẫu đang có." />
      <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3" role="group" aria-label="Bộ lọc báo cáo">
        <Select
          id="report-period"
          value={String(filter.days)}
          options={periods}
          onChange={(days) => change({ days: Number(days) })}
        />
        <Select
          id="report-type"
          value={filter.type}
          placeholder="Mọi loại nhiệm vụ"
          options={typeOptions}
          onChange={(type) => change({ type: type as MissionType | '' })}
        />
        <Select
          id="report-customer"
          value={filter.customerId}
          placeholder="Mọi khách hàng"
          options={data.customers.map(({ id, name }) => ({ value: id, label: name }))}
          onChange={(customerId) => change({ customerId, fieldId: '' })}
        />
        <Select
          id="report-field"
          value={filter.fieldId}
          placeholder="Mọi cánh đồng"
          options={fields.map(({ id, name }) => ({ value: id, label: name }))}
          onChange={(fieldId) => change({ fieldId })}
        />
        <Select
          id="report-operator"
          value={filter.operator}
          placeholder="Mọi Operator"
          options={operators.map((name) => ({ value: name, label: name }))}
          onChange={(operator) => change({ operator })}
        />
        <Select
          id="report-drone"
          value={filter.droneId}
          placeholder="Mọi drone"
          options={drones.map(({ id, name }) => ({ value: id, label: name }))}
          onChange={(droneId) => change({ droneId })}
        />
      </div>
      {tickets.length ? (
        <>
          <section className="home-metrics" aria-label="Chỉ số vận hành">
            <MetricCard label="Phiếu nhiệm vụ" value={summary.total} note={`${summary.cancelled} phiếu đã hủy`} />
            <MetricCard
              label="Chuyến bay hoàn thành"
              value={percent(summary.completedFlights, summary.flights)}
              note={`${summary.completedFlights}/${summary.flights} chuyến, ${summary.abortedFlights} dừng giữa chừng`}
            />
            <MetricCard
              label="Diện tích đã bay"
              value={`${decimal(summary.area)} ha`}
              note={`${summary.incidents} phiếu có sự cố`}
            />
            <MetricCard
              label="Từ lúc gửi tới lúc bay"
              value={summary.waitDays === null ? '—' : `${decimal(summary.waitDays)} ngày`}
              note="Trung bình"
            />
          </section>
          <div className="grid gap-5 lg:grid-cols-2">
            <Panel title="Phiếu theo trạng thái" className="h-full">
              <div className="p-4">
                <BarChart
                  label="Số phiếu theo trạng thái"
                  items={byStatus.map(({ status, count }) => ({
                    key: status,
                    label: ticketStatusLabels[status],
                    value: count,
                  }))}
                  selected={picked}
                  onSelect={pick}
                />
              </div>
            </Panel>
            <Panel title="Phiếu gửi theo tuần" className="flex h-full flex-col">
              <div className="flex flex-1 p-4">
                <ColumnChart
                  label="Số phiếu gửi trong từng tuần, ghi theo ngày đầu tuần"
                  items={weeks.map(({ from, count }) => ({
                    key: from,
                    label: formatDay(from).slice(0, 5),
                    value: count,
                  }))}
                  selected={picked}
                  onSelect={pick}
                />
              </div>
            </Panel>
          </div>
          <div className="mb-5 mt-3 flex flex-wrap items-center justify-between gap-3">
            <p className="text-body-sm text-on-surface-variant">
              Bấm vào một thanh hoặc một cột để xem danh sách phiếu.
            </p>
            {summary.incidents > 0 && (
              <Button
                variant="outline"
                icon="warning"
                aria-pressed={picked === incidentKey}
                onClick={() => pick(incidentKey)}
              >
                Phiếu có sự cố
              </Button>
            )}
          </div>
          {picked && (
            <Panel
              title={
                picked === incidentKey
                  ? 'Phiếu có sự cố'
                  : week
                    ? `Phiếu gửi từ ${formatDay(week.from)} đến ${formatDay(week.to)}`
                    : `Phiếu ${byStatus
                        .filter(({ status }) => status === picked)
                        .map(({ status }) => ticketStatusLabels[status].toLocaleLowerCase('vi'))
                        .join('')}`
              }
              aside={`${rows.length} phiếu`}
            >
              {rows.length ? (
                <div className="ticket-rows ticket-rows--staff">
                  {rows.map((item) => (
                    <TicketRow key={item.code} item={item} columns={[item.customer, item.holder]} />
                  ))}
                </div>
              ) : (
                <EmptyState icon="description" title="Tuần này không có phiếu nào" />
              )}
            </Panel>
          )}
        </>
      ) : (
        <EmptyState icon="search_off" title="Không có phiếu nào khớp bộ lọc" />
      )}
    </>
  )
}
