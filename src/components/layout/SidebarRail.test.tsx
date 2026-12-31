import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { allPermissions, type AppRole, type Portal } from '@/auth/model'
import { installLocalStorage, installMatchMedia, renderWorkspace, setDesktop } from '@/test/dom'
import AppLayout from './AppLayout'

vi.mock('@/motion/PageTransition', () => ({
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}))

const sidebar = () => document.getElementById('workspace-navigation') as HTMLElement
const isRail = () => sidebar().hasAttribute('data-rail')
const open = (portal: Portal, role: AppRole) =>
  render(
    renderWorkspace(<AppLayout portal={portal} />, {
      portal,
      route: `/${portal}`,
      mode: 'api',
      user: { roles: [role] },
      permissions: [...allPermissions],
    }),
  )

describe('thu gọn thanh bên', () => {
  beforeEach(() => {
    installLocalStorage()
    installMatchMedia(true)
  })
  afterEach(cleanup)

  it.each<[Portal, AppRole]>([
    ['customer', 'CUSTOMER'],
    ['staff', 'MANAGER'],
    ['staff', 'OPERATOR'],
    ['staff', 'EXPERT'],
    ['staff', 'TECHNICIAN'],
    ['admin', 'ADMIN'],
  ])('%s · %s: đóng, mở lại và nhớ lựa chọn', async (portal, role) => {
    const view = open(portal, role)
    expect(isRail()).toBe(false)
    await userEvent.click(screen.getByRole('button', { name: 'Thu gọn thanh bên' }))
    expect(isRail()).toBe(true)
    // Chỉ còn biểu tượng nhưng tên mục vẫn đọc được và vẫn bấm được.
    expect(within(sidebar()).getByRole('link', { name: 'Tổng quan' }).getAttribute('title')).toBe('Tổng quan')

    view.unmount()
    open(portal, role)
    expect(isRail()).toBe(true)
    await userEvent.click(screen.getByRole('button', { name: 'Mở rộng thanh bên' }))
    expect(isRail()).toBe(false)
  })

  it('bấm nhóm khi đang thu gọn thì mở ra để thấy mục con', async () => {
    open('admin', 'ADMIN')
    await userEvent.click(screen.getByRole('button', { name: 'Thu gọn thanh bên' }))
    expect(within(sidebar()).queryByRole('link', { name: 'Tài khoản' })).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Mở nhóm Người dùng' }))
    expect(isRail()).toBe(false)
    expect(within(sidebar()).getByRole('link', { name: 'Tài khoản' })).toBeTruthy()
  })

  it('điện thoại vẫn mở ngăn kéo đủ chữ dù máy tính đang thu gọn', async () => {
    open('customer', 'CUSTOMER')
    await userEvent.click(screen.getByRole('button', { name: 'Thu gọn thanh bên' }))
    setDesktop(false)
    expect(isRail()).toBe(false)
  })
})
