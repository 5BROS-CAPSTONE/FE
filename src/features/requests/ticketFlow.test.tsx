import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { installLocalStorage } from '@/test/dom'
import { TicketSteps } from './components/TicketProgress'
import type { TicketStatus } from './types'

function show(status: TicketStatus, accepted = false) {
  cleanup()
  return render(<TicketSteps status={status} accepted={accepted} />).container
}

const states = (container: HTMLElement) =>
  [...container.querySelectorAll('.ticket-flow-art--wide .flow-stage')].map((stage) => stage.getAttribute('data-state'))

const activeLoops = (container: HTMLElement) =>
  [...container.querySelectorAll('.ticket-flow-art--wide .flow-loop[data-active="true"]')].map(
    (loop) => loop.textContent,
  )

beforeEach(() => {
  cleanup()
  installLocalStorage()
})

describe('sơ đồ 3D của tiến độ phiếu', () => {
  it('mặc định là thanh, bấm thì đổi sang sơ đồ và lần sau mở lại vẫn nhớ', async () => {
    const first = show('SUBMITTED')
    expect(first.querySelector('svg')).toBeNull()
    await userEvent.click(screen.getByRole('radio', { name: 'Sơ đồ 3D' }))
    expect(first.querySelector('.ticket-flow-art--wide')).toBeTruthy()

    const again = show('SUBMITTED')
    expect(again.querySelector('.ticket-flow-art--wide')).toBeTruthy()
    await userEvent.click(screen.getByRole('radio', { name: 'Thanh' }))
    expect(again.querySelector('svg')).toBeNull()
  })

  it('đang xem sơ đồ thì trình đọc màn hình vẫn đọc được bước hiện tại', () => {
    localStorage.setItem('sdh-ticket-diagram', '1')
    show('SUBMITTED')
    const items = within(screen.getByRole('list', { name: 'Tiến độ phiếu' })).getAllByRole('listitem')
    expect(items).toHaveLength(5)
    expect(items.find((item) => item.getAttribute('aria-current') === 'step')?.textContent).toBe('Xem xét')
  })

  it.each<[TicketStatus, boolean, number]>([
    ['DRAFT', false, 0],
    ['SUBMITTED', false, 1],
    ['NEEDS_INFO', true, 2],
    ['RE_OPEN', true, 2],
    ['RESOLVED', true, 3],
    ['CLOSED', true, 5],
  ])('%s (đã nhận: %s) nổi đúng khối', (status, accepted, current) => {
    localStorage.setItem('sdh-ticket-diagram', '1')
    expect(states(show(status, accepted))).toEqual(
      [0, 1, 2, 3, 4].map((index) => (index < current ? 'done' : index === current ? 'current' : 'next')),
    )
  })

  it('đường quay lại chỉ sáng khi phiếu đang đi vòng đó', () => {
    localStorage.setItem('sdh-ticket-diagram', '1')
    expect(activeLoops(show('IN_PROGRESS', true))).toEqual([])
    expect(activeLoops(show('NEEDS_INFO'))).toEqual(['Thiếu thông tin thì bổ sung'])
    expect(activeLoops(show('NEEDS_INFO', true))).toEqual([])
    expect(activeLoops(show('RE_OPEN', true))).toEqual(['Chưa đồng ý thì xử lý lại'])
  })

  it('vệt sáng chỉ chạy trên đoạn đã đi, vòng sáng chỉ ở khối đang làm', () => {
    localStorage.setItem('sdh-ticket-diagram', '1')
    const count = (container: HTMLElement, part: string) =>
      container.querySelectorAll(`.ticket-flow-art--wide .${part}`).length
    const working = show('IN_PROGRESS', true)
    expect([count(working, 'flow-pulse'), count(working, 'flow-ring')]).toEqual([2, 1])
    const closed = show('CLOSED', true)
    expect([count(closed, 'flow-pulse'), count(closed, 'flow-ring')]).toEqual([4, 0])
  })

  it.each<TicketStatus>(['REJECTED', 'CANCELLED'])('%s thì không hiện tiến độ', (status) => {
    expect(show(status).childElementCount).toBe(0)
  })
})
