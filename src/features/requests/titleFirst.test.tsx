import type { ReactNode } from 'react'
import { render, screen, within } from '@testing-library/react'
import { useRoutes } from 'react-router-dom'
import { beforeEach, expect, it, vi } from 'vitest'
import { demoAccounts } from '@/auth/demoAccounts'
import { customerRoute } from '@/portals/customer/routes'
import { installLocalStorage, installMatchMedia, renderWorkspace } from '@/test/dom'

vi.mock('@/motion/PageTransition', () => ({
  default: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}))

const Router = () => useRoutes([customerRoute])
const customer = demoAccounts.find((account) => account.roles.includes('CUSTOMER'))!

beforeEach(() => {
  installMatchMedia(true)
  installLocalStorage()
})

it.each(['/customer/quan-ly-phieu/moi', '/customer/phieu-canh-dong/moi'])('Tên phiếu là ô đầu tiên ở %s', (route) => {
  render(renderWorkspace(<Router />, { portal: 'customer', route, user: customer }))
  const form = within(screen.getByRole('main'))
    .getByLabelText(/Tên phiếu/)
    .closest('form')!
  expect(form.querySelector('input, select, textarea')).toBe(screen.getByLabelText(/Tên phiếu/))
})
