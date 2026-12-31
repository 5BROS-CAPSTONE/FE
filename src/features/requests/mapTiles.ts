import type { Point } from '@/features/operations/geometry'

const satelliteKey = import.meta.env.VITE_MAPTILER_KEY

/** Nền ảnh dùng chung cho bản đồ lớn và ảnh trên thẻ cánh đồng. */
export const mapTiles = {
  satellite: satelliteKey
    ? {
        url: 'https://api.maptiler.com/tiles/satellite-v2/{z}/{x}/{y}.jpg?key=' + encodeURIComponent(satelliteKey),
        attribution: '<a href="https://www.maptiler.com/copyright/">© MapTiler</a> © OpenStreetMap contributors',
        credit: '© MapTiler © OpenStreetMap contributors',
      }
    : {
        url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        attribution: 'Esri World Imagery · Maxar, Earthstar Geographics, GIS User Community',
        credit: 'Esri World Imagery · Maxar, Earthstar Geographics, GIS User Community',
      },
  street: {
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    credit: '© OpenStreetMap contributors',
  },
}

const tileSize = 256
/** Nhiều vùng quê không có ảnh ở mức chi tiết hơn. */
const maxZoom = 18
const ratio = 16 / 9

/** Web Mercator: vị trí theo điểm ảnh của cả bản đồ thế giới ở mức phóng `zoom`. */
function project([longitude, latitude]: Point, zoom: number): Point {
  const world = tileSize * 2 ** zoom
  const sin = Math.sin((latitude * Math.PI) / 180)
  return [((longitude + 180) / 360) * world, (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * world]
}

/** Ảnh vệ tinh ôm vừa một cánh đồng: các mảnh ảnh cần tải và vị trí ranh giới trên đó. */
export function fieldPhoto(points: Point[]) {
  const frame = (zoom: number) => {
    const outline = points.map((point) => project(point, zoom))
    const xs = outline.map(([x]) => x)
    const ys = outline.map(([, y]) => y)
    const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
    // Ruộng chiếm khoảng 60% khung; ruộng nhỏ hoặc chỉ có một điểm thì vẫn thấy được xung quanh.
    const width = Math.max((right - left) / 0.6, ((bottom - top) / 0.6) * ratio, 300 / 2 ** (maxZoom - zoom))
    return { outline, width, x: (left + right - width) / 2, y: (top + bottom - width / ratio) / 2 }
  }
  let zoom = maxZoom
  while (zoom > 0 && frame(zoom).width > 900) zoom -= 1
  const { outline, width, x, y } = frame(zoom)
  const height = width / ratio
  const tiles: { url: string; x: number; y: number }[] = []
  for (let row = Math.floor(y / tileSize); row * tileSize < y + height; row += 1)
    for (let column = Math.floor(x / tileSize); column * tileSize < x + width; column += 1)
      tiles.push({
        url: mapTiles.satellite.url
          .replace('{z}', String(zoom))
          .replace('{x}', String(column))
          .replace('{y}', String(row)),
        x: column * tileSize - x,
        y: row * tileSize - y,
      })
  return { width, height, tiles, outline: outline.map(([px, py]): Point => [px - x, py - y]) }
}
