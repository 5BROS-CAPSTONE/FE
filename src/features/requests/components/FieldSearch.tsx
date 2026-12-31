import { useEffect, useRef, useState } from 'react'
import Icon from '@/components/ui/Icon'
import type { Point } from '@/features/operations/geometry'

interface Place {
  label: string
  point: Point
}
interface Feature {
  properties: Record<string, string>
  geometry: { coordinates: Point }
}

async function lookup(query: string, signal: AbortSignal): Promise<Place[]> {
  // Tọa độ sao chép từ Google Maps theo thứ tự vĩ độ, kinh độ.
  const pair = query.match(/^([+-]?\d+(?:\.\d+)?)\s*,\s*([+-]?\d+(?:\.\d+)?)$/)
  if (pair) {
    const lat = Number(pair[1])
    const lon = Number(pair[2])
    if (Math.abs(lat) > 85.051129 || Math.abs(lon) > 180) return []
    return [{ label: query, point: [lon, lat] }]
  }
  const params = new URLSearchParams({ q: query, countrycode: 'VN', limit: '6', lang: 'default' })
  const url = import.meta.env.VITE_PHOTON_URL || 'https://photon.komoot.io/api/'
  const getFeatures = async () => {
    const response = await fetch(url + '?' + params, { signal, credentials: 'omit' })
    if (!response.ok) throw new Error('Tìm địa chỉ thất bại')
    const data: { features: Feature[] } = await response.json()
    return data.features
  }
  const features = await getFeatures()
  // Tên xã có thể bị chìm sau nhiều tuyến đường cùng tên.
  const shortName = (s: string) =>
    s
      .toLocaleLowerCase('vi')
      .replace(/^(xã|huyện|thị trấn|phường|tỉnh|thành phố)\s+/, '')
      .trim()
  const wanted = shortName(query.split(',')[0])
  const matches = (item: Feature) => shortName(item.properties.name ?? '') === wanted
  if (!features.some(matches) && !/\d/.test(wanted)) {
    for (const layer of ['city', 'county', 'district', 'locality']) params.append('layer', layer)
    const areas = await getFeatures().catch(() => [])
    features.unshift(...areas.filter(matches))
  }
  const places: Place[] = []
  for (const { properties: p, geometry } of features) {
    const [lon, lat] = geometry.coordinates
    const street = [p.housenumber, p.street].filter(Boolean).join(' ')
    const parts = [p.name, street, p.locality, p.district, p.city, p.county, p.state].filter(Boolean)
    const label = [...new Set(parts)].join(', ')
    if (
      label &&
      Number.isFinite(lon) &&
      Number.isFinite(lat) &&
      !places.some((place) => place.label === label && place.point[0] === lon && place.point[1] === lat)
    )
      places.push({ label, point: [lon, lat] })
  }
  return places.slice(0, 6)
}

export default function FieldSearch({ onChoose }: { onChoose: (point: Point | null) => void }) {
  const [text, setText] = useState('')
  const [results, setResults] = useState<Place[]>([])
  const [message, setMessage] = useState('')
  const request = useRef<AbortController | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const query = text.trim()
  useEffect(() => () => request.current?.abort(), [])

  const search = async () => {
    request.current?.abort()
    if (!query) return input.current?.focus()
    const controller = new AbortController()
    request.current = controller
    setMessage('Đang tìm…')
    setResults([])
    try {
      const places = await lookup(query, AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]))
      if (controller.signal.aborted) return
      if (places.length === 1) return choose(places[0])
      setResults(places)
      setMessage(places.length ? '' : 'Không tìm thấy. Thử thêm tên xã, tỉnh hoặc dán vĩ độ, kinh độ.')
    } catch {
      if (!controller.signal.aborted) setMessage('Chưa tìm được địa chỉ. Kiểm tra mạng rồi bấm Tìm lại.')
    }
  }
  function reset() {
    request.current?.abort()
    setResults([])
    setMessage('')
  }
  function choose(place: Place) {
    reset()
    setText(place.label)
    onChoose([...place.point])
  }

  return (
    <div role="search" aria-label="Tìm vị trí cánh đồng" className="px-2 pt-2">
      <div className="flex items-center gap-1 rounded-lg border border-outline-variant bg-surface pl-3 focus-within:border-primary">
        <input
          enterKeyHint="search"
          type="text"
          aria-label="Địa chỉ hoặc tọa độ"
          autoComplete="off"
          placeholder="Tìm địa chỉ hoặc tọa độ"
          className="min-w-0 flex-1 bg-transparent py-3 text-sm outline-none"
          ref={input}
          value={text}
          onChange={(e) => {
            reset()
            setText(e.target.value)
          }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return
            if (e.key === 'Enter') {
              e.preventDefault()
              if (results.length) choose(results[0])
              else void search()
            }
            if (e.key === 'Escape') {
              e.preventDefault()
              e.stopPropagation()
              reset()
            }
          }}
        />
        {text && (
          <button
            type="button"
            aria-label="Xóa tìm kiếm"
            className="flex p-2 text-on-surface-variant"
            onClick={() => {
              reset()
              setText('')
              onChoose(null)
              input.current?.focus()
            }}
          >
            <Icon name="close" size={18} />
          </button>
        )}
        <button
          type="button"
          className="inline-flex min-h-11 items-center gap-1 rounded-md bg-primary px-3 text-sm font-semibold text-on-primary"
          onClick={() => void search()}
        >
          <Icon name="search" size={18} />
          Tìm
        </button>
      </div>
      {message && (
        <p role="status" className="p-2 text-sm">
          {message}
        </p>
      )}
      {results.length > 0 && (
        <div className="max-h-52 overflow-y-auto rounded-md border border-outline-variant bg-surface">
          {results.map((place, index) => (
            <button
              key={index}
              type="button"
              onClick={() => choose(place)}
              className="flex w-full items-start gap-2 border-b border-outline-variant p-3 text-left text-sm hover:bg-surface-container-low"
            >
              <Icon name="location_on" size={18} />
              {place.label}
            </button>
          ))}
          <p className="p-2 text-xs text-on-surface-variant">
            Photon · ©{' '}
            <a className="underline" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
              OpenStreetMap
            </a>
          </p>
        </div>
      )}
    </div>
  )
}
