import type { CSSProperties, ReactNode } from 'react'
import Icon from '@/components/ui/Icon'
import { useRun, useTween } from '@/hooks/useMotion'
import { roundButton } from './settingsStyles'
import { operatingFields, operatingText, type OperatingKey } from './operatingConfigApi'

/** Số nằm ở nấc nào trên thanh kéo, từ 0 đến 1. */
function placeOf(name: OperatingKey, value: number | null) {
  const { stops } = operatingFields[name]
  if (value === null) return 0
  const above = stops.findIndex((stop) => stop >= value)
  return (above === -1 ? stops.length - 1 : above) / (stops.length - 1)
}

/** Vòng cung đầy dần theo số đang chọn, chỗ giữa để số. */
function Dial({ name, value, children }: { name: OperatingKey; value: number | null; children: ReactNode }) {
  return (
    <div className="op-dial" data-empty={value === null || undefined}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r="44" pathLength="100" strokeDasharray="75 100" />
        <circle
          cx="50"
          cy="50"
          r="44"
          pathLength="100"
          // Số nhỏ nhất vẫn thấy một đoạn ngắn; chưa nhập thì không có gì.
          strokeDasharray={`${value === null ? 0 : 3 + placeOf(name, value) * 72} 100`}
        />
      </svg>
      {children}
    </div>
  )
}

interface NumberProps {
  name: OperatingKey
  value: string
  saved?: number
  error?: string
  /** Đặt số giữa vòng cung. */
  dial?: boolean
  onChange: (next: string) => void
}

/** Một con số an toàn: gõ thẳng, kéo thanh, hoặc bấm trừ cộng. Để trống được cho tới khi Expert chọn. */
export function OperatingNumber({ name, value, saved, error, dial, onChange }: NumberProps) {
  const { label, unit, stops, integer } = operatingFields[name]
  const number = value.trim() ? Number(value) : null
  const last = stops.length - 1
  const place = placeOf(name, number)
  const lower = number === null ? undefined : stops.filter((stop) => stop < number).pop()
  const higher = number === null ? stops[0] : stops.find((stop) => stop > number)
  const input = (
    <label className="op-input" data-invalid={!!error || undefined}>
      <input
        id={name}
        type="number"
        inputMode="decimal"
        style={{ width: `${Math.max(2, value.length) + 0.4}ch` }}
        aria-label={`${label} (${unit})`}
        aria-invalid={!!error}
        aria-describedby={error ? `${name}-error` : undefined}
        placeholder="—"
        min={stops[0]}
        max={stops[last]}
        step={integer ? 1 : 0.1}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      <span>{unit}</span>
    </label>
  )
  return (
    <div className="op-number" data-empty={number === null || undefined}>
      {dial ? (
        <Dial name={name} value={number}>
          {input}
        </Dial>
      ) : (
        input
      )}
      <div className="op-slide">
        <button
          type="button"
          className={roundButton}
          aria-label={`Giảm ${label.toLowerCase()}`}
          disabled={lower === undefined}
          onClick={() => onChange(String(lower))}
        >
          <Icon name="remove" size={18} />
        </button>
        <input
          type="range"
          className="settings-range"
          style={{ '--fill': `${place * 100}%` } as CSSProperties}
          aria-label={`Kéo để chọn ${label.toLowerCase()}`}
          aria-valuetext={number === null ? 'Chưa nhập' : `${value} ${unit}`}
          min={0}
          max={last}
          step={1}
          value={Math.round(place * last)}
          onChange={(event) => onChange(String(stops[Number(event.target.value)]))}
        />
        <button
          type="button"
          className={roundButton}
          aria-label={`Tăng ${label.toLowerCase()}`}
          disabled={higher === undefined}
          onClick={() => onChange(String(higher))}
        >
          <Icon name="add" size={18} />
        </button>
      </div>
      {error ? (
        <p id={`${name}-error`} className="op-error">
          {error}
        </p>
      ) : (
        <p>
          <span>
            {stops[0].toLocaleString('vi-VN')} đến {operatingText(name, stops[last])}
          </span>
          {saved !== undefined && number !== saved && (
            <strong className="settings-enter">Trước: {operatingText(name, saved)}</strong>
          )}
        </p>
      )}
    </div>
  )
}

/** Con số cho người chỉ xem. */
export function OperatingValue({ name, value, dial }: { name: OperatingKey; value: number; dial?: boolean }) {
  const text = <p className="op-value">{operatingText(name, value)}</p>
  return dial ? (
    <Dial name={name} value={value}>
      {text}
    </Dial>
  ) : (
    text
  )
}

