import type { RouteObject } from 'react-router-dom'
import { RequireAccess } from '@/auth/RouteGuards'
import BatteryDetailPage from './pages/BatteryDetailPage'
import BatteryFormPage from './pages/BatteryFormPage'
import BatteryListPage from './pages/BatteryListPage'
import SohPage from './pages/SohPage'

export const batteryRoutes: RouteObject[] = [
  {
    element: <RequireAccess roles={['TECHNICIAN']} />,
    children: [
      { path: 'pin', element: <BatteryListPage /> },
      { path: 'pin/moi', element: <BatteryFormPage /> },
      { path: 'pin/cap-nhat-soh', element: <SohPage /> },
      { path: 'pin/:code', element: <BatteryDetailPage /> },
      { path: 'pin/:code/sua', element: <BatteryFormPage /> },
    ],
  },
]
