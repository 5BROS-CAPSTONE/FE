import FieldShape from '@/components/brand/FieldShape'
import { fieldPhoto } from '../mapTiles'
import type { FieldRecord } from '../types'

/** Ảnh vệ tinh thật của cánh đồng kèm ranh giới. Chưa có vị trí thì hiện biểu tượng. */
export default function FieldPhoto({ field }: { field: FieldRecord }) {
  const points = field.polygon.length ? field.polygon : field.pin ? [field.pin] : []
  if (!points.length)
    return (
      <span className="field-photo field-photo--empty">
        <FieldShape polygon={[]} />
      </span>
    )
  const { width, height, tiles, outline } = fieldPhoto(points)
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="xMidYMid slice"
      className="field-photo"
      aria-hidden="true"
    >
      {/* Rộng hơn mảnh ảnh một chút để không hở vạch giữa hai mảnh. */}
      {tiles.map((tile) => (
        <image key={tile.url} href={tile.url} x={tile.x} y={tile.y} width="256.6" height="256.6" />
      ))}
      {outline.length > 2 ? (
        <polygon points={outline.map((point) => point.join(',')).join(' ')} />
      ) : (
        <circle cx={outline[0][0]} cy={outline[0][1]} r={width / 50} />
      )}
    </svg>
  )
}
