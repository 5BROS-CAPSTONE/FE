import { RequestsProvider } from '@/features/requests/RequestsProvider'
import StaffWorkspaceLayout from './StaffWorkspaceLayout'
export default function StaffLayout() {
  return (
    <RequestsProvider>
      <StaffWorkspaceLayout />
    </RequestsProvider>
  )
}
