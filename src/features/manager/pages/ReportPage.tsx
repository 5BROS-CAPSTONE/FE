import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useUrlFilter } from '@/hooks/useUrlFilter'
import { Badge } from '@/components/ui/Badge'
import DataTable from '@/components/ui/DataTable'
import EmptyState from '@/components/ui/EmptyState'
import { Select } from '@/components/ui/FormFields'
import MetricCard from '@/components/ui/MetricCard'
import PageHeading from '@/components/ui/PageHeading'
import Panel from '@/components/ui/Panel'
import { formatDay, formatMoment, vnDate } from '@/features/requests/dates'
import { missionTypeLabels, ticketStatusLabels, ticketStatusTones, ticketStatuses } from '@/features/requests/labels'
import { missionTypeName } from '@/features/requests/missionTypes'
import { useRequests } from '@/features/requests/requestsContext'
import type { MissionType } from '@/features/requests/types'
import { operators } from '@/mocks/staff'
import { fieldName } from '../common'
import { BarChart, ColumnChart } from '../components/Charts'
import DateRange from '../components/DateRange'
import {
  countByStatus,
  inReportSet,
  missionSummary,
  percent,
  reportMissions,
  weeklyMissions,
  type MissionFilter,
  type ReportSet,
} from '../reports'
import { staffPaths } from '../paths'
import { useDroneResources } from '../useDroneResources'

const typeOptions = Object.entries(missionTypeLabels).map(([value, label]) => ({ value, label }))
const defaultDays = 30
const decimal = (value: number) => value.toLocaleString('vi-VN', { maximumFractionDigits: 1 })

export default function ReportPage() {
  const { data } = useRequests()
  const [today] = useState(() => vnDate(new Date()))
  const [{ xem: picked, ...filter }, patch] = useUrlFilter<MissionFilter & { xem: string }>({
    xem: '',
    type: '',
    customerId: '',
    fieldId: '',
    operator: '',
    droneId: '',
    from: vnDate(new Date(), -defaultDays),
    to: today,
  })
  const listRef = useRef<HTMLDivElement>(null)
  const drones = useDroneResources()
  const now = new Date()
  const change = (next: Partial<MissionFilter>) => patch({ ...next, xem: '' })
  const tickets = reportMissions(data, filter)
  const summary = missionSummary(data, tickets)
  const byStatus = countByStatus(tickets, ticketStatuses).filter((item) => item.count)
  const weeks = weeklyMissions(tickets, now)
  const week = weeks.find((item) => item.from === picked)
  const cards: { set: ReportSet | 'wait'; label: string; value: string | number; note: string }[] = [
    {
      set: 'completed',
      label: 'Tỉ lệ hoàn thành',
      value: percent(summary.completed, summary.total),
      note: `${summary.completed}/${summary.total} nhiệm vụ đã bay xong`,
    },
    { set: 'aborted', label: 'Hủy giữa chừng', value: summary.aborted, note: 'Có chuyến dừng khi đang bay' },
    { set: 'cancelled', label: 'Hủy trước bay', value: summary.cancelled, note: 'Phiếu hủy khi chưa bay' },
    { set: 'blocked', label: 'Bị chặn', value: summary.blocked, note: 'Có lần đo vi phạm luật cứng' },
    { set: 'area', label: 'Diện tích đã làm', value: `${decimal(summary.area)} ha`, note: 'Theo Operator ghi nhận' },
    {
      set: 'wait',
      label: 'Từ lúc tạo tới cất cánh',
      value: summary.waitDays === null ? '—' : `${decimal(summary.waitDays)} ngày`,
      note: 'Trung bình các nhiệm vụ đã bay',
    },
    { set: 'incidents', label: 'Nhiệm vụ có sự cố', value: summary.incidents, note: 'Operator đã báo sự cố' },
    { set: 'total', label: 'Tổng nhiệm vụ', value: summary.total, note: 'Trong khoảng đang lọc' },
  ]
  const card = cards.find((item) => item.set === picked)
  const shown = tickets.filter((ticket) => {
    if (card) return inReportSet(card.set === 'wait' ? 'completed' : card.set, ticket)
    if (!week) return ticket.status === picked
    const day = ticket.submittedAt ? vnDate(new Date(ticket.submittedAt)) : ''
    return day >= week.from && day <= week.to
  })
  const status = byStatus.find((item) => item.status === picked)?.status
  const listTitle = card
    ? card.label
    : week
      ? `Nhiệm vụ gửi từ ${formatDay(week.from)} đến ${formatDay(week.to)}`
      : status
        ? `Nhiệm vụ ${ticketStatusLabels[status].toLocaleLowerCase('vi')}`
        : ''
  const droneName = (id: string) => drones.find((drone) => drone.id === id)?.name ?? id
  const pick = (key: string) => {
    patch({ xem: picked === key ? '' : key })
    // Danh sách nằm dưới biểu đồ, cuộn tới sau khi vẽ xong.
    requestAnimationFrame(() => listRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' }))
  }
  const fields = data.fields.filter((field) => !filter.customerId || field.customerId === filter.customerId)
  return (
    <>
      <PageHeading title="Báo cáo vận hành" subtitle="Tính từ các phiếu nhiệm vụ và chuyến bay mẫu đang có." />
      <div className="mb-5 grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-4" role="group" aria-label="Bộ lọc báo cáo">
        <DateRange from={filter.from} to={filter.to} onChange={change} />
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
            {cards.map((card) => (
              <MetricCard
                key={card.set}
                label={card.label}
                value={card.value}
                note={card.note}
                selected={picked === card.set}
                onClick={() => pick(card.set)}
              />
            ))}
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
          <p className="mb-5 mt-3 text-body-sm text-on-surface-variant">
            Bấm vào một con số, một thanh hoặc một cột để xem danh sách nhiệm vụ.
          </p>
          <div ref={listRef} className="scroll-mt-24">
            {picked && (
              <Panel title={listTitle} aside={`${shown.length} nhiệm vụ`}>
                {shown.length ? (
                  <DataTable
                    label={listTitle}
                    rows={shown}
                    keyOf={(ticket) => ticket.code}
                    unit="nhiệm vụ"
                    resetKey={picked}
                    columns={[
                      {
                        label: 'Mã',
                        cell: (ticket) => (
                          <>
                            <Link to={staffPaths.missionTicket(ticket.code)}>{ticket.code}</Link>
                            <small>{ticket.title}</small>
                          </>
                        ),
                      },
                      {
                        label: 'Loại',
                        cell: (ticket) => missionTypeName(ticket.terms) || '—',
                      },
                      { label: 'Cánh đồng', cell: (ticket) => fieldName(data, ticket.terms.fieldId) || '—' },
                      {
                        label: 'Drone',
                        cell: (ticket) =>
                          [...new Set(ticket.logs.map((log) => droneName(log.droneId)))].join(', ') || 'Chưa phân',
                      },
                      {
                        label: 'Ngày tạo',
                        cell: (ticket) => (ticket.submittedAt ? formatMoment(ticket.submittedAt) : '—'),
                      },
                      {
                        label: 'Trạng thái',
                        cell: (ticket) => (
                          <Badge tone={ticketStatusTones[ticket.status]}>{ticketStatusLabels[ticket.status]}</Badge>
                        ),
                      },
                    ]}
                  />
                ) : (
                  <EmptyState icon="description" title="Không có nhiệm vụ nào ở mục này" />
                )}
              </Panel>
            )}
          </div>
        </>
      ) : (
        <EmptyState icon="search_off" title="Không có phiếu nào khớp bộ lọc" />
      )}
    </>
  )
}
