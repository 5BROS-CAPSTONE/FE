import Icon from '@/components/ui/Icon'
import type { FieldWeather } from './weatherApi'
import { hourText, numberText } from './weatherDays'

/** Thời tiết lúc này. Nguồn không cho biết nắng hay nhiều mây nên chỉ nói có mưa hay không. */
export default function WeatherNow({ current }: { current: NonNullable<FieldWeather['current']> }) {
  const rain = current.precipitationMm
  return (
    <section aria-label="Thời tiết hiện tại" className="weather-now">
      <p>Hiện tại, lúc {hourText(current.at)}</p>
      <strong>{numberText(current.temperatureC === null ? null : Math.round(current.temperatureC), '°C')}</strong>
      <ul>
        <li>
          <Icon name="water_drop" size={18} />
          {rain === null ? 'Chưa có số liệu mưa' : rain > 0 ? `Đang mưa, ${numberText(rain, 'mm')}` : 'Không mưa'}
        </li>
        <li>
          <Icon name="air" size={18} />
          Gió {numberText(current.windSpeedMps, 'm/s')}, giật {numberText(current.windGustMps, 'm/s')}
        </li>
      </ul>
    </section>
  )
}
