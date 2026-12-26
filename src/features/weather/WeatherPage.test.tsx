import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { installMatchMedia, renderWorkspace } from '@/test/dom'
import WeatherPage from './WeatherPage'

const field = { id: 'f1', name: 'Ruộng A', areaHa: 1.5, hasLocation: true }
const weather = {
  fieldId: 'f1',
  fieldName: 'Ruộng A',
  source: 'Open-Meteo',
  fetchedAt: '2026-12-25T03:20:00Z',
  from: '2026-12-25',
  to: '2027-01-09',
  current: { at: '2026-12-25T03:15:00Z', temperatureC: 30, precipitationMm: 0, windSpeedMps: 3.6, windGustMps: 8.2 },
  hours: ['2026-12-25T02:00:00Z', '2026-12-25T03:00:00Z', '2026-12-26T03:00:00Z'].map((at, index) => ({
    at,
    temperatureC: 28 + index,
    precipitationMm: 0.5,
    precipitationProbabilityPercent: 39 + index,
    windSpeedMps: 2,
    windGustMps: 5,
  })),
}

let fields: object[]
let reply: () => { status: number; body: object }
const asked: string[] = []

beforeEach(() => {
  // Dữ liệu mẫu là ngày 25/12 nên giữ nguyên ngày đó, chạy hôm nào cũng ra cùng kết quả.
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-25T03:20:00Z') })
  installMatchMedia(true)
  asked.length = 0
  fields = [field]
  reply = () => ({ status: 200, body: weather })
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string) => {
      asked.push(input)
      const { status, body } = input.includes('/weather/fields?')
        ? { status: 200, body: { items: fields, totalElements: fields.length } }
        : reply()
      return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
    }),
  )
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const open = (portal: 'staff' | 'customer' = 'staff') =>
  render(
    renderWorkspace(<WeatherPage />, {
      portal,
      mode: 'api',
      user: { roles: [portal === 'staff' ? 'OPERATOR' : 'CUSTOMER'] },
    }),
  )

describe('màn Thời tiết', () => {
  it('hiện số hiện tại, dự báo từng ngày và đổi được ngày để xem từng giờ', async () => {
    open()
    expect(await screen.findByText('8,2 m/s')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Open-Meteo' })).toBeTruthy()
    expect(screen.getByText('40 %')).toBeTruthy()
    // Giờ 09:00 đã trôi qua lúc 10:15.
    expect(screen.queryByText('39 %')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /26/ }))
    expect(screen.getByText('41 %')).toBeTruthy()
    expect(screen.queryByText('40 %')).toBeNull()
  })

  it('xem ngày đã qua thì gửi khoảng ngày và không hiện khả năng mưa', async () => {
    open()
    await screen.findByText('8,2 m/s')
    reply = () => ({ status: 200, body: { ...weather, current: null } })
    fireEvent.click(screen.getByRole('radio', { name: 'Đã qua' }))
    expect(await screen.findByText('Từng ngày đã qua')).toBeTruthy()
    expect(asked[asked.length - 1]).toMatch(/\/weather\/fields\/f1\?from=\d{4}-\d\d-\d\d&to=\d{4}-\d\d-\d\d$/)
    expect(screen.queryByText('Khả năng mưa')).toBeNull()

    const before = asked.length
    fireEvent.change(screen.getByLabelText('Từ ngày'), { target: { value: '' } })
    expect(screen.getByRole('alert').textContent).toContain('Chọn đủ ngày')
    expect(asked.length).toBe(before)
  })

  it('cánh đồng chưa có vị trí thì báo cần bổ sung, không gọi lấy thời tiết', async () => {
    fields = [{ ...field, hasLocation: false }]
    open('customer')
    expect(await screen.findByText('Cánh đồng này chưa có vị trí trên bản đồ')).toBeTruthy()
    expect(asked.filter((url) => url.includes('/weather/fields/'))).toEqual([])
  })

  it('dịch vụ thời tiết lỗi thì báo rõ và tải lại được', async () => {
    reply = () => ({ status: 503, body: { code: 'WEATHER_UNAVAILABLE' } })
    open()
    expect((await screen.findByRole('alert')).textContent).toContain('Dịch vụ thời tiết đang không trả lời')
    reply = () => ({ status: 200, body: weather })
    fireEvent.click(screen.getByRole('button', { name: /Tải lại/ }))
    expect(await screen.findByText('8,2 m/s')).toBeTruthy()
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
  })

  it('chế độ demo không bịa số', () => {
    render(renderWorkspace(<WeatherPage />, { portal: 'staff', user: { roles: ['EXPERT'] } }))
    expect(screen.getByText(/Chế độ demo không có máy chủ/)).toBeTruthy()
    expect(asked).toEqual([])
  })
})
