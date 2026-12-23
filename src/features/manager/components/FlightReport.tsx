import type { ReactNode } from 'react'
import { Badge } from '@/components/ui/Badge'
import Panel from '@/components/ui/Panel'
import { formatArea } from '@/features/operations/geometry'
import { Facts } from '@/features/requests/components/TicketParts'
import { formatMoment } from '@/features/requests/dates'
import type { FlightExecution, FlightIncident, PreflightCheck } from '@/features/requests/types'
import { dssLabels } from '../reports'

const checkTones = { FLY: 'success', DEGRADED: 'warning', NO_FLY: 'danger' } as const

function Points({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null
  return (
    <div>
      <h3 className="text-body-sm text-on-surface-variant">{title}</h3>
      <ul className="mt-1 list-disc space-y-1 pl-5 text-body-md">
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  )
}

/** Đánh giá trước bay mới nhất, các lần trước gập lại bên dưới. */
export function CheckSummary({ checks }: { checks: PreflightCheck[] }) {
  const [latest, ...earlier] = checks
  return (
    <div className="space-y-4 rounded-lg border border-outline-variant p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">Đánh giá trước bay (mẫu)</h3>
        <Badge tone={checkTones[latest.result]}>{dssLabels[latest.result]}</Badge>
      </div>
      <Facts
        columns={4}
        items={[
          ...latest.inputs,
          ['Năng lượng mỗi lượt', `Cần ${latest.neededMin}, có ${latest.availableMin} phút bay`],
          ['Mức dự trữ', `${latest.reservePct}%`],
          latest.validUntil
            ? ['Hiệu lực', `${formatMoment(latest.at)} đến ${formatMoment(latest.validUntil).slice(-5)}`]
            : ['Đánh giá lúc', formatMoment(latest.at)],
        ]}
      />
      <Points title="Vi phạm luật cứng" items={latest.blocks} />
      <Points title="Cảnh báo" items={latest.warnings} />
      <Points title="Cách khắc phục" items={latest.fixes ?? []} />
      <Points title="Operator cam kết áp dụng" items={latest.actions} />
      {latest.factors && (
        <details>
          <summary className="cursor-pointer text-sm font-semibold">Yếu tố ảnh hưởng</summary>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-body-sm">
            {latest.factors.map((factor) => (
              <li key={factor}>{factor}</li>
            ))}
          </ul>
        </details>
      )}
      <p className="text-body-sm text-on-surface-variant">
        Công thức mẫu, chưa kiểm chứng với drone này. Đối chiếu thêm với thực tế tại ruộng.
      </p>
      {latest.correction && <p className="text-body-sm">Lý do đo lại: {latest.correction}</p>}
      {earlier.length > 0 && (
        <details>
          <summary className="cursor-pointer text-sm font-semibold">Các lần đánh giá trước ({earlier.length})</summary>
          <ul className="mt-2 space-y-2 text-body-sm">
            {earlier.map((check) => (
              <li key={check.at}>
                {formatMoment(check.at)} · {dssLabels[check.result]} · dự trữ {check.reservePct}%
                <span className="block">{check.inputs.map(([label, value]) => `${label}: ${value}`).join(' · ')}</span>
                {[...check.blocks, ...check.warnings].map((text) => (
                  <span key={text} className="block text-on-surface-variant">
                    {text}
                  </span>
                ))}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  )
}

export function ExecutionPanel({ execution, landing }: { execution: FlightExecution; landing: ReactNode }) {
  return (
    <Panel title="Kết quả chuyến bay">
      <div className="space-y-5 p-5">
        <Facts
          items={[
            ['Phần việc đã làm', execution.summary],
            ...(execution.stopReason ? ([['Lý do dừng', execution.stopReason]] as [string, string][]) : []),
            ['Diện tích đã làm', `${formatArea(execution.areaHa)} ha`],
            ['Thời lượng thực tế', `${execution.minutes} phút`],
            ['Pin sau bay', execution.battery || 'Chưa đo'],
            ...(execution.batteryAt ? ([['Đo pin lúc', formatMoment(execution.batteryAt)]] as [string, string][]) : []),
            ...(execution.areaNote ? ([['Vùng thực tế', execution.areaNote]] as [string, string][]) : []),
            ...(execution.material ? ([['Vật tư đã dùng', execution.material]] as [string, string][]) : []),
            ['Bằng chứng', execution.evidence],
          ]}
        />
        {landing}
      </div>
    </Panel>
  )
}

export function IncidentPanel({ incidents }: { incidents: FlightIncident[] }) {
  return (
    <Panel title="Sự cố trong chuyến bay" aside={`${incidents.length} sự cố`}>
      <ul className="divide-y divide-outline-variant">
        {incidents.map((incident, index) => (
          <li key={index} className="space-y-3 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <strong className="font-semibold">
                {incident.type} · {formatMoment(incident.at)}
              </strong>
              <Badge tone={incident.severe ? 'danger' : 'warning'}>{incident.severe ? 'Nghiêm trọng' : 'Nhẹ'}</Badge>
            </div>
            <p className="text-body-md">{incident.details}</p>
            <Facts
              items={[
                ['Đã xử lý', incident.action],
                ...(incident.actedAt ? ([['Xử lý lúc', formatMoment(incident.actedAt)]] as [string, string][]) : []),
                ['Kết quả xử lý', incident.result],
                ...(incident.evidence ? ([['Bằng chứng', incident.evidence]] as [string, string][]) : []),
              ]}
            />
          </li>
        ))}
      </ul>
    </Panel>
  )
}
