import { useId, type MouseEvent } from 'react'
import Icon from '@/components/ui/Icon'
import type { Point } from '@/features/operations/geometry'

export interface MapShape {
  id: string
  label: string
  polygon: Point[]
  pin?: Point | null
  /** current: đang có; proposal: khách đề xuất; inactive: đã ngưng sử dụng. */
  tone?: 'current' | 'proposal' | 'inactive'
}

interface FieldMapProps {
  title: string
  shapes: MapShape[]
  /** Có hàm này thì bấm vào bản đồ để đặt đỉnh ranh giới. */
  onCloseBoundary?: () => void
  onAddPoint?: (point: Point) => void
  /** Ranh giới đang vẽ; không làm bản đồ tự đổi tỉ lệ giữa chừng. */
  draft?: Point[]
  legend?: boolean
  selectedId?: string | null
  /** Bấm vào một hình để chọn; danh sách bên cạnh lo phần bàn phím. */
  onSelect?: (id: string) => void
}

const width = 640
const height = 300
const metersPerLat = 110574
const defaultCenter: Point = [106.95, 10.79]

const styles = {
  current: { fill: 'var(--lime)', stroke: 'var(--forest)', dash: undefined, pin: 'var(--warning)' },
  proposal: { fill: 'none', stroke: 'var(--warning)', dash: '7 4', pin: 'var(--warning)' },
  inactive: { fill: 'var(--surface-subtle)', stroke: 'var(--line-strong)', dash: '4 4', pin: 'var(--line-strong)' },
} as const

/** Khung nhìn ôm vừa mọi hình, tối thiểu khoảng 600 m chiều ngang. */
function projection(points: Point[]) {
  const all = points.length ? points : [defaultCenter]
  const xs = all.map((point) => point[0])
  const ys = all.map((point) => point[1])
  const center: Point = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2]
  const metersPerLon = 111320 * Math.cos((center[1] * Math.PI) / 180)
  const spanX = Math.max(600, (Math.max(...xs) - Math.min(...xs)) * metersPerLon)
  const spanY = Math.max(280, (Math.max(...ys) - Math.min(...ys)) * metersPerLat)
  const scale = Math.min((width * 0.72) / spanX, (height * 0.72) / spanY)
  return {
    toScreen: ([lon, lat]: Point): [number, number] => [
      width / 2 + (lon - center[0]) * metersPerLon * scale,
      height / 2 - (lat - center[1]) * metersPerLat * scale,
    ],
    toPoint: (x: number, y: number): Point => [
      Number((center[0] + (x - width / 2) / scale / metersPerLon).toFixed(7)),
      Number((center[1] - (y - height / 2) / scale / metersPerLat).toFixed(7)),
    ],
  }
}

