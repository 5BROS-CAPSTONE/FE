import { describe, expect, it } from 'vitest'
import type { FlightLog, MissionTicket } from '@/features/requests/types'
import { seedRequests } from '@/mocks/requests'
import { missionDeadline } from './deadline'

const vn = (value: string) => new Date(`${value}:00+07:00`)
const seeds = seedRequests('KH-0381', 'Nguyễn Văn An', vn('2026-12-23T09:00')).missionTickets
const sample = seeds.find((ticket) => ticket.code === 'S8-028')!
const planned = sample.logs[0]
/** Phiếu đang xử lý, khách đặt ngày 29/12, chưa có chuyến bay nào. */
const ticket = (extra: Partial<MissionTicket> = {}, shift: 'MORNING' | 'AFTERNOON' = 'MORNING'): MissionTicket => ({
  ...sample,
  logs: [],
  results: [],
  terms: { ...sample.terms, date: '2026-12-29', shift },
  ...extra,
})
const log = (extra: Partial<FlightLog> = {}): FlightLog => ({
  ...planned,
  date: '2026-12-29',
  requirement: sample.version,
  ...extra,
})
const at = (value: MissionTicket, time: string) => missionDeadline(value, vn(time))

describe('nhãn hạn của phiếu nhiệm vụ', () => {
  it.each([
    ['MORNING', '2026-12-28T12:59', null],
    ['MORNING', '2026-12-28T13:00', 'near'],
    ['MORNING', '2026-12-29T10:59', 'near'],
    ['MORNING', '2026-12-29T11:00', 'overdue'],
    ['AFTERNOON', '2026-12-28T12:59', null],
    ['AFTERNOON', '2026-12-28T13:00', 'near'],
    ['AFTERNOON', '2026-12-29T17:59', 'near'],
    ['AFTERNOON', '2026-12-29T18:00', 'overdue'],
  ] as const)('ca %s lúc %s: %s', (shift, time, expected) => {
    expect(at(ticket({}, shift), time)).toBe(expected)
  })

  it('đã lên lịch thì hết gần đến hạn, nhưng hết ca mà chưa bay vẫn quá hạn', () => {
    const scheduled = ticket({ logs: [log()] })
    expect(at(scheduled, '2026-12-28T15:00')).toBeNull()
    expect(at(scheduled, '2026-12-29T11:00')).toBe('overdue')
  })

  it.each([
    ['Operator trả lại', { returned: { reason: 'Gió mạnh', at: '2026-12-28T08:00:00+07:00' } }],
    ['cần cập nhật', { review: 'Cánh đồng đã đổi' }],
    ['đã hủy', { status: 'CANCELLED' }],
  ] as [string, Partial<FlightLog>][])('chuyến %s thì vẫn gần đến hạn', (_, extra) => {
    expect(at(ticket({ logs: [log(extra)] }), '2026-12-28T15:00')).toBe('near')
  })

  it.each(['IN_FLIGHT', 'COMPLETED'] as const)('chuyến %s thì không còn nhãn', (status) => {
    expect(at(ticket({ logs: [log({ status })] }), '2026-12-29T12:00')).toBeNull()
  })

  it.each(['DRAFT', 'RESOLVED', 'RE_OPEN', 'CLOSED', 'REJECTED', 'CANCELLED'] as const)(
    'phiếu %s không có nhãn',
    (status) => expect(at(ticket({ status }), '2026-12-30T09:00')).toBeNull(),
  )

  it.each(['SUBMITTED', 'UNDER_REVIEW', 'NEEDS_INFO'] as const)('phiếu %s chưa xong vẫn có nhãn', (status) => {
    expect(at(ticket({ status }), '2026-12-30T09:00')).toBe('overdue')
  })

  it('đang làm lại thì không báo cho ngày cũ, khách chốt ngày mới thì báo theo ngày mới', () => {
    const again = ticket({ resolvedAt: '2026-12-29T09:00:00Z' })
    expect(at(again, '2026-12-30T09:00')).toBeNull()
    const moved = { ...again, terms: { ...again.terms, date: '2027-01-02' } }
    expect(at(moved, '2027-01-01T13:00')).toBe('near')
  })
})
