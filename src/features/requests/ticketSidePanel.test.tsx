import { render, screen, within } from '@testing-library/react'
import { expect, it } from 'vitest'
import TicketSidePanel from './components/TicketSidePanel'

it('chỉ phần lịch sử cuộn riêng, thông tin và nút thao tác luôn nằm ngoài vùng cuộn', () => {
  const { container } = render(
    <TicketSidePanel
      facts={[['Mã phiếu', 'CD-000018']]}
      history={[{ at: '2026-12-31T14:42:00+07:00', actor: 'Khách', label: 'Khách gửi phiếu', status: 'SUBMITTED' }]}
      action={<button type="button">Hủy phiếu</button>}
    />,
  )
  const scroller = container.querySelector<HTMLElement>('.ticket-side > .ticket-side-history')!
  expect(within(scroller).getByRole('list', { name: 'Lịch sử phiếu' })).toBeTruthy()
  expect(scroller.contains(screen.getByText('CD-000018'))).toBe(false)
  expect(scroller.contains(screen.getByRole('button', { name: 'Hủy phiếu' }))).toBe(false)
})
