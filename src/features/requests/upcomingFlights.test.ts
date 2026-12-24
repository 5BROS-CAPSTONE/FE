import { beforeEach, expect, it } from 'vitest'
import { seedRequests } from '@/mocks/requests'
import type { RequestsData } from './types'
import { upcomingFlights } from './upcomingFlights'

const customerId = 'KH-0928'
let data: RequestsData
const codes = (day: string) => upcomingFlights(data, customerId, new Date(day)).map((flight) => flight.code)
const mission = (code: string) => data.missionTickets.find((ticket) => ticket.code === code)!

beforeEach(() => {
  // Cố định ngày sinh dữ liệu, vì các test bên dưới so với ngày cụ thể.
  data = seedRequests(customerId, 'Nguyễn Văn An', new Date('2026-12-23T02:00:00Z'))
})

it('bỏ nháp, phiếu đã có kết quả, phiếu đã hủy và phiếu của khách khác', () => {
  expect(codes('2026-12-01T02:00:00Z')).toEqual(['S8-019', 'S8-022', 'S8-024', 'S8-025', 'S8-026'])
  mission('S8-025').status = 'CANCELLED'
  expect(codes('2026-12-23T02:00:00Z')).toEqual(['S8-022', 'S8-024', 'S8-026'])
})

it('còn hiện trong đúng ngày bay theo giờ Việt Nam, sang hôm sau thì hết', () => {
  expect(codes('2026-12-28T16:59:00Z')).toHaveLength(4)
  expect(codes('2026-12-28T17:00:00Z')).toHaveLength(0)
})

it('ngày gần hơn lên trước, cùng ngày thì ca sáng trước', () => {
  mission('S8-026').terms.date = '2026-12-26'
  mission('S8-022').terms.shift = 'AFTERNOON'
  expect(codes('2026-12-23T02:00:00Z')).toEqual(['S8-026', 'S8-024', 'S8-025', 'S8-022'])
})

it('chỉ phiếu đội vận hành đã nhận mới ghi đã tiếp nhận', () => {
  const now = new Date('2026-12-23T02:00:00Z')
  const labels = Object.fromEntries(upcomingFlights(data, customerId, now).map((item) => [item.code, item.state.label]))
  expect(labels).toEqual({
    'S8-022': 'Chưa xác nhận',
    'S8-024': 'Chưa xác nhận',
    'S8-025': 'Đã tiếp nhận',
    'S8-026': 'Chưa xác nhận',
  })
})
