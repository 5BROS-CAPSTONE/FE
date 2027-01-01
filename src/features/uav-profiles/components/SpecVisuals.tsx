import Icon from '@/components/ui/Icon'
import { capabilityLabels } from '@/features/fleet/labels'
import type { Capability, ProfileSpecs } from '@/types'

const round = (value: number) => Math.round(value * 10) / 10

/** Khối lượng rỗng và tải trọng chiếm bao nhiêu trong khối lượng cất cánh tối đa. */
export function WeightBar({
  emptyWeightKg,
  maxPayloadKg,
  mtowKg,
  brief = false,
}: Pick<ProfileSpecs, 'emptyWeightKg' | 'maxPayloadKg' | 'mtowKg'> & {
  /** Chỉ vẽ thanh và phần còn lại, khi các số đã nằm ngay bên trên. */
  brief?: boolean
}) {
  const loaded = emptyWeightKg + maxPayloadKg
  const left = round(mtowKg - loaded)
  const scale = Math.max(loaded, mtowKg)
  const parts = [
    { label: 'Khối lượng rỗng', part: 'empty', value: emptyWeightKg },
    { label: 'Tải trọng tối đa', part: 'payload', value: maxPayloadKg },
    { label: 'Còn lại đến MTOW', part: 'left', value: Math.max(0, left) },
  ]
  return (
    <div className="weight-bar" data-brief={brief || undefined}>
      <div aria-hidden="true">
        {parts.map(({ part, value }) => (
          <i key={part} data-part={part} style={{ width: `${(value / scale) * 100}%` }} />
        ))}
      </div>
      <ul aria-label="Khối lượng khi cất cánh">
        {(brief ? parts.slice(2) : parts).map(({ label, part, value }) => (
          <li key={part}>
            <i data-part={part} aria-hidden="true" />
            {label}
            <strong>{value} kg</strong>
          </li>
        ))}
        {!brief && (
          <li>
            Cất cánh tối đa (MTOW)
            <strong>{mtowKg} kg</strong>
          </li>
        )}
      </ul>
      {left < 0 && <p>Chở hết tải sẽ vượt MTOW {-left} kg.</p>}
    </div>
  )
}

/** Khoảng nhiệt độ bay được trên một thước chung, để nhìn các dòng so được với nhau. */
export function TempRange({ minTempC, maxTempC }: Pick<ProfileSpecs, 'minTempC' | 'maxTempC'>) {
  const [from, to] = [Math.min(-20, minTempC), Math.max(60, maxTempC)]
  const at = (value: number) => ((value - from) / (to - from)) * 100
  return (
    <div className="temp-range">
      <p>
        Nhiệt độ bay được
        <strong>
          {minTempC} đến {maxTempC} °C
        </strong>
      </p>
      <div aria-hidden="true">
        <i style={{ left: `${at(minTempC)}%`, width: `${at(maxTempC) - at(minTempC)}%` }} />
      </div>
      <p aria-hidden="true">
        <span>{from} °C</span>
        <span>{to} °C</span>
      </p>
    </div>
  )
}

const capabilityIcons: Record<Capability, string> = {
  SPRAY: 'water_drop',
  FERTILIZE: 'grain',
  SURVEY: 'photo_camera',
}

export const CapabilityTags = ({ items }: { items: Capability[] }) => (
  <ul className="capability-tags" aria-label="Năng lực">
    {items.map((item) => (
      <li key={item}>
        <Icon name={capabilityIcons[item]} size={17} />
        {capabilityLabels[item]}
      </li>
    ))}
  </ul>
)