/** Số trong câu ví dụ, chạy dần tới giá trị mới. */
export function Rolling({ value, format }: { value: number; format: (value: number) => string }) {
  return <strong>{format(Math.round(useTween(value)))}</strong>
}

function PlayButton({ playing, label, onClick }: { playing: boolean; label: string; onClick: () => void }) {
  return (
    <button type="button" className="op-play" disabled={playing} onClick={onClick}>
      <Icon name={playing ? 'hourglass_top' : 'play_arrow'} size={18} />
      {playing ? 'Đang chạy…' : label}
    </button>
  )
}

const percent = (value: number) => `${Math.round(value).toLocaleString('vi-VN')}%`

/** Viên pin nằm ngang: bay thì tụt dần từ đầy, chạm phần chừa lại thì dừng. */
export function FlightBattery({ reserve }: { reserve: number | null }) {
  const edge = useTween(reserve ?? 0)
  const { progress, play, canPlay } = useRun(String(reserve), 2600)
  const flying = progress !== null && reserve !== null
  const level = flying ? 100 - progress * (100 - reserve) : 100
  return (
    <div className="op-visual">
      <div className="op-battery" data-empty={reserve === null || undefined} aria-hidden="true">
        <div>
          <i data-tone="usable" style={{ left: `${edge}%`, width: `${Math.max(0, level - edge)}%` }} />
          <i data-tone="reserve" style={{ width: `${edge}%` }} />
          {flying && (
            <b style={{ left: `${level}%` }}>
              <span>{percent(level)}</span>
            </b>
          )}
        </div>
      </div>
      <div className="op-legend">
        <span>
          <i data-tone="reserve" aria-hidden="true" />
          Chừa lại <span>{reserve === null ? 'chưa có' : operatingText('energyReservePercent', reserve)}</span>
        </span>
        <span>
          <i data-tone="usable" aria-hidden="true" />
          Để bay <span>{reserve === null ? 'chưa có' : operatingText('energyReservePercent', 100 - reserve)}</span>
        </span>
        {canPlay && reserve !== null && <PlayButton playing={flying} label="Bay thử" onClick={play} />}
      </div>
    </div>
  )
}

/** Các mức cuối của trục phút; lấy mức nhỏ nhất chứa đủ thời gian sạc. */
const axisMinutes = [15, 30, 60, 120, 240, 480, 1000]

/** Đường sạc từ 0% tới mức dừng. Sạc càng nhanh thì đường càng dốc. */
export function ChargeChart({ rate, target }: { rate: number | null; target: number | null }) {
  const ready = rate !== null && target !== null
  const minutes = ready ? target / rate : 0
  const axis = axisMinutes.find((item) => item >= minutes) ?? 1000
  const endX = useTween((minutes / axis) * 100)
  const endY = useTween(target ?? 0)
  const { progress, play, canPlay } = useRun(ready ? `${rate}/${target}` : '', 2600)
  const charging = progress !== null && ready
  const part = charging ? progress : 1
  const x = endX * part
  const y = endY * part
  return (
    <div className="op-visual">
      <div className="op-charge" data-empty={!ready || undefined} aria-hidden="true">
        <div>
          {[0, 50, 100].map((mark) => (
            <small key={mark} style={{ bottom: `${mark}%` }}>
              {mark}%
            </small>
          ))}
          {target !== null && <hr style={{ bottom: `${endY}%` }} />}
          {ready && (
            <>
              <svg viewBox="0 0 100 100" preserveAspectRatio="none">
                <polygon points={`0,100 ${x},${100 - y} ${x},100`} />
                <polyline points={`0,100 ${x},${100 - y}`} />
              </svg>
              <b style={{ left: `${x}%`, bottom: `${y}%` }} data-running={charging || undefined}>
                <span>{charging ? `${Math.round(minutes * part)}′ · ${percent(y)}` : percent(y)}</span>
              </b>
            </>
          )}
        </div>
        <p>
          <span>0</span>
          <span>{axis / 2}</span>
          <span>{axis.toLocaleString('vi-VN')} phút</span>
        </p>
      </div>
      {canPlay && ready && (
        <div className="op-legend">
          <PlayButton playing={charging} label="Sạc thử" onClick={play} />
        </div>
      )}
    </div>
  )
}
