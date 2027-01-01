import type { RouteObject } from 'react-router-dom'
import DroneFormPage from './pages/DroneFormPage'
import DronePage from './pages/DronePage'
import MaintenancePage from './pages/MaintenancePage'
import MaintenanceRedirect from './pages/MaintenanceRedirect'
import MaintenanceViewPage from './pages/MaintenanceViewPage'

/** Cần drone:read. */
export const droneRoutes: RouteObject[] = [
  { path: 'drones', element: <DronePage /> },
  { path: 'drones/:id', element: <DronePage /> },
  { path: 'drones/:id/bao-tri/:ticket', element: <MaintenanceViewPage /> },
]

/** Cần drone:create. */
export const newDroneRoutes: RouteObject[] = [{ path: 'drones/new', element: <DroneFormPage /> }]

/** Sửa và bảo trì, cần drone:update. */
export const droneFormRoutes: RouteObject[] = [
  { path: 'bao-tri', element: <MaintenancePage /> },
  { path: 'drones/:id/edit', element: <DroneFormPage /> },
  { path: 'drones/:id/bao-tri/moi', element: <MaintenanceRedirect /> },
  { path: 'drones/:id/bao-tri/:ticket/ket-qua', element: <MaintenanceRedirect /> },
]
