import type { ReactNode } from 'react'
import { cleanup, render, screen } from '@testing-library/react'
import { useRoutes } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { demoAccounts } from '@/auth/demoAccounts'
import type { AppRole, Permission } from '@/auth/model'
import { RequirePortal } from '@/auth/RouteGuards'
import { demoPermissionsFor } from '@/mocks/rolePermissions'
import { staffRoute } from '@/portals/staff/routes'
import { FleetProvider } from '@/store/FleetProvider'
import { installLocalStorage, installMatchMedia, renderWorkspace } from '@/test/dom'

vi.mock('@/motion/PageTransition', () => ({
  default: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}))

const Router = () => useRoutes([{ element: <RequirePortal portal="staff" />, children: [staffRoute] }])

/** Mở một màn với quyền Admin đã chỉnh; trả về true khi bị chặn. */
function open(role: AppRole, route: string, permissions: Permission[]) {
  render(
    renderWorkspace(
      <FleetProvider>
        <Router />
      </FleetProvider>,
      { portal: 'staff', route, user: demoAccounts.find((item) => item.roles.includes(role))!, permissions },
    ),
  )
  return !!screen.queryByRole('heading', { name: 'Bạn không có quyền truy cập' })
}
const visit = (...input: Parameters<typeof open>) => {
  const blocked = open(...input)
  cleanup()
  return blocked
}

beforeEach(() => {
  installMatchMedia(true)
  installLocalStorage()
})
afterEach(cleanup)

const viewer: Permission[] = [...demoPermissionsFor(['MANAGER']), 'battery:read']

it('Manager được cấp xem pin: có menu Pin, vào xem được nhưng không có nút sửa và không vào được form', () => {
  expect(open('MANAGER', '/staff/pin', viewer)).toBe(false)
  expect(screen.getAllByRole('link', { name: 'Pin' }).length).toBeGreaterThan(0)
  expect(screen.queryByRole('button', { name: 'Thêm pin' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Cập nhật SoH' })).toBeNull()
  expect(screen.queryAllByRole('button', { name: /^Chỉnh sửa/ })).toEqual([])
  cleanup()
  expect(open('MANAGER', '/staff/pin/PIN-T20P-01', viewer)).toBe(false)
  expect(screen.queryByRole('button', { name: 'Ngưng sử dụng' })).toBeNull()
  cleanup()
  for (const path of ['pin/moi', 'pin/cap-nhat-soh', 'pin/PIN-T20P-01/sua'])
    expect(visit('MANAGER', `/staff/${path}`, viewer), path).toBe(true)
})

it('quyền tạo và quyền sửa mở hai màn khác nhau', () => {
  const create: Permission[] = [...viewer, 'drone:create', 'battery:create', 'uav-profile:create']
  const update: Permission[] = [...viewer, 'drone:update', 'battery:update', 'uav-profile:update']
  for (const [path, needed] of [
    ['drones/new', create],
    ['pin/moi', create],
    ['uav-profiles/new', create],
    ['drones/d-t20p-1/edit', update],
    ['pin/PIN-T20P-01/sua', update],
    ['uav-profiles/p-t20p/edit', update],
  ] as const) {
    expect(visit('MANAGER', `/staff/${path}`, needed), path).toBe(false)
    expect(visit('MANAGER', `/staff/${path}`, needed === create ? update : create), path).toBe(true)
  }
})

it('Kỹ thuật viên bị bỏ quyền pin và drone: mất menu, bị chặn, trang chủ không dẫn tới màn đã mất', () => {
  const left: Permission[] = ['uav-profile:read', 'operating-config:read']
  expect(visit('TECHNICIAN', '/staff/pin', left)).toBe(true)
  expect(visit('TECHNICIAN', '/staff/drones', left)).toBe(true)
  expect(open('TECHNICIAN', '/staff', left)).toBe(false)
  const targets = screen.getAllByRole('link').map((link) => link.getAttribute('href') ?? '')
  expect(targets.filter((href) => /\/staff\/(pin|drones$|drones\?|bao-tri)/.test(href))).toEqual([])
})

it('Kỹ thuật viên còn sửa drone nhưng mất quyền sửa pin thì không gắn, thay, tháo pin được', () => {
  const left = demoPermissionsFor(['TECHNICIAN']).filter((item) => !item.startsWith('battery:'))
  expect(open('TECHNICIAN', '/staff/drones/d-t20p-1?muc=pin', left)).toBe(false)
  for (const name of ['Gắn pin', 'Thay', 'Tháo']) expect(screen.queryAllByRole('button', { name })).toEqual([])
  expect(screen.getByRole('button', { name: 'Chỉnh sửa' })).toBeTruthy()
})
