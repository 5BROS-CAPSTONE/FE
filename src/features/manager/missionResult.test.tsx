import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'
import SharedFlights from '@/features/requests/components/SharedFlights'
import { rescheduling, sharedExecution } from '@/features/requests/sharedFlights'
import type { MissionTicket } from '@/features/requests/types'
import { seedRequests } from '@/mocks/requests'
import { resolveFieldTicket } from './fieldRules'
import { canSendResult, resolveMission } from './missionRules'
import ResolveDialog from './components/ResolveDialog'
import userEvent from '@testing-library/user-event'

const now = new Date('2026-12-23T02:00:00.000Z')
const actor = (name: string) => ({ customerId: '', name, now: now.toISOString() })

/** Phiếu S8-014 đang xử lý, có một chuyến đã bay xong và chưa gửi kết quả. */
function flown() {
  const data = seedRequests('KH-0381', 'Nguyễn Văn An', now)
  const ticket = data.missionTickets.find((item) => item.code === 'S8-014')!
  return { data, ticket, boss: actor(ticket.manager!) }
}
const show = (ticket: MissionTicket) =>
  render(
    <MemoryRouter>
      <SharedFlights ticket={ticket} />
    </MemoryRouter>,
  )

afterEach(cleanup)

describe('kết quả cả phiếu nhiệm vụ', () => {
  it('chưa hoàn tất thì bắt buộc nêu lý do và khách nhận được cả mức lẫn lý do', () => {
    const { data, ticket, boss } = flown()
    const send = (reason: string) =>
      resolveMission(data, boss, ticket.code, 'Đã quét 9 ha', 'Hoàn tất một phần', reason)
    expect(() => send('  ')).toThrow('lý do')
    expect(ticket).toMatchObject({ status: 'IN_PROGRESS', results: [] })
    send('Dải sát hàng cây bị vướng')
    expect(ticket).toMatchObject({ status: 'RESOLVED', assignee: 'customer' })
    expect(ticket.results).toMatchObject([{ level: 'Hoàn tất một phần', reason: 'Dải sát hàng cây bị vướng' }])
  })

  it('chuyến đều bị hủy hoặc dừng thì không chọn Hoàn tất được, nhưng dừng phiếu được', () => {
    const { data, ticket, boss } = flown()
    ticket.logs[0].status = 'ABORTED'
    expect(canSendResult(ticket)).toBe(true)
    expect(() => resolveMission(data, boss, ticket.code, 'Xong')).toThrow('Hoàn tất')
    resolveMission(data, boss, ticket.code, 'Không bay tiếp', 'Dừng xử lý', 'Khách đã thu hoạch')
    expect(ticket.status).toBe('RESOLVED')
  })

  it('còn chuyến chờ bay hoặc người khác giữ phiếu thì chọn mức nào cũng không gửi được', () => {
    const { data, ticket, boss } = flown()
    const stop = (who = boss) => resolveMission(data, who, ticket.code, 'Dừng', 'Dừng xử lý', 'Mưa')
    expect(() => stop(actor('Người khác'))).toThrow()
    ticket.logs.push({ ...ticket.logs[0], number: 2, status: 'PLANNED', execution: undefined })
    expect(() => stop()).toThrow('chưa thực hiện')
    ticket.logs[0].status = 'CANCELLED'
    expect(canSendResult(ticket)).toBe(false)
  })

  it('phiếu chưa có chuyến nào thì không mời gửi kết quả', () => {
    const { ticket } = flown()
    ticket.logs = []
    expect(canSendResult(ticket)).toBe(false)
  })

  it('hộp gửi kết quả chỉ hỏi lý do khi chưa hoàn tất', async () => {
    const user = userEvent.setup()
    const sent: unknown[] = []
    render(
      <ResolveDialog
        description=""
        onClose={() => {}}
        onConfirm={(...values) => {
          sent.push(values)
          return null
        }}
      />,
    )
    expect(screen.queryByLabelText(/Lý do chưa hoàn tất/)).toBeNull()
    await user.click(screen.getByRole('radio', { name: 'Dừng xử lý' }))
    await user.type(screen.getByLabelText(/Nội dung kết quả/), 'Dừng')
    await user.type(screen.getByLabelText(/Lý do chưa hoàn tất/), 'Mưa')
    await user.click(screen.getByRole('button', { name: 'Gửi kết quả' }))
    expect(sent).toEqual([['Dừng', 'Dừng xử lý', 'Mưa']])
  })
})

it('phiếu cánh đồng chưa xong cũng phải có lý do', () => {
  const { data } = flown()
  const ticket = data.fieldTickets.find((item) => item.manager)!
  Object.assign(ticket, { status: 'IN_PROGRESS', done: 'Đã sửa', assignee: 'manager', handler: ticket.manager })
  const send = (reason?: string) =>
    resolveFieldTicket(data, actor(ticket.manager!), ticket.code, 'Dừng xử lý', 'Dừng', reason)
  expect(() => send()).toThrow('lý do')
  send('Thiếu giấy tờ')
  expect(ticket.result).toBe('Dừng xử lý. Dừng\nLý do: Thiếu giấy tờ')
})

describe('chuyến bay khách được xem', () => {
  it('kết quả chỉ hiện sau khi Manager gửi, và không lộ pin hay sự cố', () => {
    const { data, ticket, boss } = flown()
    const [log] = ticket.logs
    show(ticket)
    expect(document.body.textContent).not.toContain(log.execution!.summary)
    cleanup()
    resolveMission(data, boss, ticket.code, 'Đã quét xong')
    show(ticket)
    expect(screen.getByText(log.execution!.summary)).toBeTruthy()
    expect(document.body.textContent).toContain('9,1 ha')
    expect(document.body.textContent).not.toContain(log.incidents![0].details)
    expect(document.body.textContent).not.toContain('Pin')
  })

  it('chuyến bay lại sau lần gửi trước phải chờ lần gửi mới', () => {
    const { data, ticket, boss } = flown()
    resolveMission(data, boss, ticket.code, 'Lần một')
    const [log] = ticket.logs
    const again = { ...log, number: 2, landed: { place: '', at: '2026-12-24T02:00:00.000Z' } }
    expect(sharedExecution(ticket, log)).toBeTruthy()
    expect(sharedExecution(ticket, again)).toBeNull()
  })

  it('lịch phải xếp lại thì khách không thấy giờ cũ', () => {
    const { ticket } = flown()
    const [log] = ticket.logs
    Object.assign(log, { status: 'PLANNED', execution: undefined })
    expect(rescheduling(ticket, log)).toBe(false)
    show(ticket)
    expect(document.body.textContent).toContain(`${log.start}–${log.end}`)
    cleanup()
    log.returned = { reason: 'Mưa lớn', at: now.toISOString() }
    show(ticket)
    expect(screen.getByText('Đang xếp lại lịch')).toBeTruthy()
    expect(document.body.textContent).not.toContain(log.start)
    expect(document.body.textContent).not.toContain('Mưa lớn')
  })
})
