import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Select } from '@/components/ui/FormFields'
import MetricCard from '@/components/ui/MetricCard'
import Notice from '@/components/ui/Notice'
import PageHeading from '@/components/ui/PageHeading'
import Panel from '@/components/ui/Panel'
import { missionTypeLabels } from '@/features/requests/labels'
import type { MissionType } from '@/features/requests/types'
import { dssGroups } from '@/mocks/dss'
import { BarChart } from '../components/Charts'
import { staffPaths } from '../paths'
import { dssLabels, dssReport, overrideWays, percent } from '../reports'

export default function DssReportPage() {
  const [type, setType] = useState<MissionType | ''>('')
  const report = dssReport(dssGroups, type)
  return (
    <>
      <PageHeading
        title="Quyết định DSS"
        subtitle="So khuyến nghị của DSS với quyết định thực tế và kết quả bay."
        actions={
          <div className="w-56" role="group" aria-label="Lọc theo loại nhiệm vụ">
            <Select
              id="dss-type"
              value={type}
              placeholder="Mọi loại nhiệm vụ"
              options={Object.entries(missionTypeLabels).map(([value, label]) => ({ value, label }))}
              onChange={(value) => setType(value as MissionType | '')}
            />
          </div>
        }
      />
      <Notice>Đây là số liệu mẫu, chưa phải kết quả của mô hình DSS thật.</Notice>
      <section className="home-metrics" aria-label="Chỉ số quyết định">
        <MetricCard label="Lượt đánh giá" value={report.total} />
        <MetricCard
          label="Quyết định khác khuyến nghị"
          value={percent(report.overrides, report.total)}
          note={`${report.overrides}/${report.total} lượt`}
        />
        <MetricCard
          label="Khuyến nghị không bay"
          value={percent(report.noFly, report.total)}
          note={`${report.hardRule} lượt do luật cứng`}
        />
        <MetricCard label="Bỏ sót rủi ro" value={report.missedRisk} note="Cho bay nhưng có sự cố" />
      </section>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <Panel title="Khuyến nghị của DSS" className="h-full">
          <div className="p-4">
            <BarChart
              label="Số lượt theo khuyến nghị"
              items={report.decisions.map(({ decision, count }) => ({
                key: decision,
                label: dssLabels[decision],
                value: count,
              }))}
            />
          </div>
        </Panel>
        <Panel
          title="So với thực tế"
          className="h-full"
          aside={<Link to={staffPaths.overrides}>Rà soát override</Link>}
        >
          <div className="overflow-x-auto p-4" tabIndex={0} role="region" aria-label="Bảng so với thực tế">
            <table className="compare-table">
              <thead>
                <tr>
                  <th>Khuyến nghị</th>
                  <th>Quyết định khác</th>
                  <th>Bay an toàn</th>
                  <th>Có sự cố</th>
                </tr>
              </thead>
              <tbody>
                {report.decisions.map((row) => (
                  <tr key={row.decision}>
                    <th scope="row">{dssLabels[row.decision]}</th>
                    <td>
                      {row.overridden}
                      <small className="block text-body-sm font-normal text-on-surface-variant">
                        {overrideWays[row.decision]}
                      </small>
                    </td>
                    <td>{row.good}</td>
                    <td>{row.bad}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-3 text-body-sm text-on-surface-variant">
              {report.unlabelled} chuyến đã bay chưa có nhãn kết quả nên không tính vào hai cột cuối.
            </p>
          </div>
        </Panel>
      </div>
    </>
  )
}
