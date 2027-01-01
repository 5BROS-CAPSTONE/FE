import type { ReactNode } from 'react'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useRoutes } from 'react-router-dom'
import { beforeEach, expect, it, vi } from 'vitest'
import { demoAccounts } from '@/auth/demoAccounts'
import { customerRoute } from '@/portals/customer/routes'
import { installLocalStorage, installMatchMedia, renderWorkspace } from '@/test/dom'

vi.mock('@/motion/PageTransition', () => ({ default: ({ children }: { children: ReactNode }) => children }))
const Router = () => useRoutes([customerRoute])
const customer = demoAccounts.find((account) => account.roles.includes('CUSTOMER'))!
beforeEach(() => {
  installMatchMedia(true)
  installLocalStorage()
})

it('mỗi thẻ có sẵn bản đồ của ruộng đó, phiếu đang mở nằm ngay trên thẻ', async () => {
  const user = userEvent.setup()
  render(renderWorkspace(<Router />, { portal: 'customer', route: '/customer/khu-vuc-canh-tac', user: customer }))
  const cards = within(screen.getByRole('list', { name: 'Danh sách cánh đồng' }))
    .getAllByRole('listitem')
    .filter((item) => item.classList.contains('field-card'))
  expect(cards).toHaveLength(4)
  const first = within(cards[0])
  const map = await first.findByRole('region', { name: 'Bản đồ Cánh đồng số 3' })
  // Khung bản đồ vào DOM trước, Leaflet vẽ ranh giới sau đó trong useEffect.
  await waitFor(() => expect(map.querySelectorAll('.leaflet-overlay-pane path')).toHaveLength(1))
  expect(await screen.findByRole('region', { name: 'Bản đồ Cánh đồng số 5' })).toBeTruthy()
  await user.click(first.getByText('3 phiếu đang mở'))
  expect(first.getByRole('link', { name: /Khảo sát cuối vụ tại Cánh đồng số 3/ })).toBeTruthy()

  await user.click(screen.getByRole('radio', { name: 'Đường đi' }))
  expect(map.textContent).toContain('OpenStreetMap')
  expect(within(cards[3]).getByText('Ngưng sử dụng')).toBeTruthy()
  expect(within(cards[3]).queryByRole('button', { name: /Tạo nhiệm vụ/ })).toBeNull()
})
