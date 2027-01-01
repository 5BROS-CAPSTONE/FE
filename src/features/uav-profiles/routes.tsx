import type { RouteObject } from 'react-router-dom'
import UavProfileFormPage from './pages/UavProfileFormPage'
import UavProfilePage from './pages/UavProfilePage'

// S1.1: thông số từng dòng drone, có phiên bản
export const uavProfileRoutes: RouteObject[] = [
  { path: 'uav-profiles', element: <UavProfilePage /> },
  { path: 'uav-profiles/:id', element: <UavProfilePage /> },
]
export const newUavProfileRoutes: RouteObject[] = [{ path: 'uav-profiles/new', element: <UavProfileFormPage /> }]
export const uavProfileFormRoutes: RouteObject[] = [{ path: 'uav-profiles/:id/edit', element: <UavProfileFormPage /> }]
