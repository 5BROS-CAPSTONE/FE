import type { ReactNode } from 'react'
import { cleanup, render, screen } from '@testing-library/react'
import { useRoutes, type RouteObject } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { demoAccounts } from '@/auth/demoAccounts'
import type { AppRole, Portal } from '@/auth/model'
import { RequirePortal } from '@/auth/RouteGuards'
import { OperationsProvider } from '@/features/operations/operationsStore'
import { adminRoute } from '@/portals/admin/routes'
import { customerRoute } from '@/portals/customer/routes'
import { staffRoute } from '@/portals/staff/routes'
import { FleetProvider } from '@/store/FleetProvider'
import { installLocalStorage, installMatchMedia, renderWorkspace } from '@/test/dom'

// GSAP cần layout thật; jsdom không có nên bỏ qua hiệu ứng chuyển trang.
vi.mock('@/motion/PageTransition', () => ({
  default: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}))

const portalRoutes: Record<Portal, RouteObject> = { admin: adminRoute, staff: staffRoute, customer: customerRoute }
const portalOf: Record<AppRole, Portal> = {
  ADMIN: 'admin',
  MANAGER: 'staff',
  EXPERT: 'staff',
  OPERATOR: 'staff',
  TECHNICIAN: 'staff',
  CUSTOMER: 'customer',
}
const roles = Object.keys(portalOf) as AppRole[]

/** Mọi đường dẫn khai báo trong một cổng, tham số được thay bằng mã thật. */
function pathsOf(route: RouteObject, base = ''): string[] {
  const path = route.path === undefined ? base : route.path.startsWith('/') ? route.path : `${base}/${route.path}`
  const children = (route.children ?? []).flatMap((child) => pathsOf(child, path))
  const own = route.path && route.path !== '*' ? [path.replace(':code', 'S8-023').replace(/:\w+/g, 'x')] : []
  return [...new Set([...own, ...children])]
}

function Router({ portal }: { portal: Portal }) {
  return useRoutes([{ element: <RequirePortal portal={portal} />, children: [portalRoutes[portal]] }])
}

function visit(role: AppRole, portal: Portal, route: string) {
  const user = demoAccounts.find((account) => account.roles.includes(role))!
  render(
    renderWorkspace(
      <FleetProvider>
        <OperationsProvider>
          <Router portal={portal} />
        </OperationsProvider>
      </FleetProvider>,
      { portal: portalOf[role], route, user },
    ),
  )
  const blocked = !!screen.queryByRole('heading', { name: 'Bạn không có quyền truy cập' })
  cleanup()
  return blocked
}

beforeEach(() => {
  installMatchMedia(true)
  installLocalStorage()
})

describe('mỗi role chỉ vào được cổng của mình', () => {
  for (const role of roles)
    for (const portal of Object.keys(portalRoutes) as Portal[]) {
      if (portal === portalOf[role]) continue
      it(`${role} bị chặn ở mọi màn của cổng ${portal}`, () => {
        const paths = pathsOf(portalRoutes[portal])
        expect(paths.length).toBeGreaterThan(5)
        expect(paths.filter((path) => !visit(role, portal, path))).toEqual([])
      })
    }
})

describe('trong cổng nhân viên, role khác nhau không vào màn của nhau', () => {
  // Nguồn đối chiếu: roles và permission trong portals/staff/navigation.ts và mocks/rolePermissions.ts.
  const allowed: Record<string, AppRole[]> = {
    '/staff/nhiem-vu': ['MANAGER', 'EXPERT', 'OPERATOR'],
    '/staff/lap-ke-hoach': ['MANAGER'],
    '/staff/danh-gia-kha-thi': ['MANAGER', 'EXPERT'],
    '/staff/pin': ['TECHNICIAN'],
    '/staff/quan-ly-phieu': ['MANAGER'],
    '/staff/du-lieu-moi-truong': ['EXPERT'],
    '/staff/bao-cao': ['MANAGER'],
  }
  for (const [path, allowedRoles] of Object.entries(allowed))
    it(`${path} chỉ mở cho ${allowedRoles.join(', ')}`, () => {
      const staff = roles.filter((role) => portalOf[role] === 'staff')
      expect(staff.filter((role) => !visit(role, 'staff', path))).toEqual(allowedRoles)
    })
})

it('khách vào được mọi màn của cổng khách hàng', () => {
  expect(pathsOf(customerRoute).filter((path) => visit('CUSTOMER', 'customer', path))).toEqual([])
})
