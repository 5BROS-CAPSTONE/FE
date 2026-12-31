import type { ReactNode } from 'react'
import { render, screen, within } from '@testing-library/react'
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

it('mỗi cánh đồng một thẻ, bấm ảnh thì mở bản đồ lớn kèm phiếu đang mở của ruộng đó', async () => {
  const user = userEvent.setup()
  render(renderWorkspace(<Router />, { portal: 'customer', route: '/customer/khu-vuc-canh-tac', user: customer }))
  const cards = within(screen.getByRole('list', { name: 'Danh sách cánh đồng' })).getAllByRole('listitem')
  expect(cards).toHaveLength(4)
  expect(cards[0].querySelector('svg.field-photo polygon')).toBeTruthy()
  expect(within(cards[3]).getByText('Ngưng sử dụng')).toBeTruthy()
  expect(within(cards[3]).queryByRole('button', { name: /Tạo nhiệm vụ/ })).toBeNull()

  await user.click(screen.getByRole('button', { name: 'Xem bản đồ Cánh đồng số 3' }))
  const dialog = within(screen.getByRole('dialog', { name: 'Cánh đồng số 3' }))
  expect(await dialog.findByRole('region', { name: 'Bản đồ các cánh đồng của tôi' })).toBeTruthy()
  expect(dialog.getByText('Khảo sát cuối vụ tại Cánh đồng số 3')).toBeTruthy()
  await user.click(dialog.getByRole('radio', { name: 'Sơ đồ' }))
  const map = dialog.getByRole('img', { name: 'Bản đồ các cánh đồng của tôi' })
  await user.click(map.querySelectorAll('polygon')[1])
  expect(screen.getByRole('dialog', { name: 'Cánh đồng số 5' })).toBeTruthy()
  await user.click(screen.getAllByRole('button', { name: 'Đóng' })[0])
  expect(screen.queryByRole('dialog')).toBeNull()
})
