import { useState } from 'react'
import { Link } from 'react-router-dom'
import DataTable from '@/components/ui/DataTable'
import EmptyState from '@/components/ui/EmptyState'
import { Select } from '@/components/ui/FormFields'
import MetricCard from '@/components/ui/MetricCard'
import Notice from '@/components/ui/Notice'
import PageHeading from '@/components/ui/PageHeading'
import Panel from '@/components/ui/Panel'
import { missionTypeLabels } from '@/features/requests/labels'
import { dssGroups } from '@/mocks/dss'
import DateRange from '../components/DateRange'
import { staffPaths } from '../paths'
import { dssInRange, dssLabels, dssReport, percent, phaseLabels, type DssFilter } from '../reports'

const optionsOf = (labels: Record<string, string>) => Object.entries(labels).map(([value, label]) => ({ value, label }))
const models = [...new Set(dssGroups.map((group) => group.model))].toSorted()

export default function DssReportPage() {
  const [filter, setFilter] = useState<DssFilter>({ type: '', model: '', phase: '', from: '', to: '' })
  const change = (patch: Partial<DssFilter>) => setFilter((current) => ({ ...current, ...patch }))
  const report = dssReport(dssInRange(dssGroups, filter, new Date()))
  const { matrix } = report
  return (
    <>
      <PageHeading title="Quyết định DSS" subtitle="So khuyến nghị của DSS với quyết định thực tế và kết quả bay." />
      <Notice>Đây là số liệu mẫu, chưa phải kết quả của mô hình DSS thật.</Notice>
      <div className="mb-5 grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-5" role="group" aria-label="Bộ lọc báo cáo">
        <DateRange from={filter.from} to={filter.to} onChange={change} />
        <Select
          id="dss-type"
          label="Loại nhiệm vụ"
          value={filter.type}
          placeholder="Mọi loại nhiệm vụ"
          options={optionsOf(missionTypeLabels)}
          onChange={(type) => change({ type: type as DssFilter['type'] })}
        />
        <Select
          id="dss-model"
          label="UAV Profile"
          value={filter.model}
          placeholder="Mọi UAV Profile"
          options={models.map((value) => ({ value, label: value }))}
          onChange={(model) => change({ model })}
        />
        <Select
          id="dss-phase"
          label="Giai đoạn"
          value={filter.phase}
          placeholder="Mọi giai đoạn"
          options={optionsOf(phaseLabels)}
          onChange={(phase) => change({ phase: phase as DssFilter['phase'] })}
        />
      </div>
      {report.total ? (
        <>
          <section className="home-metrics" aria-label="Chỉ số quyết định">
            <MetricCard label="Lượt đánh giá" value={report.total} />
            <MetricCard
              label="Tỉ lệ override"
              value={percent(report.overrides, report.total)}
              note={`${report.overrides}/${report.total} lượt, bấm để rà soát`}
              to={staffPaths.overrides}
            />
            <MetricCard
              label="Khuyến nghị không bay"
              value={percent(report.noFly, report.total)}
              note={`${report.hardRule} lượt do luật cứng`}
            />
            <MetricCard label="Bỏ sót rủi ro" value={matrix.fly.bad} note="DSS cho bay nhưng có sự cố" />
          </section>
          <div className="grid gap-5 lg:grid-cols-2">
            <Panel title="Phân bố quyết định">
              <DataTable
                label="Phân bố quyết định"
                rows={report.decisions}
                keyOf={(row) => row.decision}
                columns={[
                  { label: 'Quyết định', cell: (row) => dssLabels[row.decision] },
                  { label: 'Số lượng', cell: (row) => row.count },
                  { label: 'Tỉ lệ', cell: (row) => percent(row.count, report.total) },
                  {
                    label: 'Độ tin cậy TB',
                    cell: (row) => (row.confidence === null ? '—' : percent(row.confidence, 1)),
                  },
                ]}
              />
            </Panel>
            <Panel title="Override theo chiều" aside={<Link to={staffPaths.overrides}>Rà soát override</Link>}>
              <DataTable
                label="Override theo chiều"
                rows={report.directions}
                keyOf={(row) => `${row.recommended}-${row.decided}`}
                columns={[
                  { label: 'Khuyến nghị', cell: (row) => dssLabels[row.recommended] },
                  { label: 'Quyết định của Manager', cell: (row) => row.decided },
                  { label: 'Số ca', cell: (row) => row.count },
                ]}
              />
              <p className="border-t border-outline-variant px-5 py-3 text-body-sm text-on-surface-variant">
                Trường hợp bị luật cứng chặn thì không override được.
              </p>
            </Panel>
          </div>
          <Panel title="Khuyến nghị so với thực tế" className="mt-5">
            <DataTable
              label="Khuyến nghị so với thực tế"
              rows={[
                { name: 'DSS cho bay', ...matrix.fly, goodNote: 'Đúng', badNote: 'Bỏ sót rủi ro' },
                { name: 'DSS không cho bay', ...matrix.stop, goodNote: 'Hủy không cần thiết', badNote: 'Đúng' },
              ]}
              keyOf={(row) => row.name}
              columns={[
                { label: 'Khuyến nghị', cell: (row) => row.name },
                {
                  label: 'Thực tế nên bay',
                  cell: (row) => (
                    <>
                      <strong className="font-semibold">{row.good}</strong>
                      <small>{row.goodNote}</small>
                    </>
                  ),
                },
                {
                  label: 'Thực tế không nên bay',
                  cell: (row) => (
                    <>
                      <strong className="font-semibold">{row.bad}</strong>
                      <small>{row.badNote}</small>
                    </>
                  ),
                },
              ]}
            />
            <p className="border-t border-outline-variant px-5 py-3 text-body-sm text-on-surface-variant">
              Loại {report.unlabelled} đánh giá chưa có nhãn kết quả, gồm cả các lượt không bay.
            </p>
          </Panel>
        </>
      ) : (
        <EmptyState icon="search_off" title="Không có lượt đánh giá nào khớp bộ lọc" />
      )}
    </>
  )
}
