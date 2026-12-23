import type { RouteObject } from 'react-router-dom'
import { RequireAccess } from '@/auth/RouteGuards'
import OperatorFlightPage from './pages/OperatorFlightPage'
import OperatorFlightsPage from './pages/OperatorFlightsPage'

export const operatorRoutes: RouteObject[] = [
  {
    element: <RequireAccess roles={['OPERATOR']} />,
    children: [
      { path: 'chuyen-bay', element: <OperatorFlightsPage /> },
      { path: 'chuyen-bay/:code/:number', element: <OperatorFlightPage /> },
    ],
  },
]
