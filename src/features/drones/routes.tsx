import type { RouteObject } from 'react-router-dom'
import DroneDetailPage from './pages/DroneDetailPage'
import DroneFormPage from './pages/DroneFormPage'
import DroneListPage from './pages/DroneListPage'
import MaintenanceFormPage from './pages/MaintenanceFormPage'
import MaintenanceListPage from './pages/MaintenanceListPage'
import MaintenancePage from './pages/MaintenancePage'
import MaintenanceResultPage from './pages/MaintenanceResultPage'

/** Xem đội drone: Kỹ thuật viên và Manager. */
export const droneRoutes: RouteObject[] = [
  { path: 'drones', element: <DroneListPage /> },
  { path: 'drones/:id', element: <DroneDetailPage /> },
  { path: 'drones/:id/bao-tri/:ticket', element: <MaintenancePage /> },
]

/** Thêm, sửa, bảo trì: chỉ Kỹ thuật viên. */
export const droneFormRoutes: RouteObject[] = [
  { path: 'bao-tri', element: <MaintenanceListPage /> },
  { path: 'drones/new', element: <DroneFormPage /> },
  { path: 'drones/:id/edit', element: <DroneFormPage /> },
  { path: 'drones/:id/bao-tri/moi', element: <MaintenanceFormPage /> },
  { path: 'drones/:id/bao-tri/:ticket/ket-qua', element: <MaintenanceResultPage /> },
]
