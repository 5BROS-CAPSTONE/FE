import type { RouteObject } from 'react-router-dom'
import { RequireAccess } from '@/auth/RouteGuards'
import ActionsPage from './pages/ActionsPage'
import ExpertTicketPage from './pages/ExpertTicketPage'
import ExpertTicketsPage from './pages/ExpertTicketsPage'
import RuleDetailPage from './pages/RuleDetailPage'
import RuleFormPage from './pages/RuleFormPage'
import RulesPage from './pages/RulesPage'
import RuleTrialPage from './pages/RuleTrialPage'
import ThresholdFormPage from './pages/ThresholdFormPage'
import ThresholdsPage from './pages/ThresholdsPage'

// S8 phần Expert, M2.3 đến M2.7. Rà soát override (M3.3) dùng chung màn với Manager.
export const expertRoutes: RouteObject[] = [
  {
    element: <RequireAccess roles={['EXPERT']} />,
    children: [
      { path: 'nhiem-vu', element: <ExpertTicketsPage /> },
      { path: 'nhiem-vu/:code', element: <ExpertTicketPage key="ticket" /> },
      { path: 'luat-an-toan', element: <RulesPage /> },
      { path: 'luat-an-toan/moi', element: <RuleFormPage key="new" /> },
      { path: 'luat-an-toan/:code', element: <RuleDetailPage /> },
      { path: 'luat-an-toan/:code/sua', element: <RuleFormPage key="edit" /> },
      { path: 'luat-an-toan/:code/chay-thu', element: <RuleTrialPage /> },
      { path: 'bo-nguong', element: <ThresholdsPage /> },
      { path: 'bo-nguong/moi', element: <ThresholdFormPage key="new" /> },
      { path: 'bo-nguong/:code', element: <ThresholdFormPage key="edit" /> },
      { path: 'bay-co-dieu-kien', element: <ActionsPage /> },
    ],
  },
]
