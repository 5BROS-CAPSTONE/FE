import AppLayout from '@/components/layout/AppLayout'
import { useAdminCounts } from './useAdminCounts'
export default function AdminLayout() {
  return <AppLayout portal="admin" counts={useAdminCounts()} />
}
