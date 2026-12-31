import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '@/auth/authContext'
import { Field, Select } from '@/components/ui/FormFields'
import Panel from '@/components/ui/Panel'
import type { FieldRecord } from '@/features/requests/types'
import { DayShifts, WeatherSource } from './components'
import { customerWeatherPath } from './paths'
import { useFieldWeather } from './useFieldWeather'
import { addDays, dayText } from './weatherDays'

/** Thẻ xem nhanh ở Tổng quan: hôm nay và ngày mai của một cánh đồng. */
export default function HomeWeather({ fields }: { fields: FieldRecord[] }) {
  const { session } = useAuth()
  const located = fields.filter((field) => field.polygon.length || field.pin)
  const [picked, setPicked] = useState('')
  const field = located.find((item) => item.id === picked) ?? located[0]
  const { weather, error } = useFieldWeather(field?.id)
  if (session?.mode !== 'api' || !field) return null
  return (
    <Panel
      title="Thời tiết"
      className="mb-8"
      aside={<Link to={`${customerWeatherPath}?canhDong=${field.id}`}>Xem các ngày tới</Link>}
    >
      <div className="space-y-4 p-5">
        {located.length > 1 ? (
          <Field label="Cánh đồng" htmlFor="home-weather-field">
            <Select
              id="home-weather-field"
              value={field.id}
              onChange={setPicked}
              options={located.map((item) => ({ value: item.id, label: item.name }))}
            />
          </Field>
        ) : (
          <p className="font-medium">{field.name}</p>
        )}
        {weather ? (
          <>
            <div className="grid gap-5 lg:grid-cols-2">
              {[weather.from, addDays(weather.from, 1)].map((day, index) => (
                <div key={day}>
                  <h3 className="mb-2 text-sm font-semibold">
                    {index ? 'Ngày mai' : 'Hôm nay'}, {dayText(day)}
                  </h3>
                  <DayShifts weather={weather} date={day} />
                </div>
              ))}
            </div>
            <WeatherSource weather={weather} error={error} />
          </>
        ) : (
          <p role="status" className="text-sm text-on-surface-variant">
            {error ?? 'Đang lấy thời tiết…'}
          </p>
        )}
      </div>
    </Panel>
  )
}
