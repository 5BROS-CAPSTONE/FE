import type { RouteObject } from 'react-router-dom'
import ProfilePage from '@/auth/ProfilePage'
import { RequireAccess } from '@/auth/RouteGuards'
import TicketGate from '@/features/requests/components/TicketGate'
import { customerRequestRoutes } from '@/features/requests/routes'
import WeatherPage from '@/features/weather/WeatherPage'
import NotFoundPage from '@/pages/NotFoundPage'
import CustomerLayout from './CustomerLayout'
import CustomerHomePage from './CustomerHomePage'
export const customerRoute: RouteObject = {
  path: '/customer',
  element: <CustomerLayout />,
  children: [
    {
      index: true,
      element: (
        <TicketGate>
          <CustomerHomePage />
        </TicketGate>
      ),
    },
    {
      element: <RequireAccess roles={['CUSTOMER']} />,
      children: [
        { element: <TicketGate />, children: customerRequestRoutes },
        { path: 'thoi-tiet', element: <WeatherPage /> },
      ],
    },
    { path: 'ho-so', element: <ProfilePage /> },
    { path: '*', element: <NotFoundPage /> },
  ],
}
