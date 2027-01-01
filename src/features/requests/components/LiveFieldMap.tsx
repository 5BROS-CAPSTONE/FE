import { useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import './fieldMap.css'
import type { Point } from '@/features/operations/geometry'
import type { FieldMapProps } from './FieldMap'

const satelliteKey = import.meta.env.VITE_MAPTILER_KEY
const layers = {
  satellite: satelliteKey
    ? {
        url: 'https://api.maptiler.com/tiles/satellite-v2/{z}/{x}/{y}.jpg?key=' + encodeURIComponent(satelliteKey),
        attribution: '<a href="https://www.maptiler.com/copyright/">© MapTiler</a> © OpenStreetMap contributors',
      }
    : {
        url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        attribution: 'Esri World Imagery · Maxar, Earthstar Geographics, GIS User Community',
      },
  street: {
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  },
}

interface LiveProps extends FieldMapProps {
  /** Bản đồ nhỏ trên thẻ: lấp đầy khung chứa, không hiện tên và không giành thao tác cuộn trang. */
  card?: boolean
  /** Đi cùng `card` cho bản đồ nhiều cánh đồng: mở ở hình đang chọn, hiện tên và luôn có nút xem tất cả. */
  browse?: boolean
  /** Đổi số này để đưa bản đồ về hình đang chọn, kể cả khi hình đó đã được chọn từ trước. */
  focus?: number
  layer: keyof typeof layers
  center: Point
  target?: Point | null
  onClearTarget?: () => void
}

// API dùng GeoJSON [kinh độ, vĩ độ], Leaflet nhận thứ tự ngược lại.
const latLng = ([lon, lat]: Point): L.LatLngTuple => [lat, lon]
const pointsOf = (shape: FieldMapProps['shapes'][number]) =>
  shape.polygon.length ? shape.polygon : shape.pin ? [shape.pin] : []

function overview(map: L.Map, { shapes, draft = [], center }: LiveProps) {
  const points = [...shapes.flatMap(pointsOf), ...draft]
  if (points.length) map.fitBounds(points.map(latLng), { padding: [32, 32], maxZoom: 18, animate: false })
  else map.setView(latLng(center), 15)
}

/** Tên nào đè lên tên khác thì tạm ẩn, phóng to ra sẽ hiện lại. `labels` xếp theo thứ tự ưu tiên. */
function hideOverlaps(labels: (HTMLElement | undefined)[]) {
  const shown: DOMRect[] = []
  for (const label of labels) {
    if (!label) continue
    const box = label.getBoundingClientRect()
    const covered = shown.some(
      (other) => box.left < other.right && box.right > other.left && box.top < other.bottom && box.bottom > other.top,
    )
    label.style.visibility = covered ? 'hidden' : ''
    if (!covered) shown.push(box)
  }
}

export default function LiveFieldMap(props: LiveProps) {
  const { title, layer, shapes, draft = [], onSelect, onAddPoint, onCloseBoundary, selectedId } = props
  const { card, browse, focus = 0, target, onClearTarget } = props
  const container = useRef<HTMLDivElement>(null)
  const instance = useRef<L.Map | null>(null)
  const initial = useRef(props)
  const previous = useRef({ selectedId, focus })

  const [moved, setMoved] = useState(false)
  const [failed, setFailed] = useState<LiveProps['layer'] | null>(null)

  useEffect(() => {
    const element = container.current!
    const small = !!initial.current.card
    const map = L.map(element, {
      maxZoom: 20,
      doubleClickZoom: false,
      scrollWheelZoom: !small,
      // Trên điện thoại một ngón để cuộn trang, hai ngón để phóng bản đồ.
      dragging: !small || !L.Browser.mobile,
      zoomSnap: 0.25,
    })
    instance.current = map
    const { browse: many, shapes: all, selectedId: first } = initial.current
    const start = many ? all.filter((shape) => shape.id === first) : all
    overview(map, { ...initial.current, shapes: start.length ? start : all })
    if (many) map.setZoom(Math.min(map.getZoom() - 0.5, 17), { animate: false })
    if (small) {
      // Bấm vào bản đồ rồi mới lăn chuột để phóng, rời chuột ra thì trả lại cuộn trang.
      map.on('click', () => map.scrollWheelZoom.enable())
      map.on('mouseout', () => map.scrollWheelZoom.disable())
      map.on('dragstart zoomstart', () => setMoved(true))
    } else L.control.scale({ imperial: false }).addTo(map)
    const observer = new ResizeObserver(() => map.invalidateSize())
    observer.observe(element)
    return () => {
      observer.disconnect()
      map.remove()
      instance.current = null
    }
  }, [])

  useEffect(() => {
    const map = instance.current!
    const { url, attribution } = layers[layer]
    const tiles = L.tileLayer(url, { attribution, maxNativeZoom: 19, maxZoom: 20 })
    tiles.on('tileerror', () => setFailed(layer))
    tiles.on('tileload', () => setFailed(null))
    tiles.addTo(map)
    return () => {
      tiles.off('tileerror').off('tileload')
      tiles.remove()
    }
  }, [layer])

  useEffect(() => {
    if (!target) return
    const map = instance.current!
    map.setView(latLng(target), 17, { animate: false })
    const pin = L.circleMarker(latLng(target), {
      radius: 9,
      weight: 3,
      color: 'var(--paper)',
      fillColor: 'var(--warning)',
      fillOpacity: 1,
      interactive: false,
    }).addTo(map)
    pin.bindTooltip('Vị trí tìm kiếm', { direction: 'top', permanent: true, className: 'field-map-label' })
    return () => {
      pin.remove()
    }
  }, [target])

  useEffect(() => {
    const map = instance.current!
    const group = L.layerGroup().addTo(map)
    const selected = shapes.find((shape) => shape.id === selectedId)
    if (previous.current.selectedId !== selectedId || previous.current.focus !== focus) {
      previous.current = { selectedId, focus }
      if (selected && pointsOf(selected).length)
        map.fitBounds(pointsOf(selected).map(latLng), {
          maxZoom: browse ? 17 : 18,
          padding: browse ? [72, 72] : [36, 36],
          animate: false,
        })
    }
    const click = (event: L.LeafletMouseEvent) => {
      const { lng, lat } = event.latlng.wrap()
      onAddPoint?.([Number(lng.toFixed(7)), Number(lat.toFixed(7))])
    }
    // Leaflet tự thêm lớp CSS vào container, React đổi className sẽ làm mất lớp này.
    map.getContainer().classList.toggle('!cursor-crosshair', !!onAddPoint)
    if (onAddPoint) map.on('click', click)
    const labels: { layer: L.Layer; active: boolean }[] = []
    for (const shape of shapes) {
      const positions = pointsOf(shape).map(latLng)
      if (!positions.length) continue
      const active = shape.id === selectedId
      const interactive = !!onSelect && !onAddPoint
      const style = {
        interactive,
        bubblingMouseEvents: false,
        color:
          shape.tone === 'inactive'
            ? 'var(--line-strong)'
            : shape.tone === 'proposal'
              ? 'var(--warning)'
              : active
                ? 'var(--lime)'
                : 'var(--paper)',
        weight: active ? 4 : 2,
        fillColor: active ? 'var(--lime)' : 'var(--forest)',
        fillOpacity: shape.tone === 'proposal' ? 0 : active ? 0.44 : 0.3,
        dashArray: shape.tone && shape.tone !== 'current' ? '6 4' : undefined,
      }
      const feature = shape.polygon.length
        ? L.polygon(positions, style)
        : L.circleMarker(positions[0], { ...style, radius: 8, fillOpacity: 1, fillColor: 'var(--warning)' })
      feature.addTo(group)
      const label = document.createElement('span')
      label.textContent = shape.label
      if (!card || browse)
        feature.bindTooltip(label, {
          permanent: !onAddPoint && (active || !onSelect || !!browse),
          interactive: !!browse,
          direction: shape.polygon.length ? 'center' : 'top',
          className: 'field-map-label',
          opacity: 1,
        })
      if (interactive) feature.on('click', () => onSelect?.(shape.id))
      if (browse) {
        // Thu nhỏ quá thì ruộng chỉ còn một chấm, nên tên cũng bấm được.
        feature.getTooltip()?.on('click', () => onSelect?.(shape.id))
        labels.push({ layer: feature, active })
      }
      if (active) feature.bringToFront()
    }
    const tidy = () =>
      hideOverlaps(
        labels
          .toSorted((a, b) => Number(b.active) - Number(a.active))
          .map(({ layer }) => layer.getTooltip()?.getElement()),
      )
    if (labels.length) {
      tidy()
      map.on('zoomend', tidy)
    }
    const line = draft.map(latLng)
    // Khi dán tọa độ ở nơi khác, đưa bản đồ tới vùng vừa nhập.
    if (!onCloseBoundary && line.length && !map.getBounds().intersects(L.latLngBounds(line))) {
      map.fitBounds(line, { padding: [32, 32], maxZoom: 18, animate: false })
    }
    const outline = { color: 'var(--lime)', weight: 3, interactive: false }
    if (line.length > 1) {
      const border = { ...outline, color: 'var(--forest)', weight: 6, fill: false }
      for (const style of [border, outline]) {
        if (onCloseBoundary) L.polyline(line, style).addTo(group)
        else L.polygon(line, style).addTo(group)
      }
    }
    if (onCloseBoundary)
      line.forEach((point, i) => {
        const marker = L.circleMarker(point, {
          radius: 12,
          weight: 2,
          color: 'var(--forest)',
          fillColor: i ? 'var(--paper)' : 'var(--lime)',
          fillOpacity: 1,
          bubblingMouseEvents: false,
          interactive: i === 0,
        }).addTo(group)
        marker.bindTooltip(String(i + 1), {
          permanent: true,
          direction: 'center',
          className: 'field-map-number',
          opacity: 1,
        })
        if (!i) marker.on('click', onCloseBoundary)
      })
    return () => {
      map.off('click', click).off('zoomend', tidy)
      group.remove()
    }
  }, [browse, card, draft, focus, onAddPoint, onCloseBoundary, onSelect, selectedId, shapes])

  return (
    <>
      <div className={card ? 'absolute inset-0 isolate' : 'relative isolate'}>
        <div ref={container} aria-label={title} role="region" className={card ? 'h-full w-full' : 'h-96 w-full'} />
        <button
          type="button"
          hidden={browse ? shapes.length < 2 : card && !moved}
          className="absolute right-3 top-3 z-[1000] rounded-md bg-surface px-3 py-2 text-sm font-semibold text-primary shadow"
          onClick={() => {
            onClearTarget?.()
            overview(instance.current!, props)
            setMoved(false)
          }}
        >
          {card && !browse ? 'Về cánh đồng' : 'Xem tất cả'}
        </button>
      </div>
      {failed === layer && (
        <p
          role="alert"
          className={`p-2 text-sm text-error ${card ? 'absolute inset-x-3 bottom-8 rounded-md bg-surface' : ''}`}
        >
          Không tải được nền bản đồ. Hãy đổi lớp nền{!card && ' hoặc trở về sơ đồ'}.
        </p>
      )}
    </>
  )
}
