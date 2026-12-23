import { useId, type MouseEvent, type ReactNode } from 'react'
import { Badge, type BadgeTone } from '@/components/ui/Badge'
import Button from '@/components/ui/Button'
import MetricCard from '@/components/ui/MetricCard'
import PageHeading from '@/components/ui/PageHeading'
import { formatArea, measurePolygon, provinceCenters, type Point } from './geometry'
import { ticketStatusText } from './operationLabels'
import type { TicketStatus } from './operationsModel'

const statusTones: Record<string, BadgeTone> = {
  DRAFT: 'muted',
  SUBMITTED: 'outline',
  UNDER_REVIEW: 'outline',
  NEEDS_INFO: 'warning',
  INFO_UPDATED: 'warning',
  ACCEPTED: 'warning',
  IN_PROGRESS: 'warning',
  RESOLVED: 'info',
  CLOSED: 'success',
  REJECTED: 'muted',
  CANCELLED: 'muted',
  ACTIVE: 'success',
  INACTIVE: 'muted',
  VERIFIED: 'success',
  UNVERIFIED: 'warning',
}

export function StatusPill({ status }: { status: string }) {
  const label =
    ticketStatusText[status as TicketStatus] ??
    { ACTIVE: 'Hoạt động', INACTIVE: 'Ngưng sử dụng', VERIFIED: 'Đã xác minh', UNVERIFIED: 'Chưa xác minh' }[status] ??
    status
  return <Badge tone={statusTones[status]}>{label}</Badge>
}

export function PageIntro({
  title,
  description,
  actions,
}: {
  title: string
  description?: string
  actions?: ReactNode
}) {
  return <PageHeading title={title} subtitle={description} actions={actions} />
}

export function Metrics({ items }: { items: { label: string; value: string | number; note?: string }[] }) {
  const columns = items.length === 3 ? 'xl:grid-cols-3' : items.length === 2 ? 'xl:grid-cols-2' : 'xl:grid-cols-4'
  return (
    <div className={`mb-5 grid gap-3 sm:grid-cols-2 ${columns}`}>
      {items.map((item) => (
        <MetricCard key={item.label} {...item} />
      ))}
    </div>
  )
}

export const inputClass =
  'ui-input min-h-11 w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2 text-sm text-on-surface outline-none disabled:bg-surface-container-low'
export const textareaClass = `${inputClass} min-h-24 resize-y`
export const labelClass = 'mb-1.5 block text-sm font-semibold text-on-surface'
export const tableClass = 'w-full min-w-[750px] text-left text-sm'
export const thClass = 'px-4 py-2.5 text-xs font-semibold'
export const tdClass = 'border-t border-outline-variant/30 px-4 py-3 align-top'

export { default as Notice } from '@/components/ui/Notice'
export { default as Panel } from '@/components/ui/Panel'

export function TextLink({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="text-left font-semibold text-primary hover:underline">
      {children}
    </button>
  )
}

export function LabeledValue({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-on-surface-variant">{label}</dt>
      <dd className="mt-1 text-sm font-medium text-on-surface">{value || '—'}</dd>
    </div>
  )
}

