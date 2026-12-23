import { validatePolygon, type Point } from '@/features/operations/geometry'

export const kmlMaxBytes = 5 * 1024 * 1024

/** Lấy ranh giới ngoài của vùng đầu tiên trong file KML. Lỗi có câu chữ hiện thẳng cho khách. */
export function parseKml(text: string): Point[] {
  const xml = new DOMParser().parseFromString(text, 'application/xml')
  if (xml.getElementsByTagName('parsererror').length) throw new Error('File không đúng định dạng KML.')
  const polygon = xml.getElementsByTagNameNS('*', 'Polygon')[0]
  const outer = polygon?.getElementsByTagNameNS('*', 'outerBoundaryIs')[0] ?? polygon
  const raw = outer?.getElementsByTagNameNS('*', 'coordinates')[0]?.textContent?.trim()
  if (!raw) throw new Error('File KML không có vùng ranh giới nào.')
  const points = raw.split(/\s+/).map((item): Point => {
    const [longitude, latitude] = item.split(',').map(Number)
    return [longitude, latitude]
  })
  if (points.some(([x, y]) => !Number.isFinite(x) || !Number.isFinite(y) || Math.abs(x) > 180 || Math.abs(y) > 90))
    throw new Error('Tọa độ trong file KML không hợp lệ.')
  const [first, last] = [points[0], points[points.length - 1]]
  // KML lặp lại đỉnh đầu ở cuối để khép vùng; bỏ đi cho khớp cách lưu của hệ thống.
  if (points.length > 1 && first[0] === last[0] && first[1] === last[1]) points.pop()
  const problem = validatePolygon(points)
  if (problem) throw new Error(problem)
  return points
}
