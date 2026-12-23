import type { Point } from '@/features/operations/geometry'

export interface StationMark {
  id: string
  label: string
  position: Point
  radiusKm: number
  active: boolean
}

interface StationMapProps {
  title: string
  stations: StationMark[]
  points?: { id: string; label: string; position: Point; active: boolean }[]
  /** Khung nhìn ôm các điểm hạ cánh thay vì cả bán kính phục vụ. */
  closeUp?: boolean
  selectedId?: string | null
  onSelect?: (id: string) => void
}

const kmPerLat = 110.574

/** Vị trí trạm và bán kính phục vụ, cùng kiểu vẽ với bản đồ cánh đồng. */
export default function StationMap({ title, stations, points = [], closeUp, selectedId, onSelect }: StationMapProps) {
  const all = [...stations.map((station) => station.position), ...points.map((point) => point.position)]
  if (!all.length) return null
  const [width, height] = closeUp ? [640, 260] : [440, 360]
  const kmPerLon = 111.32 * Math.cos((all[0][1] * Math.PI) / 180)
  const reach = closeUp ? 0.03 : Math.max(...stations.map((station) => station.radiusKm))
  const xs = all.map((point) => point[0] * kmPerLon)
  const ys = all.map((point) => point[1] * kmPerLat)
  const left = Math.min(...xs) - reach
  const right = Math.max(...xs) + reach
  const bottom = Math.min(...ys) - reach
  const top = Math.max(...ys) + reach
  const scale = Math.min((width - 40) / (right - left), (height - 40) / (top - bottom))
  const place = ([lon, lat]: Point) => ({
    x: width / 2 + (lon * kmPerLon - (left + right) / 2) * scale,
    y: height / 2 - (lat * kmPerLat - (bottom + top) / 2) * scale,
  })
  return (
    <figure className="overflow-hidden rounded-lg border border-outline-variant bg-surface">
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={title} className="mx-auto block w-full max-w-3xl">
        <rect width={width} height={height} fill="var(--map-ground)" />
        {!closeUp &&
          stations.map((station) => (
            <circle
              key={station.id}
              cx={place(station.position).x}
              cy={place(station.position).y}
              r={station.radiusKm * scale}
              fill={station.active ? 'var(--lime)' : 'none'}
              fillOpacity=".25"
              stroke={station.active ? 'var(--forest)' : 'var(--line-strong)'}
              strokeDasharray="6 4"
            />
          ))}
        {points.map((point) => {
          const { x, y } = place(point.position)
          return (
            <g key={point.id}>
              <title>{point.label}</title>
              <circle
                cx={x}
                cy={y}
                r="7"
                fill="var(--paper)"
                stroke={point.active ? 'var(--forest)' : 'var(--line-strong)'}
                strokeWidth="3"
              />
              <text x={x + 14} y={y + 5} fontSize="14" fill="var(--ink)">
                {point.label}
              </text>
            </g>
          )
        })}
        {stations.map((station) => {
          const { x, y } = place(station.position)
          return (
            <g
              key={station.id}
              className={onSelect && 'cursor-pointer'}
              onClick={onSelect && (() => onSelect(station.id))}
            >
              <title>{station.label}</title>
              <rect
                x={x - 9}
                y={y - 9}
                width="18"
                height="18"
                rx="4"
                fill={station.active ? 'var(--forest)' : 'var(--line-strong)'}
                stroke={selectedId === station.id ? 'var(--warning)' : 'var(--paper)'}
                strokeWidth={selectedId === station.id ? 4 : 2}
              />
              <text
                x={closeUp ? x - 18 : x}
                y={closeUp ? y + 5 : y - 16}
                textAnchor={closeUp ? 'end' : 'middle'}
                fontSize="14"
                fill="var(--ink)"
              >
                {station.label}
              </text>
            </g>
          )
        })}
      </svg>
    </figure>
  )
}
