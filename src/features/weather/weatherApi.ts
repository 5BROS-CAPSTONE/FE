import { apiRequest } from '@/auth/api'

export interface WeatherField {
  id: string
  name: string
  areaHa: number
  /** false khi cánh đồng chưa có ranh giới hay điểm ghim trên bản đồ. */
  hasLocation: boolean
}

export interface CurrentWeather {
  at: string
  temperatureC: number | null
  precipitationMm: number | null
  windSpeedMps: number | null
  windGustMps: number | null
}

/** Mưa là lượng của một giờ trước mốc `at`; các số còn lại là tại mốc `at`. */
export interface HourlyWeather extends CurrentWeather {
  precipitationProbabilityPercent: number | null
}

export interface FieldWeather {
  fieldId: string
  fieldName: string
  source: string
  fetchedAt: string
  from: string
  to: string
  current: CurrentWeather | null
  hours: HourlyWeather[]
}

export interface PastRange {
  from: string
  to: string
}

export interface WeatherFieldPage {
  items: WeatherField[]
  totalElements: number
}

/** BE nhận tối đa 100 cánh đồng một trang; nhiều hơn thì người dùng gõ tên để tìm. */
export const listWeatherFields = (token: string | undefined, search: string) =>
  apiRequest<WeatherFieldPage>(`/weather/fields?${new URLSearchParams({ search, size: '100' })}`, token)

export const getFieldWeather = (token: string | undefined, fieldId: string, range?: PastRange) =>
  apiRequest<FieldWeather>(`/weather/fields/${fieldId}${range ? `?${new URLSearchParams({ ...range })}` : ''}`, token)
