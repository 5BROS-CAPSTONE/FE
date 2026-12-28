import type { RouteObject } from 'react-router-dom'
import { flattenNavigation } from '@/app/navigation'
import { RequireAccess } from '@/auth/RouteGuards'
import ProfilePage from '@/auth/ProfilePage'
import { batteryRoutes } from '@/features/batteries/routes'
import { droneFormRoutes, droneRoutes, newDroneRoutes } from '@/features/drones/routes'
import { expertRoutes } from '@/features/expert/routes'
import { managerRoutes } from '@/features/manager/routes'
import { operatorRoutes } from '@/features/operator/routes'
import { newUavProfileRoutes, uavProfileFormRoutes, uavProfileRoutes } from '@/features/uav-profiles/routes'
import AuditLogPage from '@/portals/admin/AuditLogPage'
import MissionTypesPage from '@/portals/admin/MissionTypesPage'
import OperatingConfigPage from '@/portals/admin/OperatingConfigPage'
import WeatherPage from '@/features/weather/WeatherPage'
import ComingSoonPage from '@/pages/ComingSoonPage'
import NotFoundPage from '@/pages/NotFoundPage'
import StaffLayout from './StaffLayout'
import StaffHomePage from './StaffHomePage'
import { staffNavigation } from './navigation'

/** Màn chưa làm, chỉ có trên menu. Vẫn chặn theo đúng role và quyền của mục đó. */
const comingSoon = new Set(['danh-gia-kha-thi'])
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
        ...uavProfileRoutes,
        { element: <RequireAccess permission="uav-profile:create" />, children: newUavProfileRoutes },
        { element: <RequireAccess permission="uav-profile:update" />, children: uavProfileFormRoutes },
      ],
    },
    {
      element: <RequireAccess permission="drone:read" />,
      children: [
        ...droneRoutes,
        { element: <RequireAccess permission="drone:create" />, children: newDroneRoutes },
        { element: <RequireAccess permission="drone:update" />, children: droneFormRoutes },
      ],
    },
    ...managerRoutes,
    ...operatorRoutes,
    ...batteryRoutes,
    ...expertRoutes,
    {
      element: <RequireAccess permission="mission-type:read" />,
      children: [{ path: 'loai-nhiem-vu', element: <MissionTypesPage /> }],
    },
    {
      element: <RequireAccess permission="operating-config:read" />,
      children: [{ path: 'thiet-lap', element: <OperatingConfigPage /> }],
    },
    {
      element: <RequireAccess permission="audit:read-operations" />,
      children: [{ path: 'nhat-ky', element: <AuditLogPage /> }],
    },
    {
      element: <RequireAccess permission="weather:read" />,
      children: [{ path: 'du-lieu-moi-truong', element: <WeatherPage /> }],
    },
    ...placeholders,
    { path: 'ho-so', element: <ProfilePage /> },
    { path: '*', element: <NotFoundPage /> },
  ],
}
