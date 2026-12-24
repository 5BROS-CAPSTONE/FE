import type { ReactNode } from 'react'
import { cleanup, render, screen } from '@testing-library/react'
import { useRoutes, type RouteObject } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { demoAccounts } from '@/auth/demoAccounts'
import type { AppRole, Portal } from '@/auth/model'
import { RequirePortal } from '@/auth/RouteGuards'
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
        <Router portal={portal} />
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

it('mọi trang riêng đều có nút Quay lại, trang trong menu thì không', () => {
  for (const role of roles) {
    const portal = portalOf[role]
    const user = demoAccounts.find((account) => account.roles.includes(role))!
    for (const route of pathsOf(portalRoutes[portal])) {
      render(
        renderWorkspace(
          <FleetProvider>
            <Router portal={portal} />
          </FleetProvider>,
          { portal, route, user },
        ),
      )
      if (!screen.queryByRole('heading', { name: 'Bạn không có quyền truy cập' })) {
        const buttons = screen.queryAllByRole('button', { name: 'Quay lại trang trước' }).length
        expect(`${role} ${route}: ${buttons}`).toBe(`${role} ${route}: ${route.split('/').length > 3 ? 1 : 0}`)
      }
      cleanup()
    }
  }
}, 30_000)

describe('trong cổng nhân viên, role khác nhau không vào màn của nhau', () => {
  // Nguồn đối chiếu: roles và permission trong portals/staff/navigation.ts và mocks/rolePermissions.ts.
  const allowed: Record<string, AppRole[]> = {
    ...Object.fromEntries(
      ['nhiem-vu', 'nhiem-vu/S8-030', 'luat-an-toan', 'bo-nguong', 'bay-co-dieu-kien'].map((path) => [
        `/staff/${path}`,
        ['EXPERT'] as AppRole[],
      ]),
    ),
    '/staff/chuyen-bay': ['OPERATOR'],
    '/staff/chuyen-bay/S8-027/1': ['OPERATOR'],
    '/staff/danh-gia-kha-thi': ['MANAGER', 'EXPERT'],
    ...Object.fromEntries(
      [
        'pin',
        'pin/moi',
        'pin/cap-nhat-soh',
        'pin/PIN-T20P-01',
        'pin/PIN-T20P-01/sua',
        'drones/new',
        'drones/d-t20p-1/edit',
        'bao-tri',
        'drones/d-t20p-1/bao-tri/moi',
        'drones/d-t25-2/bao-tri/BT-003/ket-qua',
      ].map((path) => [`/staff/${path}`, ['TECHNICIAN'] as AppRole[]]),
    ),
    '/staff/uav-profiles/new': ['EXPERT', 'TECHNICIAN'],
    '/staff/uav-profiles/p-t20p/edit': ['EXPERT', 'TECHNICIAN'],
    '/staff/drones': ['MANAGER', 'TECHNICIAN'],
    '/staff/drones/d-t20p-1': ['MANAGER', 'TECHNICIAN'],
    '/staff/drones/d-t25-2/bao-tri/BT-003': ['MANAGER', 'TECHNICIAN'],
    '/staff/loai-nhiem-vu': ['MANAGER', 'EXPERT'],
    '/staff/thiet-lap': ['MANAGER', 'EXPERT', 'OPERATOR', 'TECHNICIAN'],
    '/staff/du-lieu-moi-truong': ['EXPERT'],
    '/staff/ra-soat-override': ['MANAGER', 'EXPERT'],
    '/staff/ra-soat-override/DSS-0031': ['MANAGER', 'EXPERT'],
    ...Object.fromEntries(
      [
        'quan-ly-phieu',
        'quan-ly-phieu/S8-020',
        'phieu-canh-dong',
        'phieu-canh-dong/moi',
        'phieu-canh-dong/FT-2026-0126',
        'phieu-canh-dong/FT-2026-0126/sua',
        'lap-ke-hoach',
        'lap-ke-hoach/S8-020',
        'log-bay',
        'log-bay/S8-017/1',
        'khu-vuc-canh-tac',
        'khu-vuc-canh-tac/moi',
        'khu-vuc-canh-tac/CD-001/sua',
        'tram-drone',
        'tram-drone/moi',
        'tram-drone/ST-001',
        'tram-drone/ST-001/sua',
        'bao-cao',
        'quyet-dinh-dss',
      ].map((path) => [`/staff/${path}`, ['MANAGER'] as AppRole[]]),
    ),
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
