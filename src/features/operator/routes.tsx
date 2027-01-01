import type { RouteObject } from 'react-router-dom'
import { RequireAccess } from '@/auth/RouteGuards'
import OperatorFlightsPage from './pages/OperatorFlightsPage'

export const operatorRoutes: RouteObject[] = [
  {
    element: <RequireAccess roles={['OPERATOR']} />,
    children: [
      // Cùng một trang nên bấm sang chuyến khác không mất số đang nhập.
      { path: 'chuyen-bay', element: <OperatorFlightsPage /> },
      { path: 'chuyen-bay/:code/:number', element: <OperatorFlightsPage /> },
    ],
  },
]
