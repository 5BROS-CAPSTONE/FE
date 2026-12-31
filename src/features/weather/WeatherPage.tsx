import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ApiError, errorMessage } from '@/auth/api'
import { useAuth } from '@/auth/authContext'
import Button from '@/components/ui/Button'
import DataTable from '@/components/ui/DataTable'
import EmptyState from '@/components/ui/EmptyState'
import { Field, Select } from '@/components/ui/FormFields'
import { inputClass } from '@/components/ui/inputClass'
import MetricCard from '@/components/ui/MetricCard'
import Notice from '@/components/ui/Notice'
import PageHeading from '@/components/ui/PageHeading'
import Panel from '@/components/ui/Panel'
import Segmented from '@/components/ui/Segmented'
import { DayShifts, WeatherSource } from './components'
import WeatherNow from './WeatherNow'
import { useFieldWeather } from './useFieldWeather'
import { listWeatherFields, type FieldWeather, type WeatherFieldPage } from './weatherApi'
import {
  addDays,
  dayOf,
  dayText,
  groupByDay,
  hourText,
  numberText,
  pastDaysLimit,
  rangeProblem,
  type WeatherDay,
} from './weatherDays'

type View = 'upcoming' | 'past'

/** S4: thời tiết của cánh đồng, chỉ xem. Khách hàng chỉ nhận được cánh đồng của mình từ BE. */
export default function WeatherPage() {
  const { session, portal, expire } = useAuth()
  const token = session?.accessToken
  const live = session?.mode === 'api'
  const [params, setParams] = useSearchParams()
  const [today] = useState(() => dayOf(new Date()))
  const [search, setSearch] = useState('')
  const [fields, setFields] = useState<WeatherFieldPage | null>(null)
  const [fieldsError, setFieldsError] = useState('')
  const [view, setView] = useState<View>('upcoming')
  const [range, setRange] = useState(() => ({ from: addDays(today, -7), to: addDays(today, -1) }))
  const [reload, setReload] = useState(0)

  useEffect(() => {
    if (!live) return
    let active = true
    const timer = window.setTimeout(
      () =>
        listWeatherFields(token, search.trim()).then(
          (next) => {
            if (!active) return
            setFields(next)
            setFieldsError('')
          },
          (failure) => {
            if (!active) return
            if (failure instanceof ApiError && failure.status === 401) expire()
            else setFieldsError(errorMessage(failure))
          },
        ),
      search ? 250 : 0,
    )
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [live, token, search, expire, reload])

  const field = fields?.items.find((item) => item.id === params.get('canhDong')) ?? fields?.items[0]
  const problem = view === 'past' ? rangeProblem(range, today) : null
  const fieldId = field?.hasLocation && !problem ? field.id : undefined
  const from = view === 'past' ? range.from : ''
  const to = view === 'past' ? range.to : ''
  const { weather, error, reload: reloadWeather } = useFieldWeather(fieldId, from, to)
  const customer = portal === 'customer'
  const manyFields = !!search || (fields !== null && fields.totalElements > fields.items.length)

  return (
    <>
      <PageHeading
        title="Thời tiết"
        scene={customer ? 'weather' : undefined}
        subtitle={
          customer
            ? 'Dự báo theo từng ca cho cánh đồng của bạn.'
            : 'Hiện tại, dự báo 16 ngày và những ngày đã qua của từng cánh đồng.'
        }
        actions={
          live && (
            <Button
              variant="outline"
              icon="refresh"
              onClick={() => {
                setReload((value) => value + 1)
                reloadWeather()
              }}
            >
              Tải lại
            </Button>
          )
        }
      />
      {!live && (
        <Notice tone="warning">
          Chế độ demo không có máy chủ lấy thời tiết. Đăng nhập vào hệ thống thật để xem số liệu.
        </Notice>
      )}
      {fieldsError && (
        <Notice tone="error" alert>
          {fieldsError}
        </Notice>
      )}
      {live && !fields && !fieldsError && <Loading>Đang tải danh sách cánh đồng…</Loading>}
      {fields && (
        <>
          {(field || search) && (
            <div className="mb-5 grid items-start gap-4 md:grid-cols-2">
              <div className="grid gap-3">
                {manyFields && (
                  <Field label="Tìm cánh đồng" htmlFor="weather-search">
                    <input
                      id="weather-search"
                      type="search"
                      className={inputClass()}
                      placeholder="Gõ tên cánh đồng"
                      maxLength={160}
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                    />
                  </Field>
                )}
                {field && (
                  <Field label="Cánh đồng" htmlFor="weather-field">
                    <Select
                      id="weather-field"
                      value={field.id}
                      onChange={(id) => setParams({ canhDong: id }, { replace: true })}
                      options={fields.items.map((item) => ({
                        value: item.id,
                        label: `${item.name} · ${item.areaHa.toLocaleString('vi-VN', { maximumFractionDigits: 2 })} ha`,
                      }))}
                    />
                  </Field>
                )}
              </div>
              {field && (
                <div className="grid gap-3">
                  {!customer && (
                    <Field label="Thời gian" htmlFor="weather-view">
                      <Segmented<View>
                        name="weather-view"
                        label="Thời gian"
                        value={view}
                        onChange={setView}
                        options={[
                          { value: 'upcoming', label: 'Hiện tại và sắp tới' },
                          { value: 'past', label: 'Đã qua' },
                        ]}
                      />
                    </Field>
                  )}
                  {view === 'past' && (
                    <div className="grid grid-cols-2 gap-3">
                      {(['from', 'to'] as const).map((end) => (
                        <Field key={end} label={end === 'from' ? 'Từ ngày' : 'Đến ngày'} htmlFor={`weather-${end}`}>
                          <input
                            id={`weather-${end}`}
                            type="date"
                            className={inputClass()}
                            min={addDays(today, -pastDaysLimit)}
                            max={addDays(today, -1)}
                            value={range[end]}
                            onChange={(event) => setRange({ ...range, [end]: event.target.value })}
                          />
                        </Field>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
          {!field ? (
            <EmptyState icon="crop_free" title={search ? 'Không tìm thấy cánh đồng' : 'Chưa có cánh đồng nào'}>
              {search ? 'Thử một tên khác.' : 'Có cánh đồng đang hoạt động thì thời tiết sẽ hiện ở đây.'}
            </EmptyState>
          ) : !field.hasLocation ? (
            <EmptyState icon="wrong_location" title="Cánh đồng này chưa có vị trí trên bản đồ">
              {portal === 'customer'
                ? 'Gửi phiếu cánh đồng để bổ sung ranh giới, sau đó bạn sẽ xem được thời tiết.'
                : 'Cần quản lý vận hành bổ sung ranh giới hoặc điểm ghim thì mới tra được thời tiết.'}
            </EmptyState>
          ) : problem ? (
            <Notice tone="warning" alert>
              {problem}
            </Notice>
          ) : weather ? (
            customer && weather.current ? (
              <CustomerForecast key={fieldId} weather={weather} error={error} />
            ) : (
              <>
                {error && (
                  <Notice tone="warning" alert>
                    {error} Đang hiện số lúc {hourText(weather.fetchedAt)}.
                  </Notice>
                )}
                <WeatherReport key={[fieldId, from, to].join('|')} weather={weather} today={today} />
              </>
            )
          ) : error ? (
            <Notice tone="error" alert>
              {error}
            </Notice>
          ) : (
            <Loading>Đang lấy thời tiết…</Loading>
          )}
          {customer && field?.hasLocation && (
            <Button
              variant="outline"
              icon={view === 'past' ? 'arrow_back' : 'history'}
              className="mt-5"
              onClick={() => setView(view === 'past' ? 'upcoming' : 'past')}
            >
              {view === 'past' ? 'Quay lại dự báo' : 'Xem những ngày đã qua'}
            </Button>
          )}
        </>
      )}
    </>
  )
}

function Loading({ children }: { children: string }) {
  return (
    <p role="status" className="p-5 text-center text-sm text-on-surface-variant">
      {children}
    </p>
  )
}

function CurrentNow({ current }: { current: NonNullable<FieldWeather['current']> }) {
  return (
    <section aria-label="Thời tiết hiện tại" className="mb-5">
      <h2 className="mb-3 text-title-md text-on-surface">Hiện tại, lúc {hourText(current.at)}</h2>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MetricCard label="Nhiệt độ" value={numberText(current.temperatureC, '°C')} />
        <MetricCard label="Mưa 15 phút qua" value={numberText(current.precipitationMm, 'mm')} />
        <MetricCard label="Gió" value={numberText(current.windSpeedMps, 'm/s')} />
        <MetricCard label="Gió giật" value={numberText(current.windGustMps, 'm/s')} />
      </div>
    </section>
  )
}

const shortDays = 7

/** Khách đặt lịch theo ca nên xem theo ca trước; bảng từng giờ thu gọn cho ai cần. */
function CustomerForecast({ weather, error }: { weather: FieldWeather; error?: string }) {
  const [all, setAll] = useState(false)
  const days = groupByDay(weather.hours).map((item) => item.day)
  return (
    <>
      <div className="mb-5">
        <WeatherSource weather={weather} error={error} />
      </div>
      {weather.current && (
        <div className="weather-now-strip mb-5">
          <WeatherNow current={weather.current} />
        </div>
      )}
      <Panel title={all ? 'Dự báo 16 ngày theo ca' : 'Dự báo 7 ngày theo ca'} icon="calendar_month">
        <ul className="divide-y divide-outline-variant px-5">
          {days.slice(0, all ? undefined : shortDays).map((day) => (
            <li key={day} className="grid gap-3 py-4 lg:grid-cols-[8rem_minmax(0,1fr)]">
              <h3 className="text-sm font-semibold text-on-surface">
                {day === weather.from ? 'Hôm nay' : dayText(day)}
              </h3>
              <DayShifts weather={weather} date={day} />
            </li>
          ))}
        </ul>
        {!all && days.length > shortDays && (
          <div className="border-t border-outline-variant p-4">
            <Button variant="outline" icon="expand_more" onClick={() => setAll(true)}>
              Xem đủ {days.length} ngày
            </Button>
          </div>
        )}
      </Panel>
      <details className="mt-5 rounded-lg border border-outline-variant px-4 py-3">
        <summary className="cursor-pointer font-semibold text-on-surface">Xem chi tiết từng giờ</summary>
        <div className="mt-4">
          <DayByHour weather={weather} today={weather.from} />
        </div>
      </details>
    </>
  )
}

function WeatherReport({ weather, today }: { weather: FieldWeather; today: string }) {
  return (
    <>
      {weather.current && <CurrentNow current={weather.current} />}
      <DayByHour weather={weather} today={today} />
      <p className="mt-4 text-xs text-on-surface-variant">
        Số liệu tính cho khu vực quanh cánh đồng, không phải đo tại ruộng. Nguồn:{' '}
        <a href="https://open-meteo.com/" target="_blank" rel="noreferrer" className="underline">
          {weather.source}
        </a>{' '}
        (CC BY 4.0), lấy lúc {hourText(weather.fetchedAt)}.
      </p>
    </>
  )
}

function DayByHour({ weather, today }: { weather: FieldWeather; today: string }) {
  const { current } = weather
  const days = groupByDay(weather.hours)
  const [chosen, setChosen] = useState(days[0]?.day)
  const day = days.find((item) => item.day === chosen) ?? days[0]
  // Hôm nay chỉ liệt kê từ giờ đang diễn ra; các giờ trước đó không còn là sắp tới.
  const hours = day?.hours.filter((hour) => !current || Date.parse(hour.at) + 3_600_000 > Date.parse(current.at)) ?? []
  return (
    <>
      <section aria-label="Chọn ngày" className="mb-5">
        <h2 className="mb-3 text-title-md text-on-surface">{current ? 'Dự báo từng ngày' : 'Từng ngày đã qua'}</h2>
        <div className="flex gap-3 overflow-x-auto pb-2">
          {days.map((item) => (
            <DayCard
              key={item.day}
              item={item}
              today={today}
              selected={item.day === day?.day}
              onSelect={() => setChosen(item.day)}
            />
          ))}
        </div>
      </section>
      {day && (
        <Panel title={`Từng giờ, ${dayText(day.day)}`} icon="schedule">
          <DataTable
            label={`Thời tiết từng giờ ngày ${dayText(day.day)}`}
            rows={hours}
            keyOf={(hour) => hour.at}
            columns={[
              { label: 'Giờ', cell: (hour) => <strong>{hourText(hour.at)}</strong> },
              { label: 'Nhiệt độ', cell: (hour) => numberText(hour.temperatureC, '°C') },
              { label: 'Mưa 1 giờ trước đó', cell: (hour) => numberText(hour.precipitationMm, 'mm') },
              // Ngày đã qua thì đã biết có mưa hay không, khả năng mưa không còn ý nghĩa.
              ...(current
                ? [
                    {
                      label: 'Khả năng mưa',
                      cell: (hour: WeatherDay['hours'][number]) =>
                        numberText(hour.precipitationProbabilityPercent, '%'),
                    },
                  ]
                : []),
              { label: 'Gió', cell: (hour) => numberText(hour.windSpeedMps, 'm/s') },
              { label: 'Gió giật', cell: (hour) => numberText(hour.windGustMps, 'm/s') },
            ]}
          />
        </Panel>
      )}
    </>
  )
}

interface DayCardProps {
  item: WeatherDay
  today: string
  selected: boolean
  onSelect: () => void
}

function DayCard({ item, today, selected, onSelect }: DayCardProps) {
  return (
    <div className="w-40 shrink-0">
      <button type="button" className="ui-metric" aria-pressed={selected} onClick={onSelect}>
        <span className="block font-semibold text-on-surface">
          {item.day === today ? 'Hôm nay' : dayText(item.day)}
        </span>
        <span className="mt-1 block text-sm text-on-surface">
          {numberText(item.minTemperatureC, '').trim()} – {numberText(item.maxTemperatureC, '°C')}
        </span>
        <span className="mt-1 block text-xs text-on-surface-variant">Mưa {numberText(item.rainMm, 'mm')}</span>
        <span className="block text-xs text-on-surface-variant">Giật tới {numberText(item.maxGustMps, 'm/s')}</span>
      </button>
    </div>
  )
}
