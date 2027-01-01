import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { RequestsContext, type RequestsStore } from '@/features/requests/requestsContext'
import { makeSession, renderWorkspace } from '@/test/dom'
import RecentActivity from './RecentActivity'

const ticketId = '11111111-1111-4111-8111-111111111111'
const event = (id: string, patch: object = {}) => ({
  id,
  actorId: 'm',
  actorEmail: 'ly@5bros.vn',
  actorName: 'Lê Quản Lý',
  actorRoles: ['MANAGER'],
  ticketId,
  entityType: 'TICKET',
  entityKey: ticketId,
  actionCode: 'ASSIGN',
  before: null,
  after: null,
  reason: null,
  occurredAt: '2027-01-01T03:00:00Z',
  ...patch,
})
let items: object[]
let status: number
let calls: number

const view = (at: number) => {
  const data = { missionTickets: [{ id: ticketId, code: 'NV-001' }], fieldTickets: [], fields: [], customers: [] }
  const store = { data, live: { connected: true, at } } as unknown as RequestsStore
  return renderWorkspace(
    <RequestsContext.Provider value={store}>
      <RecentActivity />
    </RequestsContext.Provider>,
    { portal: 'staff', session },
  )
}
const session = makeSession('staff', { user: { roles: ['MANAGER'] }, mode: 'api' })
const flush = (ms = 0) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)))

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2027-01-01T03:05:00Z') })
  items = [event('1')]
  status = 200
  calls = 0
  vi.stubGlobal('fetch', async () => {
    calls += 1
    return Response.json(status === 200 ? { items, totalElements: 1, totalPages: 1 } : { code: 'X' }, { status })
  })
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it('mỗi dòng là một câu có đường dẫn tới phiếu; bỏ việc đánh dấu đã đọc và chỉ hiện 30 dòng', async () => {
  items = [event('doc', { actionCode: 'MARK_READ' }), ...Array.from({ length: 35 }, (_, index) => event(String(index)))]
  render(view(1))
  await flush()
  const rows = screen.getAllByRole('listitem')
  expect(rows).toHaveLength(30)
  expect(rows[0].textContent).toBe('Lê Quản Lý giao phiếu NV-0015 phút trước')
  expect(screen.getAllByRole('link', { name: 'NV-001' })[0].getAttribute('href')).toBe('/staff/quan-ly-phieu/NV-001')
})

it('phiếu có thay đổi thì tải lại ngay, không có gì thì 30 giây tải một lần; lỗi thì giữ bản cũ', async () => {
  const { rerender } = render(view(1))
  await flush()
  expect(calls).toBe(1)
  items = [event('2', { actorName: 'Người Mới' })]
  rerender(view(2))
  await flush()
  expect(calls).toBe(2)
  expect(screen.getByText('Người Mới')).toBeTruthy()
  status = 500
  await flush(30_000)
  expect(calls).toBe(3)
  expect(screen.getByText('Người Mới')).toBeTruthy()
})
