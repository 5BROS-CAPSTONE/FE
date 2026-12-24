import { validatePolygon, type Point } from '@/features/operations/geometry'

export const kmlMaxBytes = 5 * 1024 * 1024
export const kmlMaxPlacemarks = 100

export interface KmlArea {
  name: string
  polygon: Point[]
  /** Lỗi khiến vùng này không dùng được; rỗng là hợp lệ. */
  problem: string
  warning: string
}

const validPoint = ([x, y]: Point) =>
  Number.isFinite(x) && Number.isFinite(y) && Math.abs(x) <= 180 && Math.abs(y) <= 90

/** Ranh giới hay lặp lại đỉnh đầu ở cuối để khép vùng; bỏ đi cho khớp cách lưu của hệ thống. */
function openRing(points: Point[]) {
  const [first, last] = [points[0], points[points.length - 1]]
  return points.length > 1 && first[0] === last[0] && first[1] === last[1] ? points.slice(0, -1) : points
}

function readArea(polygon: Element, index: number): KmlArea | null {
  const outer = polygon.getElementsByTagNameNS('*', 'outerBoundaryIs')[0] ?? polygon
  const raw = outer.getElementsByTagNameNS('*', 'coordinates')[0]?.textContent?.trim()
  if (!raw) return null
  const name = polygon.closest('Placemark')?.getElementsByTagNameNS('*', 'name')[0]?.textContent?.trim()
  const points = raw.split(/\s+/).map((item): Point => {
    const [longitude, latitude] = item.split(',').map(Number)
    return [longitude, latitude]
  })
  const valid = points.every(validPoint)
  const ring = valid ? openRing(points) : []
  return {
    name: name || `Vùng ${index + 1}`,
    polygon: ring,
    problem: valid ? (validatePolygon(ring) ?? '') : 'Tọa độ trong file KML không hợp lệ.',
    warning: polygon.getElementsByTagNameNS('*', 'innerBoundaryIs').length
      ? 'Vùng có phần khoét bên trong, chỉ lấy ranh giới ngoài.'
      : '',
  }
}

/** Mọi vùng ranh giới trong file KML. Không có vùng nào dùng được thì báo lỗi, câu chữ hiện thẳng ra màn hình. */
export function parseKml(text: string): KmlArea[] {
  const xml = new DOMParser().parseFromString(text, 'application/xml')
  if (xml.getElementsByTagName('parsererror').length) throw new Error('File không đúng định dạng KML.')
  if (xml.getElementsByTagNameNS('*', 'Placemark').length > kmlMaxPlacemarks)
    throw new Error(`File KML tối đa ${kmlMaxPlacemarks} placemark.`)
  const areas = [...xml.getElementsByTagNameNS('*', 'Polygon')].map(readArea).filter((area) => area !== null)
  if (!areas.length) throw new Error('File KML không có vùng ranh giới nào.')
  if (areas.every((area) => area.problem)) throw new Error(areas[0].problem)
  return areas
}

/** Đọc tọa độ dán vào, mỗi dòng một đỉnh theo thứ tự kinh độ, vĩ độ. */
export function parsePoints(text: string): Point[] {
  const lines = text.split('\n').filter((line) => line.trim())
  const points = lines.map((line, index): Point => {
    const parts = line
      .trim()
      .split(/[\s,;]+/)
      .map(Number)
    const point: Point = [parts[0], parts[1]]
    if (parts.length < 2 || !validPoint(point)) throw new Error(`Dòng ${index + 1} không đúng dạng kinh độ, vĩ độ.`)
    return point
  })
  const ring = points.length ? openRing(points) : []
  const problem = validatePolygon(ring)
  if (problem) throw new Error(problem)
  return ring
}
