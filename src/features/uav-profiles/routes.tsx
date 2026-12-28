import type { RouteObject } from 'react-router-dom'
import UavProfileDetailPage from './pages/UavProfileDetailPage'
import UavProfileFormPage from './pages/UavProfileFormPage'
import UavProfileListPage from './pages/UavProfileListPage'

// S1.1: thông số từng dòng drone, có phiên bản
export const uavProfileRoutes: RouteObject[] = [
  { path: 'uav-profiles', element: <UavProfileListPage /> },
  { path: 'uav-profiles/:id', element: <UavProfileDetailPage /> },
]
export const newUavProfileRoutes: RouteObject[] = [{ path: 'uav-profiles/new', element: <UavProfileFormPage /> }]
export const uavProfileFormRoutes: RouteObject[] = [{ path: 'uav-profiles/:id/edit', element: <UavProfileFormPage /> }]
