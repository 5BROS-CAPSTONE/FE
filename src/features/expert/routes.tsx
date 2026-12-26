import type { RouteObject } from 'react-router-dom'
import { RequireAccess } from '@/auth/RouteGuards'
import TicketGate from '@/features/requests/components/TicketGate'
import ActionsPage from './pages/ActionsPage'
import ExpertTicketPage from './pages/ExpertTicketPage'
import ExpertTicketsPage from './pages/ExpertTicketsPage'
import RulesPage from './pages/RulesPage'
import ThresholdsPage from './pages/ThresholdsPage'

// S8 phần Expert, M2.3 đến M2.7. Rà soát override (M3.3) dùng chung màn với Manager.
export const expertRoutes: RouteObject[] = [
  {
    element: <RequireAccess roles={['EXPERT']} />,
    children: [
      {
        element: <TicketGate />,
        children: [
          { path: 'nhiem-vu', element: <ExpertTicketsPage /> },
          { path: 'nhiem-vu/:code', element: <ExpertTicketPage key="ticket" /> },
          { path: 'luat-an-toan', element: <RulesPage /> },
          { path: 'bo-nguong', element: <ThresholdsPage /> },
          { path: 'bay-co-dieu-kien', element: <ActionsPage /> },
        ],
      },
    ],
  },
]
