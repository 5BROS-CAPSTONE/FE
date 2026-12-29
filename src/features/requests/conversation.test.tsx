import { render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import { Conversation } from './components/TicketParts'

it('tin nhắn nội bộ chỉ ghi nhãn "Nội bộ" (S8-00.10)', () => {
  render(
    <Conversation
      messages={[{ at: '2026-12-29T03:00:00Z', actor: 'Trần Minh Quân', text: 'Lưu ý gió', internal: true }]}
    />,
  )
  expect(screen.getByRole('listitem').textContent).toMatch(/ · Nội bộLưu ý gió$/)
})
