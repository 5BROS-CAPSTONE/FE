import { RequestsProvider } from '@/features/requests/RequestsProvider'
import CustomerWorkspaceLayout from './CustomerWorkspaceLayout'
export default function CustomerLayout() {
  return (
    <RequestsProvider>
      <CustomerWorkspaceLayout />
    </RequestsProvider>
  )
}
