import type { RouteObject } from 'react-router-dom'
import { RequireAccess } from '@/auth/RouteGuards'
import BatteryDetailPage from './pages/BatteryDetailPage'
import BatteryFormPage from './pages/BatteryFormPage'
import BatteryListPage from './pages/BatteryListPage'
import SohPage from './pages/SohPage'

export const batteryRoutes: RouteObject[] = [
  {
    element: <RequireAccess permission="battery:read" />,
    children: [
      { path: 'pin', element: <BatteryListPage /> },
      { path: 'pin/:code', element: <BatteryDetailPage /> },
      {
        element: <RequireAccess permission="battery:create" />,
        children: [{ path: 'pin/moi', element: <BatteryFormPage /> }],
      },
      {
        element: <RequireAccess permission="battery:update" />,
        children: [
          { path: 'pin/cap-nhat-soh', element: <SohPage /> },
          { path: 'pin/:code/sua', element: <BatteryFormPage /> },
        ],
      },
    ],
  },
]
