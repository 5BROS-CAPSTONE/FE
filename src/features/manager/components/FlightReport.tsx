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
          ['Đo lúc', formatMoment(latest.at)],
        ]}
      />
      <Points title="Vi phạm luật cứng" items={latest.blocks} />
      <Points title="Cảnh báo" items={latest.warnings} />
      <Points title="Operator cam kết áp dụng" items={latest.actions} />
      {earlier.length > 0 && (
        <details>
          <summary className="cursor-pointer text-sm font-semibold">Các lần đánh giá trước ({earlier.length})</summary>
          <ul className="mt-2 space-y-2 text-body-sm">
            {earlier.map((check) => (
              <li key={check.at}>
                {formatMoment(check.at)} · {dssLabels[check.result]} · dự trữ {check.reservePct}%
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
            ['Pin sau bay', execution.battery],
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
        {incidents.map((incident) => (
          <li key={incident.at} className="space-y-3 p-5">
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
                ['Kết quả xử lý', incident.result],
              ]}
            />
          </li>
        ))}
      </ul>
    </Panel>
  )
}
