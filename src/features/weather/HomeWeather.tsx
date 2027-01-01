import { useState } from 'react'
import Skeleton from '@/components/ui/Skeleton'
import { Link } from 'react-router-dom'
import { useAuth } from '@/auth/authContext'
import Icon from '@/components/ui/Icon'
import Notice from '@/components/ui/Notice'
import { Select } from '@/components/ui/FormFields'
import { shiftEnd } from '@/features/requests/dates'
import { shiftLabels } from '@/features/requests/labels'
import type { FieldRecord, Shift } from '@/features/requests/types'
import { customerWeatherPath } from './paths'
import { shiftWeather } from './shiftWeather'
import { useFieldWeather } from './useFieldWeather'
import type { FieldWeather } from './weatherApi'
import { addDays, dayText, hourText, numberText } from './weatherDays'
import WeatherNow from './WeatherNow'

const shifts = Object.keys(shiftLabels) as Shift[]
const whole = (value: number | null) => (value === null ? null : Math.round(value))

/** Một ngày, mỗi ca một ô; ca đã qua thì bỏ vì khách không đặt được nữa. */
function DayShifts({ weather, day, title }: { weather: FieldWeather; day: string; title: string }) {
  const coming = shifts.filter((shift) => Date.parse(weather.fetchedAt) < shiftEnd(day, shift))
  if (!coming.length) return null
  return (
    <div className="weather-day" data-shifts={coming.length}>
      <h3>
        {title} <span>{dayText(day)}</span>
      </h3>
      <ul>
        {coming.map((shift) => {
          const found = shiftWeather(weather.hours, day, shift)
          return (
            <li key={shift}>
              <p>{shiftLabels[shift]}</p>
              {found ? (
                <>
                  <strong>{numberText(whole(found.maxTemperatureC), '°C')}</strong>
                  <dl>
                    <div>
                      <dt>Tỉ lệ mưa</dt>
                      <dd>{numberText(found.rainChancePercent, '%')}</dd>
                    </div>
                    <div>
                      <dt>Gió giật</dt>
                      <dd>{numberText(found.maxGustMps, 'm/s')}</dd>
                    </div>
                  </dl>
                </>
              ) : (
                <p>Chưa có dự báo</p>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}

interface HomeWeatherProps {
  /** Cánh đồng đứng đầu được chọn sẵn. */
  fields: FieldRecord[]
  /** Trang thời tiết đầy đủ của vai trò đang xem. */
  page?: string
}

/** Thẻ xem nhanh ở Tổng quan: lúc này và các ca còn lại của hôm nay, ngày mai của một cánh đồng. */
export default function HomeWeather({ fields, page = customerWeatherPath }: HomeWeatherProps) {
  const { session } = useAuth()
  const located = fields.filter((field) => field.polygon.length || field.pin)
  const [picked, setPicked] = useState('')
  const field = located.find((item) => item.id === picked) ?? located[0]
  const { weather, error } = useFieldWeather(field?.id)
  if (session?.mode !== 'api' || !field) return null
  return (
    <section className="weather-card" aria-labelledby="home-weather-title">
      <div className="weather-card-head">
        <div className="min-w-0">
          <h2 id="home-weather-title">Thời tiết</h2>
          {field.address && (
            <p>
              <Icon name="location_on" size={16} />
              {field.address}
            </p>
          )}
        </div>
        {located.length > 1 ? (
          <>
            <label htmlFor="home-weather-field" className="sr-only">
              Cánh đồng
            </label>
            <Select
              id="home-weather-field"
              value={field.id}
              onChange={setPicked}
              options={located.map((item) => ({ value: item.id, label: item.name }))}
            />
          </>
        ) : (
          <span className="truncate text-sm text-on-surface-variant">{field.name}</span>
        )}
      </div>
      {weather ? (
        <>
          {error && (
            <Notice tone="warning" className="m-5">
              Chưa lấy được số mới, đang hiện số lúc {hourText(weather.fetchedAt)}.
            </Notice>
          )}
          <div className="weather-band">
            {weather.current && <WeatherNow current={weather.current} />}
            <DayShifts weather={weather} day={weather.from} title="Hôm nay" />
            <DayShifts weather={weather} day={addDays(weather.from, 1)} title="Ngày mai" />
          </div>
        </>
      ) : error ? (
        <p role="status" className="p-5 text-sm text-on-surface-variant">
          {error}
        </p>
      ) : (
        <Skeleton rows={3}>Đang lấy thời tiết</Skeleton>
      )}
      <div className="weather-card-foot">
        {weather && (
          <p>
            Dự báo khu vực từ{' '}
            <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">
              {weather.source}
            </a>{' '}
            (CC BY 4.0), cập nhật {hourText(weather.fetchedAt)}
          </p>
        )}
        <Link to={`${page}?canhDong=${field.id}`}>Xem các ngày tới</Link>
      </div>
    </section>
  )
}
