import type { ReactNode } from 'react'
import Panel from '@/components/ui/Panel'
import { formatArea } from '@/features/operations/geometry'
import FieldMap, { type MapShape } from '@/features/requests/components/FieldMap'
import { FactRows, Facts } from '@/features/requests/components/TicketParts'
import { proposedArea } from '@/features/requests/fieldTicketRules'
import { fieldActionLabels } from '@/features/requests/labels'
import TicketFiles from '@/features/requests/components/TicketFiles'
import type { FieldRecord, FieldTicket } from '@/features/requests/types'

/** Khách đề xuất gì, đặt cạnh cánh đồng hiện tại. */
export default function FieldProposalPanel({ ticket, field }: { ticket: FieldTicket; field?: FieldRecord }) {
  const { proposal } = ticket
  const stopping = ticket.action === 'DEACTIVATE_FIELD'
  const area = proposedArea(proposal)
  const shapes: MapShape[] = [
    ...(field ? [{ id: field.id, label: field.name, polygon: field.polygon, pin: field.pin }] : []),
    ...(proposal.polygon.length && !ticket.done
      ? [{ id: 'proposal', label: 'Khách đề xuất', polygon: proposal.polygon, tone: 'proposal' as const }]
      : []),
  ]
  return (
    <Panel title="Đề xuất của khách" aside={ticket.action && fieldActionLabels[ticket.action]}>
      <div className="space-y-5 p-5">
        {stopping ? (
          <Facts
            items={[
              ['Cánh đồng', field && `${field.name} · ${field.areaHa.toFixed(1)} ha`],
              ['Lý do ngưng', proposal.reason],
            ]}
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            <CompareCard title="Hiện tại">
              {field ? (
                <FactRows
                  items={[
                    ['Tên', field.name],
                    ['Diện tích', `${formatArea(field.areaHa)} ha`],
                    ['Địa chỉ', field.address],
                    ['Trạng thái', field.active ? 'Đang sử dụng' : 'Đã ngưng'],
                  ]}
                />
              ) : (
                <p className="text-body-sm text-on-surface-variant">Chưa có, đây là cánh đồng mới.</p>
              )}
            </CompareCard>
            <CompareCard title="Khách đề xuất" highlight>
              <FactRows
                items={[
                  ['Tên', proposal.name],
                  ['Diện tích', area === null ? '' : `${formatArea(area)} ha`],
                  ['Địa chỉ', proposal.address],
                  [
                    'Ranh giới',
                    !proposal.polygon.length
                      ? 'Chưa có, chỉ nhập diện tích'
                      : proposal.kmlName
                        ? `File ${proposal.kmlName}`
                        : ticket.remote
                          ? `Có ranh giới, ${proposal.polygon.length} đỉnh`
                          : 'Khách vẽ trên bản đồ',
                  ],
                  // Máy chủ gửi ghi chú của khách sang phần Trao đổi.
                  ...((ticket.remote ? [] : [['Ghi chú', proposal.note]]) as [string, string][]),
                ]}
              />
            </CompareCard>
          </div>
        )}
        {!stopping && <Facts items={[['Giấy tờ đất', <TicketFiles key="files" ticket={ticket} />]]} />}
        {shapes.length > 0 && <FieldMap title="Vị trí cánh đồng và đề xuất của khách" shapes={shapes} />}
      </div>
    </Panel>
  )
}

function CompareCard({ title, highlight, children }: { title: string; highlight?: boolean; children: ReactNode }) {
  return (
    <section
      aria-label={title}
      className={`rounded-lg border p-4 ${highlight ? 'border-primary bg-surface-container-low' : 'border-outline-variant'}`}
    >
      <h3 className="mb-3 text-sm font-semibold">{title}</h3>
      {children}
    </section>
  )
}
