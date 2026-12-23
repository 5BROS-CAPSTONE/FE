import type { RouteObject } from 'react-router-dom'
import { flattenNavigation } from '@/app/navigation'
import { RequireAccess } from '@/auth/RouteGuards'
import ProfilePage from '@/auth/ProfilePage'
import { droneRoutes } from '@/features/drones/routes'
import { managerRoutes } from '@/features/manager/routes'
import { operatorRoutes } from '@/features/operator/routes'
import { uavProfileRoutes } from '@/features/uav-profiles/routes'
import AuditLogPage from '@/portals/admin/AuditLogPage'
import ComingSoonPage from '@/pages/ComingSoonPage'
import NotFoundPage from '@/pages/NotFoundPage'
import StaffLayout from './StaffLayout'
import StaffHomePage from './StaffHomePage'
import { staffNavigation } from './navigation'

const isForm = (route: RouteObject) => route.path?.endsWith('/new') || route.path?.endsWith('/edit')
/** Màn chưa làm, chỉ có trên menu. Vẫn chặn theo đúng role và quyền của mục đó. */
const comingSoon = new Set(['nhiem-vu', 'danh-gia-kha-thi', 'pin', 'du-lieu-moi-truong'])
const placeholders: RouteObject[] = flattenNavigation(staffNavigation)
  .filter((item) => comingSoon.has(item.to.split('/')[2]))
  .map((item) => ({
    element: <RequireAccess permission={item.permission} roles={item.roles} />,
    children: [{ path: item.to.split('/')[2], element: <ComingSoonPage title={item.label} /> }],
  }))

export const staffRoute: RouteObject = {
  path: '/staff',
  element: <StaffLayout />,
  children: [
    { index: true, element: <StaffHomePage /> },
    {
      element: <RequireAccess permission="uav-profile:read" />,
      children: [
        ...uavProfileRoutes.filter((route) => !isForm(route)),
        { element: <RequireAccess permission="uav-profile:update" />, children: uavProfileRoutes.filter(isForm) },
      ],
    },
    {
      element: <RequireAccess permission="drone:read" />,
      children: [
        ...droneRoutes.filter((route) => !isForm(route)),
        { element: <RequireAccess permission="drone:update" />, children: droneRoutes.filter(isForm) },
      ],
    },
    ...managerRoutes,
    ...operatorRoutes,
    {
      element: <RequireAccess permission="audit:read-operations" />,
      children: [{ path: 'nhat-ky', element: <AuditLogPage /> }],
    },
    ...placeholders,
    { path: 'ho-so', element: <ProfilePage /> },
    { path: '*', element: <NotFoundPage /> },
  ],
}
