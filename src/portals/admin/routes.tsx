import type { RouteObject } from 'react-router-dom'
import ProfilePage from '@/auth/ProfilePage'
import NotFoundPage from '@/pages/NotFoundPage'
import AdminLayout from './AdminLayout'
import AdminHomePage from './AdminHomePage'
import AccountsPage from './AccountsPage'
import AccountDetailPage from './AccountDetailPage'
import RolesPage from './RolesPage'
import AuditLogPage from './AuditLogPage'
import MissionTypesPage from './MissionTypesPage'
import OperatingConfigPage from './OperatingConfigPage'
import ModelsPage from './ModelsPage'
import SystemSettingsPage from './SystemSettingsPage'
export const adminRoute: RouteObject = {
  path: '/admin',
  element: <AdminLayout />,
  children: [
    { index: true, element: <AdminHomePage /> },
    { path: 'tai-khoan', element: <AccountsPage /> },
    { path: 'tai-khoan/:id', element: <AccountDetailPage /> },
    { path: 'vai-tro', element: <RolesPage /> },
    { path: 'nhat-ky', element: <AuditLogPage /> },
    { path: 'he-thong', element: <SystemSettingsPage /> },
    { path: 'loai-nhiem-vu', element: <MissionTypesPage /> },
    { path: 'thiet-lap', element: <OperatingConfigPage /> },
    { path: 'model', element: <ModelsPage /> },
    { path: 'ho-so', element: <ProfilePage /> },
    { path: '*', element: <NotFoundPage /> },
  ],
}