export function BoundaryMap({
  points,
  province,
  onChange,
  title = 'Ranh giới',
}: {
  points: Point[]
  province: string
  onChange?: (points: Point[]) => void
  title?: string
}) {
  const patternId = useId().replaceAll(':', '')
  const center = onChange
    ? (provinceCenters[province] ?? provinceCenters.Khác)
    : points.length
      ? points.reduce<Point>(
          (sum, point) => [sum[0] + point[0] / points.length, sum[1] + point[1] / points.length],
          [0, 0],
        )
      : (provinceCenters[province] ?? provinceCenters.Khác)
  const coordinates = (point: Point): [number, number] => [
    320 + ((point[0] - center[0]) / 0.012) * 640,
    150 - ((point[1] - center[1]) / 0.0064) * 300,
  ]
  const polygon = points.map((point) => coordinates(point).join(',')).join(' ')
  const measurement = measurePolygon(points)

  const addPoint = (event: MouseEvent<SVGSVGElement>) => {
    if (!onChange) return
    const rect = event.currentTarget.getBoundingClientRect()
    const x = ((event.clientX - rect.left) / rect.width) * 640
    const y = ((event.clientY - rect.top) / rect.height) * 300
    onChange([
      ...points,
      [
        Number((center[0] + ((x - 320) / 640) * 0.012).toFixed(7)),
        Number((center[1] - ((y - 150) / 300) * 0.0064).toFixed(7)),
      ],
    ])
  }

  return (
    <div className="overflow-hidden rounded-xl border border-outline-variant/50 bg-surface-container-low">
      <div className="flex flex-wrap items-center justify-between gap-2 bg-surface-container px-4 py-2 text-xs font-semibold text-on-surface">
        <span>Lưới tọa độ WGS84 mô phỏng · {province}</span>
        {onChange ? (
          <span className="flex gap-2">
            <Button
              variant="outline"
              className="h-7 px-2 text-xs"
              onClick={() => onChange(points.slice(0, -1))}
              disabled={!points.length}
            >
              Hoàn tác
            </Button>
            <Button
              variant="outline"
              className="h-7 px-2 text-xs"
              onClick={() => onChange([])}
              disabled={!points.length}
            >
              Vẽ lại
            </Button>
          </span>
        ) : (
          <span>{title}</span>
        )}
      </div>
      <svg
        viewBox="0 0 640 300"
        role="img"
        aria-label={onChange ? 'Nhấp để đặt đỉnh ranh giới' : title}
        className={`w-full ${onChange ? 'cursor-crosshair' : ''}`}
        onClick={addPoint}
      >
        <defs>
          <pattern id={patternId} width="40" height="40" patternUnits="userSpaceOnUse">
            <path d="M 40 0 L 0 0 0 40" fill="none" stroke="var(--map-grid)" strokeWidth="1" />
          </pattern>
        </defs>
        <rect width="640" height="300" fill="var(--map-ground)" />
        <rect width="640" height="300" fill={`url(#${patternId})`} />
        <path
          d="M -20 190 Q 145 175 250 235 T 680 175"
          fill="none"
          stroke="var(--map-water)"
          strokeWidth="19"
          opacity=".48"
        />
        <path d="M 0 68 Q 120 95 220 55 T 640 92" fill="none" stroke="var(--line)" strokeWidth="15" opacity=".5" />
        {points.length >= 3 ? (
          <polygon points={polygon} fill="var(--lime)" fillOpacity=".7" stroke="var(--forest)" strokeWidth="3" />
        ) : points.length > 1 ? (
          <polyline points={polygon} fill="none" stroke="var(--forest)" strokeWidth="3" />
        ) : null}
        {points.map((point, index) => {
          const [x, y] = coordinates(point)
          return (
            <g key={index}>
              <circle cx={x} cy={y} r="6" fill="white" stroke="var(--forest)" strokeWidth="3" />
              <text x={x + 10} y={y - 8} fontSize="12" fontWeight="700" fill="var(--forest)">
                {index + 1}
              </text>
            </g>
          )
        })}
        <text x="16" y="25" fontSize="10" fill="var(--muted)">
          {center[1].toFixed(4)}°N · {center[0].toFixed(4)}°E
        </text>
        <text x="440" y="283" fontSize="10" fill="var(--muted)">
          BẢN ĐỒ MÔ PHỎNG
        </text>
      </svg>
      <div className="grid grid-cols-3 border-t border-outline-variant/50 bg-surface-container-lowest text-center">
        <div className="px-2 py-3">
          <small className="block text-on-surface-variant">Số đỉnh</small>
          <strong>{points.length}</strong>
        </div>
        <div className="border-x border-outline-variant/40 px-2 py-3">
          <small className="block text-on-surface-variant">Diện tích tính</small>
          <strong>{points.length >= 3 ? `${formatArea(measurement.area)} ha` : 'Chưa khép kín'}</strong>
        </div>
        <div className="px-2 py-3">
          <small className="block text-on-surface-variant">Chu vi tính</small>
          <strong>{points.length >= 3 ? `${formatArea(measurement.perimeter)} m` : '—'}</strong>
        </div>
      </div>
      {onChange && points.length > 0 && (
        <p className="border-t border-outline-variant/40 bg-surface-container-lowest px-3 py-2 text-xs text-on-surface-variant">
          {points
            .map((point, index) => `Điểm ${index + 1}: ${point[1].toFixed(6)}°N, ${point[0].toFixed(6)}°E`)
            .join(' · ')}
        </p>
      )}
    </div>
  )
}
