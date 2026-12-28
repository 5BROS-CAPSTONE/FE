import type { RouteObject } from 'react-router-dom'
import DroneDetailPage from './pages/DroneDetailPage'
import DroneFormPage from './pages/DroneFormPage'
import DroneListPage from './pages/DroneListPage'
import MaintenanceFormPage from './pages/MaintenanceFormPage'
import MaintenanceListPage from './pages/MaintenanceListPage'
import MaintenancePage from './pages/MaintenancePage'
import MaintenanceResultPage from './pages/MaintenanceResultPage'

/** Cần drone:read. */
export const droneRoutes: RouteObject[] = [
  { path: 'drones', element: <DroneListPage /> },
  { path: 'drones/:id', element: <DroneDetailPage /> },
  { path: 'drones/:id/bao-tri/:ticket', element: <MaintenancePage /> },
]

/** Cần drone:create. */
export const newDroneRoutes: RouteObject[] = [{ path: 'drones/new', element: <DroneFormPage /> }]

/** Sửa và bảo trì, cần drone:update. */
export const droneFormRoutes: RouteObject[] = [
  { path: 'bao-tri', element: <MaintenanceListPage /> },
  { path: 'drones/:id/edit', element: <DroneFormPage /> },
  { path: 'drones/:id/bao-tri/moi', element: <MaintenanceFormPage /> },
  { path: 'drones/:id/bao-tri/:ticket/ket-qua', element: <MaintenanceResultPage /> },
]
