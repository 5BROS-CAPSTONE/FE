import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { FieldRecord } from '@/features/requests/types'
import { installMatchMedia, renderWorkspace } from '@/test/dom'
import { MissionWeather } from './components'
import HomeWeather from './HomeWeather'
import { shiftWeather } from './shiftWeather'
import WeatherPage from './WeatherPage'
import { addDays } from './weatherDays'

const today = '2026-12-25'
const hoursOf = (day: string) =>
  Array.from({ length: 24 }, (_, hour) => ({
    at: new Date(`${day}T${String(hour).padStart(2, '0')}:00:00+07:00`).toISOString(),
    temperatureC: 20 + hour / 2,
    precipitationMm: hour === 6 ? 9 : 0.5,
    precipitationProbabilityPercent: hour === 6 ? 90 : hour * 2,
    windSpeedMps: 2,
    windGustMps: hour,
  }))
const weather = () => ({
  fieldId: 'f1',
  fieldName: 'Ruộng A',
  source: 'Open-Meteo',
  fetchedAt: new Date().toISOString(),
  from: today,
  to: addDays(today, 15),
  current: { at: '2026-12-25T05:15:00Z', temperatureC: 30, precipitationMm: 0, windSpeedMps: 3.6, windGustMps: 8.2 },
  hours: Array.from({ length: 16 }, (_, index) => hoursOf(addDays(today, index))).flat(),
})
const place = (id: string, name: string, pin: FieldRecord['pin'] = [105, 10]) =>
  ({ id, name, areaHa: 1, polygon: [], pin, active: true }) as unknown as FieldRecord

let failing = false
const asked: string[] = []
const lookups = () => asked.filter((url) => url.includes('/weather/fields/'))
const user = { portal: 'customer' as const, mode: 'api' as const, user: { roles: ['CUSTOMER' as const] } }

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'], now: new Date('2026-12-25T12:20:00+07:00') })
  installMatchMedia(true)
  asked.length = 0
  failing = false
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string) => {
      asked.push(input)
      const list = input.includes('/weather/fields?')
      const body = list
        ? { items: [{ id: 'f1', name: 'Ruộng A', areaHa: 1, hasLocation: true }], totalElements: 1 }
        : failing
          ? { code: 'WEATHER_UNAVAILABLE' }
          : weather()
      return new Response(JSON.stringify(body), {
        status: failing && !list ? 503 : 200,
        headers: { 'Content-Type': 'application/json' },
      })
    }),
  )
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('gom số theo ca', () => {
  it('ca sáng lấy 06:00–11:00, không tính mưa của giờ trước ca', () => {
    expect(shiftWeather(hoursOf(today), today, 'MORNING')).toEqual({
      minTemperatureC: 23,
      maxTemperatureC: 25.5,
      rainMm: 2.5,
      rainChancePercent: 22,
      maxGustMps: 11,
    })
    expect(shiftWeather(hoursOf(today), today, 'AFTERNOON')).toMatchObject({ rainMm: 2.5, maxGustMps: 18 })
  })

  it('chưa có dự báo thì null; thiếu một giờ thì để thiếu, không coi là 0', () => {
    expect(shiftWeather(hoursOf(today), '2026-12-26', 'MORNING')).toBeNull()
    const holes = hoursOf(today).map((hour, index) => (index === 8 ? { ...hour, precipitationMm: null } : hour))
    expect(shiftWeather(holes, today, 'MORNING')).toMatchObject({ rainMm: null, maxGustMps: 11 })
  })
})

describe('tab Thời tiết của khách', () => {
  it('hiện 7 ngày theo ca, mở đủ 16 ngày, và xem được ngày đã qua', async () => {
    render(renderWorkspace(<WeatherPage />, user))
    expect(await screen.findByText(/Cập nhật lúc 12:20/)).toBeTruthy()
    const panel = within(screen.getByRole('heading', { name: /Dự báo 7 ngày theo ca/ }).closest('section')!)
    expect(panel.getAllByRole('heading', { level: 3 })).toHaveLength(7)
    expect(panel.getAllByText(/· đã qua/)).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: /Xem đủ 16 ngày/ }))
    expect(panel.getAllByRole('heading', { level: 3 })).toHaveLength(16)
    fireEvent.click(screen.getByRole('button', { name: /Xem những ngày đã qua/ }))
    expect(screen.getByLabelText('Từ ngày')).toBeTruthy()
    fireEvent.click(await screen.findByRole('button', { name: /Quay lại dự báo/ }))
    expect(await screen.findByText(/Cập nhật lúc/)).toBeTruthy()
  })

  it('tự lấy lại sau 30 phút; lấy lỗi thì giữ số cũ và báo', async () => {
    render(renderWorkspace(<WeatherPage />, user))
    await screen.findByText(/Cập nhật lúc 12:20/)
    act(() => void vi.advanceTimersByTime(29 * 60_000))
    expect(lookups()).toHaveLength(1)
    act(() => void vi.advanceTimersByTime(60_000))
    expect(await screen.findByText(/Cập nhật lúc 12:50/)).toBeTruthy()
    expect(lookups()).toHaveLength(2)
    failing = true
    act(() => void vi.advanceTimersByTime(30 * 60_000))
    expect(await screen.findByText(/Chưa lấy được số mới, đang hiện số lúc 12:50/)).toBeTruthy()
  })

  it('tab đang ẩn thì chờ, quay lại mới lấy', async () => {
    render(renderWorkspace(<WeatherPage />, user))
    await screen.findByText(/Cập nhật lúc 12:20/)
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
    act(() => void vi.advanceTimersByTime(60 * 60_000))
    expect(lookups()).toHaveLength(1)
    hidden.mockRestore()
    fireEvent(document, new Event('visibilitychange'))
    await waitFor(() => expect(lookups()).toHaveLength(2))
    expect(await screen.findByText(/Cập nhật lúc 13:20/)).toBeTruthy()
  })
})