export default function FieldMap({
  title,
  shapes,
  onCloseBoundary,
  onAddPoint,
  draft = [],
  legend,
  selectedId,
  onSelect,
}: FieldMapProps) {
  const gridId = useId().replaceAll(':', '')
  const view = projection(shapes.flatMap((shape) => [...shape.polygon, ...(shape.pin ? [shape.pin] : [])]))
  const path = (points: Point[]) => points.map((point) => view.toScreen(point).join(',')).join(' ')
  const addPoint = (event: MouseEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    if (!onAddPoint || !box.width) return
    onAddPoint(
      view.toPoint(((event.clientX - box.left) / box.width) * width, ((event.clientY - box.top) / box.height) * height),
    )
  }
  return (
    <figure className="overflow-hidden rounded-lg border border-outline-variant bg-surface">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={title}
        className={`mx-auto block w-full max-w-3xl ${onAddPoint ? 'cursor-crosshair' : ''}`}
        onClick={addPoint}
      >
        <defs>
          <pattern id={gridId} width="24" height="24" patternUnits="userSpaceOnUse">
            <path d="M 24 0 L 0 0 0 24" fill="none" stroke="var(--map-grid)" />
          </pattern>
        </defs>
        <rect width={width} height={height} fill="var(--map-ground)" />
        <rect width={width} height={height} fill={`url(#${gridId})`} />
        {shapes.map((shape) => {
          const style = styles[shape.tone ?? 'current']
          const anchor = shape.polygon.length ? shape.polygon : shape.pin ? [shape.pin] : []
          if (!anchor.length) return null
          const screen = anchor.map(view.toScreen)
          const x = screen.reduce((sum, point) => sum + point[0], 0) / screen.length
          const y = screen.reduce((sum, point) => sum + point[1], 0) / screen.length
          return (
            <g
              key={shape.id}
              onClick={onSelect && (() => onSelect(shape.id))}
              className={onSelect && 'cursor-pointer'}
              opacity={selectedId && selectedId !== shape.id ? 0.6 : 1}
            >
              <title>{shape.label}</title>
              {shape.polygon.length > 0 ? (
                <polygon
                  points={path(shape.polygon)}
                  fill={style.fill}
                  fillOpacity=".85"
                  stroke={style.stroke}
                  strokeWidth={selectedId === shape.id ? 4 : 2}
                  strokeDasharray={style.dash}
                />
              ) : (
                <path
                  transform={`translate(${x - 9},${y - 26})`}
                  d="M9 0C4 0 0 4 0 9c0 6.500 9 17 9 17s9-10.500 9-17C18 4 14 0 9 0z"
                  fill={style.pin}
                />
              )}
            </g>
          )
        })}
        {onCloseBoundary && draft.length > 1 && (
          <polyline points={path(draft)} fill="none" stroke="var(--forest)" strokeWidth="2" />
        )}
        {!onCloseBoundary && draft.length > 1 && (
          <polygon
            points={path(draft)}
            fill="var(--lime)"
            fillOpacity=".6"
            stroke="var(--forest)"
            strokeWidth="2"
            strokeDasharray={draft.length < 3 ? '4 4' : undefined}
          />
        )}
        {/* Nhãn vẽ sau cùng để không bị ranh giới đang vẽ che mất. */}
        {shapes.map((shape) => {
          const screen = (shape.polygon.length ? shape.polygon : shape.pin ? [shape.pin] : []).map(view.toScreen)
          if (!screen.length) return null
          const x = screen.reduce((sum, point) => sum + point[0], 0) / screen.length
          const y = screen.reduce((sum, point) => sum + point[1], 0) / screen.length
          const area = shape.polygon.length > 0
          return (
            <text
              key={shape.id}
              x={area ? x : Math.min(Math.max(x, 60), width - 60)}
              y={shape.tone === 'proposal' ? Math.min(...screen.map((point) => point[1])) - 8 : area ? y + 4 : y + 17}
              textAnchor="middle"
              pointerEvents="none"
              fontSize="14"
              fill={shape.tone === 'proposal' ? 'var(--warning)' : 'var(--ink)'}
            >
              {shape.label}
            </text>
          )
        })}
        {draft.map((point, index) => {
          const [x, y] = view.toScreen(point)
          if (!onCloseBoundary) {
            return <circle key={index} cx={x} cy={y} r="5" fill="var(--paper)" stroke="var(--forest)" strokeWidth="2" />
          }
          const first = index === 0
          return (
            <g
              key={index}
              transform={`translate(${x},${y})`}
              role={first ? 'button' : undefined}
              aria-label={first ? 'Điểm 1, khép ranh giới' : undefined}
              tabIndex={first ? 0 : undefined}
              className={first ? 'cursor-pointer' : undefined}
              onClick={(event) => {
                event.stopPropagation()
                if (first) onCloseBoundary()
              }}
              onKeyDown={
                first
                  ? (event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault()
                        onCloseBoundary()
                      }
                    }
                  : undefined
              }
            >
              <circle
                r={first ? 14 : 11}
                fill={first ? 'var(--forest)' : 'var(--paper)'}
                stroke="var(--forest)"
                strokeWidth="2"
              />
              <text
                textAnchor="middle"
                dominantBaseline="central"
                fontSize={index >= 99 ? 10 : 13}
                fontWeight="bold"
                fill={first ? 'var(--paper)' : 'var(--forest)'}
              >
                {index + 1}
              </text>
            </g>
          )
        })}
      </svg>
      {legend && (
        <figcaption className="flex flex-wrap gap-4 border-t border-outline-variant bg-surface-container-lowest px-3 py-2 text-body-sm text-on-surface-variant">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-sm border border-primary bg-primary-fixed" />
            Có ranh giới
          </span>
          <span className="inline-flex items-center gap-1">
            <Icon name="location_on" size={16} className="text-warning" />
            Chỉ có điểm tham chiếu
          </span>
        </figcaption>
      )}
    </figure>
  )
}
