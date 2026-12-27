import type { RouteObject } from 'react-router-dom'
import { RequireAccess } from '@/auth/RouteGuards'
import TicketGate from '@/features/requests/components/TicketGate'
import DssReportPage from './pages/DssReportPage'
import LogDetailPage from './pages/LogDetailPage'
import LogsPage from './pages/LogsPage'
import ManagerFieldFormPage from './pages/ManagerFieldFormPage'
import ManagerFieldsPage from './pages/ManagerFieldsPage'
import ManagerFieldTicketFormPage from './pages/ManagerFieldTicketFormPage'
import ManagerFieldTicketPage from './pages/ManagerFieldTicketPage'
import ManagerMissionPage from './pages/ManagerMissionPage'
import OverrideReviewPage from './pages/OverrideReviewPage'
import OverridesPage from './pages/OverridesPage'
import PlanningPage from './pages/PlanningPage'
import PlanWizardPage from './pages/PlanWizardPage'
import ReportPage from './pages/ReportPage'
import StaffTicketListPage from './pages/StaffTicketListPage'

export const managerRoutes: RouteObject[] = [
  {
    element: <RequireAccess roles={['MANAGER']} />,
    children: [
      {
        element: <TicketGate />,
        children: [
          { path: 'phieu-canh-dong', element: <StaffTicketListPage key="field" kind="field" /> },
          { path: 'phieu-canh-dong/moi', element: <ManagerFieldTicketFormPage key="new" /> },
          { path: 'phieu-canh-dong/:code', element: <ManagerFieldTicketPage /> },
          { path: 'phieu-canh-dong/:code/sua', element: <ManagerFieldTicketFormPage key="edit" /> },
          { path: 'quan-ly-phieu', element: <StaffTicketListPage key="mission" kind="mission" /> },
          { path: 'quan-ly-phieu/:code', element: <ManagerMissionPage /> },
          { path: 'lap-ke-hoach', element: <PlanningPage /> },
          { path: 'lap-ke-hoach/:code', element: <PlanWizardPage /> },
          { path: 'log-bay', element: <LogsPage /> },
          { path: 'log-bay/:code/:number', element: <LogDetailPage /> },
          { path: 'bao-cao', element: <ReportPage /> },
          { path: 'quyet-dinh-dss', element: <DssReportPage /> },
        ],
      },
    ],
  },
  {
    element: <RequireAccess permission="area:read" />,
    children: [{ element: <TicketGate />, children: [{ path: 'khu-vuc-canh-tac', element: <ManagerFieldsPage /> }] }],
  },
  {
    element: <RequireAccess permission="area:create" />,
    children: [
      {
        element: <TicketGate />,
        children: [{ path: 'khu-vuc-canh-tac/moi', element: <ManagerFieldFormPage key="new" /> }],
      },
    ],
  },
  {
    element: <RequireAccess permission="area:update" />,
    children: [
      {
        element: <TicketGate />,
        children: [{ path: 'khu-vuc-canh-tac/:id/sua', element: <ManagerFieldFormPage key="edit" /> }],
      },
    ],
  },
  {
    element: <RequireAccess roles={['MANAGER', 'EXPERT']} />,
    children: [
      {
        element: <TicketGate />,
        children: [
          { path: 'ra-soat-override', element: <OverridesPage /> },
          { path: 'ra-soat-override/:code', element: <OverrideReviewPage /> },
        ],
      },
    ],
  },
]
