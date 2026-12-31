/** Hình thu nhỏ đúng theo ranh giới đã vẽ của cánh đồng; chưa vẽ ranh giới thì hiện ghim. */
export default function FieldShape({ polygon }: { polygon: [longitude: number, latitude: number][] }) {
  const size = 48
  const pad = 6
  if (polygon.length < 3)
    return (
      <svg viewBox={`0 0 ${size} ${size}`} className="field-shape" aria-hidden="true">
        <path d="M24 40c-8-10-12-15-12-21a12 12 0 0 1 24 0c0 6-4 11-12 21Z" />
        <circle cx="24" cy="19" r="4" className="field-shape-hole" />
      </svg>
    )
  // Kinh độ co lại theo vĩ độ, không bù thì thửa ruộng bị kéo ngang.
  const shrink = Math.cos((polygon[0][1] * Math.PI) / 180)
  const points = polygon.map(([longitude, latitude]) => [longitude * shrink, -latitude])
  const xs = points.map(([x]) => x)
  const ys = points.map(([, y]) => y)
  const [left, top] = [Math.min(...xs), Math.min(...ys)]
  const [width, height] = [Math.max(...xs) - left, Math.max(...ys) - top]
  const scale = (size - pad * 2) / (Math.max(width, height) || 1)
  const place = ([x, y]: number[]) =>
    [(x - left - width / 2) * scale + size / 2, (y - top - height / 2) * scale + size / 2]
      .map((value) => value.toFixed(1))
      .join(',')
  return (
    <svg viewBox={`0 0 ${size} ${size}`} className="field-shape" aria-hidden="true">
      <polygon points={points.map(place).join(' ')} />
    </svg>
  )
}