describe('thời tiết trên phiếu nhiệm vụ', () => {
  const show = (date: string, mode: 'api' | 'demo' = 'api', fieldId: string | null = 'f1') =>
    render(renderWorkspace(<MissionWeather fieldId={fieldId} date={date} shift="AFTERNOON" />, { ...user, mode }))

  it('hiện hai ca của ngày đã chọn', async () => {
    show(addDays(today, 1))
    const morning = (await screen.findByText('Ca sáng (06:00–11:00)')).closest('li')!
    expect(morning.textContent).toContain('2,5\u00a0mm (khả năng 22\u00a0%)')
    expect(morning.textContent).toContain('11\u00a0m/s')
    expect(screen.queryByText(/bay được/i)).toBeNull()
  })

  it('chưa chọn ngày thì nhắc, quá 16 ngày thì báo chưa có dự báo', async () => {
    show('')
    expect(screen.getByText(/Chọn ngày để xem/)).toBeTruthy()
    cleanup()
    show(addDays(today, 16))
    expect(await screen.findByText(/Chưa có dự báo thời tiết cho ngày này/)).toBeTruthy()
  })

  it('dịch vụ lỗi thì chỉ ghi chú; chưa chọn cánh đồng hoặc demo thì không hiện', async () => {
    failing = true
    show(today)
    expect(await screen.findByText(/Dịch vụ thời tiết đang không trả lời/)).toBeTruthy()
    cleanup()
    asked.length = 0
    show(today, 'api', null)
    show(today, 'demo')
    expect(screen.queryByRole('region', { name: /Thời tiết/ })).toBeNull()
    expect(asked).toEqual([])
  })
})

describe('thẻ thời tiết ở Tổng quan', () => {
  it('hiện hôm nay và ngày mai, đổi được cánh đồng, bỏ qua ruộng chưa có vị trí', async () => {
    const fields = [place('f0', 'Chưa ghim', null), place('f1', 'Ruộng A'), place('f2', 'Ruộng B')]
    render(renderWorkspace(<HomeWeather fields={fields} />, user))
    expect(await screen.findByRole('heading', { name: /Hôm nay/ })).toBeTruthy()
    expect(screen.getByRole('heading', { name: /Ngày mai/ })).toBeTruthy()
    expect(screen.queryByRole('option', { name: 'Chưa ghim' })).toBeNull()
    fireEvent.change(screen.getByLabelText('Cánh đồng'), { target: { value: 'f2' } })
    await waitFor(() => expect(lookups().at(-1)).toContain('/weather/fields/f2'))
    expect(screen.getByRole('link', { name: /Xem các ngày tới/ }).getAttribute('href')).toBe(
      '/customer/thoi-tiet?canhDong=f2',
    )
  })

  it('hiện địa chỉ của cánh đồng đang chọn; chưa có địa chỉ thì bỏ trống', async () => {
    const fields = [{ ...place('f1', 'Ruộng A'), address: 'Ấp 3, xã Tân Lập' }, place('f2', 'Ruộng B')]
    render(renderWorkspace(<HomeWeather fields={fields} />, user))
    expect(await screen.findByText('Ấp 3, xã Tân Lập')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Cánh đồng'), { target: { value: 'f2' } })
    await waitFor(() => expect(screen.queryByText('Ấp 3, xã Tân Lập')).toBeNull())
  })

  it('không có cánh đồng nào có vị trí thì không hiện thẻ', () => {
    const { container } = render(renderWorkspace(<HomeWeather fields={[place('f0', 'Chưa ghim', null)]} />, user))
    expect(container.textContent).toBe('')
  })
})
