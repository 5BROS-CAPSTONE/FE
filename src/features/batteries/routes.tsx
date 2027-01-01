import type { RouteObject } from 'react-router-dom'
import { RequireAccess } from '@/auth/RouteGuards'
import BatteryFormPage from './pages/BatteryFormPage'
import BatteryPage from './pages/BatteryPage'
import SohPage from './pages/SohPage'

export const batteryRoutes: RouteObject[] = [
  {
    element: <RequireAccess permission="battery:read" />,
    children: [
      { path: 'pin', element: <BatteryPage /> },
      { path: 'pin/:code', element: <BatteryPage /> },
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
