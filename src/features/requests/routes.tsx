import type { RouteObject } from 'react-router-dom'
import ChangeConfirmPage from './pages/ChangeConfirmPage'
import FieldTicketDetailPage from './pages/FieldTicketDetailPage'
import FieldTicketFormPage from './pages/FieldTicketFormPage'
import FieldTicketListPage from './pages/FieldTicketListPage'
import MissionTicketDetailPage from './pages/MissionTicketDetailPage'
import MissionTicketFormPage from './pages/MissionTicketFormPage'
import MissionTicketListPage from './pages/MissionTicketListPage'
import MyFieldsPage from './pages/MyFieldsPage'

/** Màn hình phía khách hàng; phải nằm trong RequestsProvider. */
export const customerRequestRoutes: RouteObject[] = [
  { path: 'khu-vuc-canh-tac', element: <MyFieldsPage /> },
  { path: 'phieu-canh-dong', element: <FieldTicketListPage /> },
  { path: 'phieu-canh-dong/moi', element: <FieldTicketFormPage /> },
  { path: 'phieu-canh-dong/:code', element: <FieldTicketDetailPage /> },
  { path: 'phieu-canh-dong/:code/sua', element: <FieldTicketFormPage /> },
  { path: 'quan-ly-phieu', element: <MissionTicketListPage /> },
  { path: 'quan-ly-phieu/moi', element: <MissionTicketFormPage /> },
  { path: 'quan-ly-phieu/:code', element: <MissionTicketDetailPage /> },
  { path: 'quan-ly-phieu/:code/sua', element: <MissionTicketFormPage /> },
  { path: 'quan-ly-phieu/:code/thay-doi', element: <ChangeConfirmPage /> },
]
