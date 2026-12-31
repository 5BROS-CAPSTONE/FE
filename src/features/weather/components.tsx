import { shiftEnd } from '@/features/requests/dates'
import { shiftLabels } from '@/features/requests/labels'
import type { Shift } from '@/features/requests/types'
import Notice from '@/components/ui/Notice'
import { rainText, shiftWeather, temperatureText } from './shiftWeather'
import { refreshMinutes, useFieldWeather } from './useFieldWeather'
import type { FieldWeather } from './weatherApi'
import { hourText, numberText } from './weatherDays'

const shifts = Object.keys(shiftLabels) as Shift[]

/** Nguồn và giờ lấy số, để người xem biết đây là dự báo và còn mới hay không. */
export function WeatherSource({ weather, error }: { weather: FieldWeather; error?: string }) {
  return (
    <>
      {error && (
        <Notice tone="warning" className="mb-3">
          Chưa lấy được số mới, đang hiện số lúc {hourText(weather.fetchedAt)}.
        </Notice>
      )}
      <p className="text-xs text-on-surface-variant">
        Dự báo từ{' '}
        <a href="https://open-meteo.com/" target="_blank" rel="noreferrer" className="underline">
          {weather.source}
        </a>{' '}
        (CC BY 4.0) cho khu vực quanh cánh đồng, không phải số đo tại ruộng. Cập nhật lúc {hourText(weather.fetchedAt)},
        tự cập nhật mỗi {refreshMinutes} phút.
      </p>
    </>
  )
}

interface DayShiftsProps {
  weather: FieldWeather
  date: string
  /** Ca khách đang chọn trên phiếu. */
  chosen?: Shift | null
}

/** Hai ca của một ngày. Chỉ đưa số, không kết luận bay được hay không vì chưa có ngưỡng nào được chốt. */
export function DayShifts({ weather, date, chosen }: DayShiftsProps) {
  return (
    <ul className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,15rem),1fr))] gap-3">
      {shifts.map((shift) => {
        const found = shiftWeather(weather.hours, date, shift)
        const ended = Date.parse(weather.fetchedAt) >= shiftEnd(date, shift)
        return (
          <li
            key={shift}
            className={`rounded-lg border p-3 text-sm ${chosen === shift ? 'border-primary bg-surface-container-low' : 'border-outline-variant'}`}
          >
            <p className="font-semibold text-on-surface">
              {shiftLabels[shift]}
              {ended && <span className="font-normal text-on-surface-variant"> · đã qua</span>}
            </p>
            {found ? (
              <dl className="mt-2 space-y-1">
                {[
                  ['Nhiệt độ', temperatureText(found)],
                  ['Mưa', rainText(found)],
                  ['Gió giật tới', numberText(found.maxGustMps, 'm/s')],
                ].map(([label, value]) => (
                  <div key={label} className="flex justify-between gap-3">
                    <dt className="text-on-surface-variant">{label}</dt>
                    <dd className="text-right font-medium text-on-surface">{value}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="mt-2 text-on-surface-variant">Chưa có dự báo</p>
            )}
          </li>
        )
      })}
    </ul>
  )
}

interface MissionWeatherProps {
  fieldId: string | null
  date: string
  shift: Shift | null
}

/** Dự báo của ngày đang chọn trên phiếu nhiệm vụ. Chỉ để xem, lỗi hay thiếu số cũng không chặn gửi phiếu. */
export function MissionWeather({ fieldId, date, shift }: MissionWeatherProps) {
  const { live, weather, error } = useFieldWeather(fieldId ?? undefined)
  if (!live || !fieldId) return null
  const note = !date
    ? 'Chọn ngày để xem dự báo thời tiết của từng ca.'
    : weather
      ? shifts.every((item) => !shiftWeather(weather.hours, date, item))
        ? 'Chưa có dự báo thời tiết cho ngày này, chỉ có trước 16 ngày.'
        : ''
      : (error ?? 'Đang lấy thời tiết…')
  if (!note && weather && date < weather.from) return null
  return (
    <section aria-label="Thời tiết ngày đã chọn" className="mt-5 space-y-3">
      <h3 className="text-label-md font-semibold text-on-surface">Thời tiết ngày đã chọn</h3>
      {note || !weather ? (
        <p role="status" className="text-sm text-on-surface-variant">
          {note}
        </p>
      ) : (
        <>
          <DayShifts weather={weather} date={date} chosen={shift} />
          <WeatherSource weather={weather} error={error} />
        </>
      )}
    </section>
  )
}
